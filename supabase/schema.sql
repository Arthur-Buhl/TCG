create extension if not exists pgcrypto with schema extensions;

-- Code d'invitation : table sans aucune policy, donc illisible depuis le client
create table public.app_secrets (key text primary key, value text not null);
alter table public.app_secrets enable row level security;
insert into public.app_secrets values ('invite_code', 'CHANGE-MOI');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (char_length(username) between 2 and 24),
  last_free_crate_at timestamptz,               -- null = premier pack dispo tout de suite
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.cards (
  id uuid primary key default gen_random_uuid(),
  card_number int not null unique,
  name text not null,
  flavor_text text not null default '',
  rarity text not null default 'commun'
    check (rarity in ('commun','rare','epique','legendaire','prismatique','unique')),
  is_holo boolean not null default false,
  frame_style text not null default 'default',
  image_url text,
  first_discovered_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.user_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  card_id uuid not null references public.cards(id) on delete cascade,
  quantity int not null default 1 check (quantity > 0),
  holo_quantity int not null default 0 check (holo_quantity >= 0),  -- dont copies holo
  obtained_at timestamptz not null default now(),
  unique (user_id, card_id)
);

create table public.pulls_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  card_id uuid not null references public.cards(id) on delete cascade,
  is_holo boolean not null default false,
  created_at timestamptz not null default now()
);
create index pulls_log_created_idx on public.pulls_log (created_at desc);

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

create table public.invitations (
  code text primary key,
  created_by uuid references public.profiles(id) on delete set null,
  used_by uuid references public.profiles(id) on delete set null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.invitations enable row level security;
-- Lecture réservée à l'admin ; écriture uniquement via create_invite() et le trigger d'inscription.
drop policy if exists "invitations: admin lecture" on public.invitations;
create policy "invitations: admin lecture" on public.invitations for select to authenticated
  using (public.is_admin());

create or replace function public.create_invite() returns text
language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
  if not public.is_admin() then raise exception 'Réservé à l''admin'; end if;
  -- 8 caractères sans ambiguïté (pas de 0/O/1/I)
  v_code := upper(translate(substr(encode(extensions.gen_random_bytes(8), 'base64'), 1, 12), '+/=0O1Il', 'XYZABCDE'));
  v_code := substr(v_code, 1, 8);
  insert into public.invitations (code, created_by) values (v_code, auth.uid());
  return v_code;
end $$;
revoke execute on function public.create_invite() from public, anon;
grant  execute on function public.create_invite() to authenticated;


-- Inscription : accepte une invitation non utilisée (consommée ici) ou le code maître app_secrets
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(trim(coalesce(new.raw_user_meta_data->>'invite_code', '')));
  v_master text := (select value from public.app_secrets where key = 'invite_code');
begin
  insert into public.profiles (id, username)
  values (new.id, trim(new.raw_user_meta_data->>'username'));

  if v_code = upper(v_master) then
    return new;
  end if;
  update public.invitations set used_by = new.id, used_at = now()
    where code = v_code and used_by is null;
  if not found then raise exception 'Code d''invitation invalide'; end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- RLS : lecture pour les connectés ; écriture des cartes réservée à l'admin ;
-- user_cards et pulls_log ne sont écrits que par open_pack()
alter table public.profiles   enable row level security;
alter table public.cards      enable row level security;
alter table public.user_cards enable row level security;
alter table public.pulls_log  enable row level security;

create policy "profiles: lecture" on public.profiles for select to authenticated using (true);
create policy "cards: lecture"    on public.cards    for select to authenticated using (true);
create policy "cards: admin insert" on public.cards for insert to authenticated with check (public.is_admin());
create policy "cards: admin update" on public.cards for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "cards: admin delete" on public.cards for delete to authenticated using (public.is_admin());
create policy "user_cards: les siennes" on public.user_cards for select to authenticated using (user_id = auth.uid());
create policy "pulls_log: lecture" on public.pulls_log for select to authenticated using (true);

-- Ouverture d'un pack : cooldown 90 min, 5 cartes pondérées par rareté, le tout atomique.
-- Admins dans un pool à part (admin_pool.sql) : leurs tirages ne changent rien pour les joueurs.
-- Une carte est-elle tirable pour ce pool ? Seuls les Uniques sont limités (un exemplaire par pool).
--  * joueurs : l'Unique n'a pas encore été trouvé par un joueur (first_discovered_by n'est rempli que par des joueurs)
--  * admins  : aucun admin ne le possède déjà
create or replace function public.card_drawable(p_card uuid, p_rarity text, p_discoverer uuid, p_admin boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_rarity <> 'unique' or case
    when p_admin then not exists (
      select 1 from public.user_cards uc join public.profiles p on p.id = uc.user_id
      where uc.card_id = p_card and p.is_admin)
    else p_discoverer is null
  end
$$;
revoke execute on function public.card_drawable(uuid, text, uuid, boolean) from public, anon, authenticated;

create or replace function public.open_pack() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_now   timestamptz := now();
  v_last  timestamptz;
  v_admin boolean;
  v_total int;
  v_roll  int;
  v_acc   int;
  v_rar   record;
  v_pick  text;
  v_n     int;
  v_card  public.cards;
  v_new   boolean;
  v_slots jsonb;
  v_all   jsonb := '[]'::jsonb;
  v_drawn uuid[] := '{}';   -- cartes déjà tirées dans CE pack (pas de doublon dans un même pack)
  v_ex    uuid[];
  v_holo  boolean;
  v_q     int;
  v_h     int;
  -- poids en ‰ : commun 600, rare 250, épique 100, légendaire 40, prismatique 9, unique 1
  w constant jsonb := '{"commun":600,"rare":250,"epique":100,"legendaire":40,"prismatique":9,"unique":1}';
begin
  if v_uid is null then raise exception 'Non connecté'; end if;

  select last_free_crate_at, is_admin into v_last, v_admin from public.profiles where id = v_uid for update;
  if not found then raise exception 'Profil introuvable'; end if;
  -- Les admins n'ont pas de cooldown (pour tester)
  if not v_admin and v_last is not null and v_now < v_last + interval '90 minutes' then
    raise exception 'COOLDOWN' using detail = (v_last + interval '90 minutes')::text;
  end if;
  if not exists (select 1 from public.cards) then raise exception 'Aucune carte disponible'; end if;
  if not v_admin then update public.profiles set last_free_crate_at = v_now where id = v_uid; end if;

  for i in 1..5 loop
    -- Raretés qui ont au moins une carte tirable dans le pool du joueur (admins à part)
    v_ex := v_drawn;
    select coalesce(sum((w->>rarity)::int), 0) into v_total from (
      select distinct c.rarity from public.cards c
      where public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin) and c.id <> all(v_ex)
    ) r;
    if v_total = 0 and cardinality(v_ex) > 0 then
      -- Moins de 5 cartes différentes disponibles : on autorise alors les répétitions
      v_ex := '{}';
      select coalesce(sum((w->>rarity)::int), 0) into v_total from (
        select distinct c.rarity from public.cards c
        where public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin)
      ) r;
    end if;
    if v_total = 0 then
      -- Seuls des Uniques déjà trouvés existent : on donne une carte au hasard
      select * into v_card from public.cards order by random() limit 1;
    else
    -- 32 bits crypto-sûrs mod total
    v_roll := (('x' || lpad(encode(extensions.gen_random_bytes(4), 'hex'), 16, '0'))::bit(64)::bigint % v_total)::int;
    v_acc := 0; v_pick := null;
    for v_rar in
      select rarity from (
        select distinct c.rarity from public.cards c
        where public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin) and c.id <> all(v_ex)
      ) r order by array_position(array['commun','rare','epique','legendaire','prismatique','unique'], rarity)
    loop
      v_acc := v_acc + (w->>v_rar.rarity)::int;
      if v_roll < v_acc then v_pick := v_rar.rarity; exit; end if;
    end loop;

    select count(*) into v_n from public.cards c
      where c.rarity = v_pick and public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin) and c.id <> all(v_ex);
    v_roll := (('x' || lpad(encode(extensions.gen_random_bytes(4), 'hex'), 16, '0'))::bit(64)::bigint % v_n)::int;
    select * into v_card from public.cards
      where id = (select c.id from public.cards c
        where c.rarity = v_pick and public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin) and c.id <> all(v_ex)
        order by c.card_number offset v_roll limit 1)
      for update;
    -- Course sur un Unique : quelqu'un du même pool l'a pris entre-temps → on retombe sur une autre carte
    if not public.card_drawable(v_card.id, v_card.rarity, v_card.first_discovered_by, v_admin) then
      select * into v_card from public.cards where rarity <> 'unique' and id <> all(v_drawn) order by random() limit 1;
      if v_card.id is null then select * into v_card from public.cards order by random() limit 1; end if;
    end if;
    end if;

    v_drawn := v_drawn || v_card.id;
    -- Version holo : 1 chance sur 20 par carte tirée (modifier le 20 ci-dessous pour changer la rareté)
    v_holo := (('x' || lpad(encode(extensions.gen_random_bytes(2), 'hex'), 16, '0'))::bit(64)::bigint % 20) = 0;
    select quantity, holo_quantity into v_q, v_h from public.user_cards where user_id = v_uid and card_id = v_card.id;
    -- « Nouveau » = première fois que le joueur obtient CETTE version (normale ou holo)
    v_new := case when v_holo then coalesce(v_h, 0) = 0 else coalesce(v_q, 0) - coalesce(v_h, 0) = 0 end;
    insert into public.user_cards (user_id, card_id, holo_quantity) values (v_uid, v_card.id, case when v_holo then 1 else 0 end)
      on conflict (user_id, card_id) do update set quantity = public.user_cards.quantity + 1,
        holo_quantity = public.user_cards.holo_quantity + case when v_holo then 1 else 0 end;
    -- Les tirages des admins ne laissent aucune trace commune (fil « Derniers exploits », First Drop)
    if not v_admin then
      -- Le fil « Derniers exploits » ne garde que les Légendaires (ou mieux) et les holo
      if v_holo or array_position(array['commun','rare','epique','legendaire','prismatique','unique'], v_card.rarity) >= 4 then
        insert into public.pulls_log (user_id, card_id, is_holo) values (v_uid, v_card.id, v_holo);
      end if;
      update public.cards set first_discovered_by = v_uid where id = v_card.id and first_discovered_by is null;
    end if;

    v_all := v_all || jsonb_build_array(jsonb_build_object('pos', i, 'card', to_jsonb(v_card), 'is_new', v_new, 'is_holo', v_holo,
      'rank', array_position(array['commun','rare','epique','legendaire','prismatique','unique'], v_card.rarity)));
  end loop;

  -- De la moins rare à la plus rare : la meilleure carte est révélée en dernier
  select jsonb_agg(jsonb_build_object('card', e->'card', 'is_new', e->'is_new', 'is_holo', e->'is_holo')
    order by (e->>'rank')::int, (e->>'is_holo')::boolean, (e->>'pos')::int)
    into v_slots from jsonb_array_elements(v_all) e;
  return jsonb_build_object('slots', v_slots, 'next_at', v_now + interval '90 minutes');
end $$;
revoke execute on function public.open_pack() from public, anon;
grant  execute on function public.open_pack() to authenticated;

-- Storage : bucket public "cards", upload réservé à l'admin
insert into storage.buckets (id, name, public) values ('cards', 'cards', true)
  on conflict (id) do nothing;
create policy "cards bucket: admin insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'cards' and public.is_admin());
create policy "cards bucket: admin update" on storage.objects for update to authenticated
  using (bucket_id = 'cards' and public.is_admin());

-- Droits d'accès API (les projets Supabase récents n'accordent plus rien automatiquement).
-- Le RLS reste le vrai contrôle : ces GRANT ouvrent seulement la porte aux policies.
grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.cards, public.user_cards, public.pulls_log, public.invitations to authenticated;
grant insert, update, delete on public.cards to authenticated;

-- APRÈS ta propre inscription :
-- update public.profiles set is_admin = true where username = 'TON_PSEUDO';


-- === Bibliothèque d'images admin (admin_images.sql) ===
-- Bibliothèque d'images réservée à l'admin (bucket PRIVÉ, rien de public).
-- Les images servent uniquement à fabriquer des cartes ; seul le résultat recadré est publié dans le bucket "cards".
create table if not exists public.admin_images (
  id uuid primary key default gen_random_uuid(),
  path text not null unique,
  created_at timestamptz not null default now()
);
alter table public.admin_images enable row level security;

drop policy if exists "admin_images: admin select" on public.admin_images;
drop policy if exists "admin_images: admin insert" on public.admin_images;
drop policy if exists "admin_images: admin delete" on public.admin_images;
create policy "admin_images: admin select" on public.admin_images for select to authenticated using (public.is_admin());
create policy "admin_images: admin insert" on public.admin_images for insert to authenticated with check (public.is_admin());
create policy "admin_images: admin delete" on public.admin_images for delete to authenticated using (public.is_admin());

grant select, insert, delete on public.admin_images to authenticated;

insert into storage.buckets (id, name, public) values ('admin-images', 'admin-images', false)
  on conflict (id) do update set public = false;

drop policy if exists "admin-images bucket: admin select" on storage.objects;
drop policy if exists "admin-images bucket: admin insert" on storage.objects;
drop policy if exists "admin-images bucket: admin delete" on storage.objects;
create policy "admin-images bucket: admin select" on storage.objects for select to authenticated
  using (bucket_id = 'admin-images' and public.is_admin());
create policy "admin-images bucket: admin insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'admin-images' and public.is_admin());
create policy "admin-images bucket: admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'admin-images' and public.is_admin());

-- === Case « déjà fait » (admin_images_done.sql) ===
-- Case « déjà fait » sur les images de la bibliothèque, partagée entre tous les admins.
alter table public.admin_images add column if not exists done boolean not null default false;

drop policy if exists "admin_images: admin update" on public.admin_images;
create policy "admin_images: admin update" on public.admin_images for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant update on public.admin_images to authenticated;

-- === Lien carte -> image source (cards_source_image.sql) ===
alter table public.cards
  add column if not exists source_image_id uuid references public.admin_images(id) on delete set null;

create index if not exists cards_source_image_id_idx
  on public.cards (source_image_id) where source_image_id is not null;

create or replace function public.sync_admin_image_done() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.source_image_id is not null then
      update public.admin_images set done = true where id = new.source_image_id;
    end if;
    return new;
  elsif tg_op = 'UPDATE' then
    if old.source_image_id is distinct from new.source_image_id then
      if new.source_image_id is not null then
        update public.admin_images set done = true where id = new.source_image_id;
      end if;
      if old.source_image_id is not null and not exists (
        select 1 from public.cards where source_image_id = old.source_image_id
      ) then
        update public.admin_images set done = false where id = old.source_image_id;
      end if;
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    if old.source_image_id is not null and not exists (
      select 1 from public.cards where source_image_id = old.source_image_id
    ) then
      update public.admin_images set done = false where id = old.source_image_id;
    end if;
    return old;
  end if;
  return null;
end $$;

drop trigger if exists on_cards_source_image_change on public.cards;
create trigger on_cards_source_image_change
  after insert or update of source_image_id or delete on public.cards
  for each row execute function public.sync_admin_image_done();

-- === Échanges entre joueurs (trades.sql) ===
-- Échanges entre joueurs : un doublon contre un doublon de même rareté.
--  * On ne donne que des copies normales (les holo ne s'échangent pas) et on garde toujours au moins 1 exemplaire.
--  * 1 échange accepté toutes les 12 h par joueur (pour les deux joueurs) ; les admins n'ont pas de limite.
--  * Les admins échangent seulement entre admins, les joueurs entre joueurs (pool à part, cf. admin_pool.sql).
--  * Une proposition expire au bout de 48 h, et s'annule si l'un des deux n'a plus le doublon.
-- Tout passe par des fonctions security definer : le client ne peut rien écrire directement.

alter table public.profiles add column if not exists last_trade_at timestamptz;

create table if not exists public.trade_offers (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.profiles(id) on delete cascade,
  to_user   uuid not null references public.profiles(id) on delete cascade,
  give_card uuid not null references public.cards(id) on delete cascade,   -- doublon donné par from_user
  want_card uuid not null references public.cards(id) on delete cascade,   -- doublon demandé à to_user
  status text not null default 'pending' check (status in ('pending','accepted','refused','cancelled','expired')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check (from_user <> to_user)
);
create index if not exists trade_offers_to_idx   on public.trade_offers (to_user)   where status = 'pending';
create index if not exists trade_offers_from_idx on public.trade_offers (from_user) where status = 'pending';

alter table public.trade_offers enable row level security;
drop policy if exists "trade_offers: les miennes" on public.trade_offers;
create policy "trade_offers: les miennes" on public.trade_offers for select to authenticated
  using (from_user = auth.uid() or to_user = auth.uid());
grant select on public.trade_offers to authenticated;

-- Nombre de copies que ce joueur peut céder : copies normales, en gardant au moins 1 exemplaire.
create or replace function public.trade_spare(p_user uuid, p_card uuid) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select greatest(0, least(quantity - 1, quantity - holo_quantity))
    from public.user_cards where user_id = p_user and card_id = p_card), 0)
$$;
revoke execute on function public.trade_spare(uuid, uuid) from public, anon, authenticated;

-- Range les propositions : expirées au bout de 48 h, annulées si une carte n'est plus disponible.
create or replace function public.trade_cleanup() returns void
language sql security definer set search_path = '' as $$
  update public.trade_offers set status = 'expired', resolved_at = now()
    where status = 'pending' and created_at < now() - interval '48 hours';
  update public.trade_offers set status = 'cancelled', resolved_at = now()
    where status = 'pending'
      and (public.trade_spare(from_user, give_card) < 1 or public.trade_spare(to_user, want_card) < 1);
$$;
revoke execute on function public.trade_cleanup() from public, anon, authenticated;

-- Tout ce qu'affiche la page Échanges, en un appel.
create or replace function public.trade_overview() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_admin boolean;
  v_last  timestamptz;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  select is_admin, last_trade_at into v_admin, v_last from public.profiles where id = v_uid;
  if not found then raise exception 'Profil introuvable'; end if;
  perform public.trade_cleanup();

  return jsonb_build_object(
    'is_admin', v_admin,
    'next_trade_at', case when not v_admin and v_last is not null and v_last + interval '12 hours' > now()
      then v_last + interval '12 hours' end,
    -- Mes doublons échangeables
    'mine', coalesce((
      select jsonb_agg(jsonb_build_object('card', to_jsonb(c), 'spare', public.trade_spare(v_uid, c.id)) order by c.card_number)
      from public.user_cards uc join public.cards c on c.id = uc.card_id
      where uc.user_id = v_uid and public.trade_spare(v_uid, c.id) >= 1), '[]'::jsonb),
    -- Les doublons des autres joueurs du même pool
    'others', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', p.id, 'username', p.username, 'card', to_jsonb(c),
          'spare', public.trade_spare(p.id, c.id), 'owned', exists (
            select 1 from public.user_cards m where m.user_id = v_uid and m.card_id = c.id))
        order by c.card_number, p.username)
      from public.user_cards uc
      join public.profiles p on p.id = uc.user_id
      join public.cards c on c.id = uc.card_id
      where uc.user_id <> v_uid and p.is_admin = v_admin and public.trade_spare(p.id, c.id) >= 1), '[]'::jsonb),
    'incoming', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'username', p.username, 'created_at', o.created_at,
          'expires_at', o.created_at + interval '48 hours', 'give', to_jsonb(g), 'want', to_jsonb(w)) order by o.created_at desc)
      from public.trade_offers o
      join public.profiles p on p.id = o.from_user
      join public.cards g on g.id = o.give_card
      join public.cards w on w.id = o.want_card
      where o.to_user = v_uid and o.status = 'pending'), '[]'::jsonb),
    'outgoing', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'username', p.username, 'created_at', o.created_at,
          'expires_at', o.created_at + interval '48 hours', 'give', to_jsonb(g), 'want', to_jsonb(w)) order by o.created_at desc)
      from public.trade_offers o
      join public.profiles p on p.id = o.to_user
      join public.cards g on g.id = o.give_card
      join public.cards w on w.id = o.want_card
      where o.from_user = v_uid and o.status = 'pending'), '[]'::jsonb)
  );
end $$;
revoke execute on function public.trade_overview() from public, anon;
grant  execute on function public.trade_overview() to authenticated;

-- Proposer : mon doublon p_give contre le doublon p_want du joueur p_to (même rareté).
create or replace function public.create_trade_offer(p_to uuid, p_give uuid, p_want uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if p_to = v_uid then raise exception 'TRADE_SELF'; end if;
  if (select is_admin from public.profiles where id = v_uid) is distinct from
     (select is_admin from public.profiles where id = p_to) then raise exception 'TRADE_POOL'; end if;
  if (select rarity from public.cards where id = p_give) is distinct from
     (select rarity from public.cards where id = p_want) then raise exception 'TRADE_RARITY'; end if;
  if public.trade_spare(v_uid, p_give) < 1 or public.trade_spare(p_to, p_want) < 1 then
    raise exception 'TRADE_UNAVAILABLE';
  end if;
  if exists (select 1 from public.trade_offers where status = 'pending' and from_user = v_uid and to_user = p_to
             and give_card = p_give and want_card = p_want and created_at > now() - interval '48 hours') then
    raise exception 'TRADE_EXISTS';
  end if;
  if (select count(*) from public.trade_offers where status = 'pending' and from_user = v_uid
      and created_at > now() - interval '48 hours') >= 10 then
    raise exception 'TRADE_LIMIT';
  end if;
  insert into public.trade_offers (from_user, to_user, give_card, want_card)
    values (v_uid, p_to, p_give, p_want) returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.create_trade_offer(uuid, uuid, uuid) from public, anon;
grant  execute on function public.create_trade_offer(uuid, uuid, uuid) to authenticated;

-- Répondre à une proposition reçue. Accepter échange les deux cartes d'un seul coup.
create or replace function public.respond_trade_offer(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_o   public.trade_offers;
  v_p   record;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  select * into v_o from public.trade_offers where id = p_id and to_user = v_uid for update;
  if not found or v_o.status <> 'pending' then raise exception 'TRADE_NOT_FOUND'; end if;

  if not p_accept then
    update public.trade_offers set status = 'refused', resolved_at = now() where id = p_id;
    return;
  end if;

  if v_o.created_at < now() - interval '48 hours' then
    update public.trade_offers set status = 'expired', resolved_at = now() where id = p_id;
    raise exception 'TRADE_NOT_FOUND';
  end if;

  -- Verrouille les deux profils (toujours dans le même ordre) puis vérifie le délai de 12 h
  for v_p in select id, is_admin, last_trade_at from public.profiles
    where id in (v_o.from_user, v_o.to_user) order by id for update
  loop
    if not v_p.is_admin and v_p.last_trade_at is not null and v_p.last_trade_at + interval '12 hours' > now() then
      raise exception 'TRADE_COOLDOWN' using detail = case when v_p.id = v_uid then 'me' else 'them' end,
        hint = (v_p.last_trade_at + interval '12 hours')::text;
    end if;
  end loop;

  perform 1 from public.user_cards where (user_id = v_o.from_user and card_id = v_o.give_card)
    or (user_id = v_o.to_user and card_id = v_o.want_card) for update;
  if public.trade_spare(v_o.from_user, v_o.give_card) < 1 or public.trade_spare(v_o.to_user, v_o.want_card) < 1 then
    update public.trade_offers set status = 'cancelled', resolved_at = now() where id = p_id;
    raise exception 'TRADE_UNAVAILABLE';
  end if;

  -- Chacun cède une copie normale de son doublon…
  update public.user_cards set quantity = quantity - 1 where user_id = v_o.from_user and card_id = v_o.give_card;
  update public.user_cards set quantity = quantity - 1 where user_id = v_o.to_user   and card_id = v_o.want_card;
  -- …et reçoit celle de l'autre
  insert into public.user_cards (user_id, card_id) values (v_o.to_user, v_o.give_card)
    on conflict (user_id, card_id) do update set quantity = public.user_cards.quantity + 1;
  insert into public.user_cards (user_id, card_id) values (v_o.from_user, v_o.want_card)
    on conflict (user_id, card_id) do update set quantity = public.user_cards.quantity + 1;

  update public.trade_offers set status = 'accepted', resolved_at = now() where id = p_id;
  update public.profiles set last_trade_at = now() where id in (v_o.from_user, v_o.to_user);
  perform public.trade_cleanup();
end $$;
revoke execute on function public.respond_trade_offer(uuid, boolean) from public, anon;
grant  execute on function public.respond_trade_offer(uuid, boolean) to authenticated;

-- Retirer une proposition que j'ai envoyée.
create or replace function public.cancel_trade_offer(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.trade_offers set status = 'cancelled', resolved_at = now()
    where id = p_id and from_user = auth.uid() and status = 'pending';
  if not found then raise exception 'TRADE_NOT_FOUND'; end if;
end $$;
revoke execute on function public.cancel_trade_offer(uuid) from public, anon;
grant  execute on function public.cancel_trade_offer(uuid) to authenticated;

-- === Marché des échanges (trades_market.sql) ===
-- Marché des échanges : on met un doublon « au marché », visible par tous les joueurs de son pool.
-- Les autres proposent un de leurs doublons de même rareté ; le vendeur accepte l'offre qu'il préfère
-- et l'échange se fait (mêmes règles que trades.sql : 12 h entre deux échanges, admins entre admins).
-- À exécuter après trades.sql.

create table if not exists public.trade_listings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  card_id uuid not null references public.cards(id) on delete cascade,
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create unique index if not exists trade_listings_open_uniq on public.trade_listings (user_id, card_id) where status = 'open';

alter table public.trade_listings enable row level security;
-- Lecture réservée aux fonctions ci-dessous (le pool admin/joueurs y est filtré)
alter table public.trade_offers add column if not exists listing_id uuid references public.trade_listings(id) on delete set null;

-- Range aussi les annonces : fermées si le vendeur n'a plus le doublon (et leurs offres annulées).
create or replace function public.trade_cleanup() returns void
language sql security definer set search_path = '' as $$
  update public.trade_offers set status = 'expired', resolved_at = now()
    where status = 'pending' and created_at < now() - interval '48 hours';
  update public.trade_offers set status = 'cancelled', resolved_at = now()
    where status = 'pending'
      and (public.trade_spare(from_user, give_card) < 1 or public.trade_spare(to_user, want_card) < 1);
  update public.trade_listings set status = 'closed', closed_at = now()
    where status = 'open' and public.trade_spare(user_id, card_id) < 1;
  update public.trade_offers o set status = 'cancelled', resolved_at = now()
    from public.trade_listings l
    where o.listing_id = l.id and o.status = 'pending' and l.status = 'closed';
$$;
revoke execute on function public.trade_cleanup() from public, anon, authenticated;

-- Mettre un doublon au marché.
create or replace function public.create_listing(p_card uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if public.trade_spare(v_uid, p_card) < 1 then raise exception 'TRADE_UNAVAILABLE'; end if;
  if exists (select 1 from public.trade_listings where user_id = v_uid and card_id = p_card and status = 'open') then
    raise exception 'TRADE_LISTED';
  end if;
  if (select count(*) from public.trade_listings where user_id = v_uid and status = 'open') >= 10 then
    raise exception 'TRADE_LIMIT';
  end if;
  insert into public.trade_listings (user_id, card_id) values (v_uid, p_card) returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.create_listing(uuid) from public, anon;
grant  execute on function public.create_listing(uuid) to authenticated;

-- Retirer mon annonce (les offres reçues dessus sont annulées).
create or replace function public.cancel_listing(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.trade_listings set status = 'closed', closed_at = now()
    where id = p_id and user_id = auth.uid() and status = 'open';
  if not found then raise exception 'TRADE_NOT_FOUND'; end if;
  update public.trade_offers set status = 'cancelled', resolved_at = now()
    where listing_id = p_id and status = 'pending';
end $$;
revoke execute on function public.cancel_listing(uuid) from public, anon;
grant  execute on function public.cancel_listing(uuid) to authenticated;

-- Proposer mon doublon p_give contre la carte d'une annonce du marché.
create or replace function public.offer_on_listing(p_listing uuid, p_give uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_l  public.trade_listings;
  v_id uuid;
begin
  select * into v_l from public.trade_listings where id = p_listing and status = 'open';
  if not found then raise exception 'TRADE_NOT_FOUND'; end if;
  if exists (select 1 from public.trade_offers where listing_id = p_listing and from_user = auth.uid() and status = 'pending') then
    raise exception 'TRADE_EXISTS';
  end if;
  -- Mêmes vérifications qu'une proposition directe (rareté, pool, doublons, limite)
  v_id := public.create_trade_offer(v_l.user_id, p_give, v_l.card_id);
  update public.trade_offers set listing_id = p_listing where id = v_id;
  return v_id;
end $$;
revoke execute on function public.offer_on_listing(uuid, uuid) from public, anon;
grant  execute on function public.offer_on_listing(uuid, uuid) to authenticated;

-- Accepter une offre faite sur une annonce ferme l'annonce et annule les autres offres dessus.
create or replace function public.respond_trade_offer(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_o   public.trade_offers;
  v_p   record;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  select * into v_o from public.trade_offers where id = p_id and to_user = v_uid for update;
  if not found or v_o.status <> 'pending' then raise exception 'TRADE_NOT_FOUND'; end if;

  if not p_accept then
    update public.trade_offers set status = 'refused', resolved_at = now() where id = p_id;
    return;
  end if;

  if v_o.created_at < now() - interval '48 hours' then
    update public.trade_offers set status = 'expired', resolved_at = now() where id = p_id;
    raise exception 'TRADE_NOT_FOUND';
  end if;

  -- Verrouille les deux profils (toujours dans le même ordre) puis vérifie le délai de 12 h
  for v_p in select id, is_admin, last_trade_at from public.profiles
    where id in (v_o.from_user, v_o.to_user) order by id for update
  loop
    if not v_p.is_admin and v_p.last_trade_at is not null and v_p.last_trade_at + interval '12 hours' > now() then
      raise exception 'TRADE_COOLDOWN' using detail = case when v_p.id = v_uid then 'me' else 'them' end,
        hint = (v_p.last_trade_at + interval '12 hours')::text;
    end if;
  end loop;

  perform 1 from public.user_cards where (user_id = v_o.from_user and card_id = v_o.give_card)
    or (user_id = v_o.to_user and card_id = v_o.want_card) for update;
  if public.trade_spare(v_o.from_user, v_o.give_card) < 1 or public.trade_spare(v_o.to_user, v_o.want_card) < 1 then
    update public.trade_offers set status = 'cancelled', resolved_at = now() where id = p_id;
    raise exception 'TRADE_UNAVAILABLE';
  end if;

  -- Chacun cède une copie normale de son doublon…
  update public.user_cards set quantity = quantity - 1 where user_id = v_o.from_user and card_id = v_o.give_card;
  update public.user_cards set quantity = quantity - 1 where user_id = v_o.to_user   and card_id = v_o.want_card;
  -- …et reçoit celle de l'autre
  insert into public.user_cards (user_id, card_id) values (v_o.to_user, v_o.give_card)
    on conflict (user_id, card_id) do update set quantity = public.user_cards.quantity + 1;
  insert into public.user_cards (user_id, card_id) values (v_o.from_user, v_o.want_card)
    on conflict (user_id, card_id) do update set quantity = public.user_cards.quantity + 1;

  update public.trade_offers set status = 'accepted', resolved_at = now() where id = p_id;
  update public.profiles set last_trade_at = now() where id in (v_o.from_user, v_o.to_user);
  if v_o.listing_id is not null then
    update public.trade_listings set status = 'closed', closed_at = now() where id = v_o.listing_id;
    update public.trade_offers set status = 'cancelled', resolved_at = now()
      where listing_id = v_o.listing_id and status = 'pending';
  end if;
  perform public.trade_cleanup();
end $$;
revoke execute on function public.respond_trade_offer(uuid, boolean) from public, anon;
grant  execute on function public.respond_trade_offer(uuid, boolean) to authenticated;

-- Page Échanges : ajoute le marché, mes annonces et le lien offre → annonce.
create or replace function public.trade_overview() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_admin boolean;
  v_last  timestamptz;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  select is_admin, last_trade_at into v_admin, v_last from public.profiles where id = v_uid;
  if not found then raise exception 'Profil introuvable'; end if;
  perform public.trade_cleanup();

  return jsonb_build_object(
    'is_admin', v_admin,
    'next_trade_at', case when not v_admin and v_last is not null and v_last + interval '12 hours' > now()
      then v_last + interval '12 hours' end,
    'mine', coalesce((
      select jsonb_agg(jsonb_build_object('card', to_jsonb(c), 'spare', public.trade_spare(v_uid, c.id)) order by c.card_number)
      from public.user_cards uc join public.cards c on c.id = uc.card_id
      where uc.user_id = v_uid and public.trade_spare(v_uid, c.id) >= 1), '[]'::jsonb),
    'others', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', p.id, 'username', p.username, 'card', to_jsonb(c),
          'spare', public.trade_spare(p.id, c.id), 'owned', exists (
            select 1 from public.user_cards m where m.user_id = v_uid and m.card_id = c.id))
        order by c.card_number, p.username)
      from public.user_cards uc
      join public.profiles p on p.id = uc.user_id
      join public.cards c on c.id = uc.card_id
      where uc.user_id <> v_uid and p.is_admin = v_admin and public.trade_spare(p.id, c.id) >= 1), '[]'::jsonb),
    -- Annonces des autres joueurs du même pool ; offered = j'ai déjà fait une offre dessus
    'market', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'user_id', p.id, 'username', p.username, 'card', to_jsonb(c),
          'created_at', l.created_at,
          'owned', exists (select 1 from public.user_cards m where m.user_id = v_uid and m.card_id = c.id),
          'offered', exists (select 1 from public.trade_offers o where o.listing_id = l.id and o.from_user = v_uid and o.status = 'pending'))
        order by l.created_at desc)
      from public.trade_listings l
      join public.profiles p on p.id = l.user_id
      join public.cards c on c.id = l.card_id
      where l.status = 'open' and l.user_id <> v_uid and p.is_admin = v_admin), '[]'::jsonb),
    'my_listings', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'card', to_jsonb(c), 'created_at', l.created_at,
          'offers', (select count(*) from public.trade_offers o where o.listing_id = l.id and o.status = 'pending'))
        order by l.created_at desc)
      from public.trade_listings l join public.cards c on c.id = l.card_id
      where l.status = 'open' and l.user_id = v_uid), '[]'::jsonb),
    'incoming', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'username', p.username, 'created_at', o.created_at,
          'listing_id', o.listing_id,
          'expires_at', o.created_at + interval '48 hours', 'give', to_jsonb(g), 'want', to_jsonb(w)) order by o.created_at desc)
      from public.trade_offers o
      join public.profiles p on p.id = o.from_user
      join public.cards g on g.id = o.give_card
      join public.cards w on w.id = o.want_card
      where o.to_user = v_uid and o.status = 'pending'), '[]'::jsonb),
    'outgoing', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'username', p.username, 'created_at', o.created_at,
          'listing_id', o.listing_id,
          'expires_at', o.created_at + interval '48 hours', 'give', to_jsonb(g), 'want', to_jsonb(w)) order by o.created_at desc)
      from public.trade_offers o
      join public.profiles p on p.id = o.to_user
      join public.cards g on g.id = o.give_card
      join public.cards w on w.id = o.want_card
      where o.from_user = v_uid and o.status = 'pending'), '[]'::jsonb)
  );
end $$;
revoke execute on function public.trade_overview() from public, anon;
grant  execute on function public.trade_overview() to authenticated;

-- === Pseudos uniques (usernames_unique.sql) ===
-- Pseudos uniques sans tenir compte des majuscules ni des espaces autour : « Arthur » bloque « arthur ».
-- Si la création de l'index échoue, deux comptes existants ont déjà le même pseudo à la casse près :
--   select lower(trim(username)), array_agg(username) from public.profiles group by 1 having count(*) > 1;
-- renomme l'un des deux puis relance ce fichier.
create unique index if not exists profiles_username_lower_uniq on public.profiles (lower(trim(username)));

-- Vérification avant l'inscription (appelée par la page de connexion, même sans être connecté).
create or replace function public.username_available(p_username text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles where lower(trim(username)) = lower(trim(p_username)))
$$;
revoke execute on function public.username_available(text) from public;
grant  execute on function public.username_available(text) to anon, authenticated;

-- === Pourcentages de drop réglables (drop_rates.sql) ===
-- Pourcentages de drop réglables depuis /admin (onglet Drop).
-- Poids en ‰ par rareté (total 1000 = 100 %). Remplace la fonction open_pack() d'admin_pool.sql (même format).
-- À exécuter après admin_pool.sql ; ne plus ré-exécuter admin_pool.sql ensuite (ça remettrait les poids fixes).

create table if not exists public.rarity_weights (
  rarity text primary key check (rarity in ('commun','rare','epique','legendaire','prismatique','unique')),
  weight int not null check (weight >= 0 and weight <= 1000)
);
insert into public.rarity_weights (rarity, weight) values
  ('commun', 600), ('rare', 250), ('epique', 100), ('legendaire', 40), ('prismatique', 9), ('unique', 1)
on conflict (rarity) do nothing;

alter table public.rarity_weights enable row level security;
drop policy if exists "rarity_weights: lecture" on public.rarity_weights;
create policy "rarity_weights: lecture" on public.rarity_weights for select to authenticated using (true);
grant select on public.rarity_weights to authenticated;

-- Enregistre les 6 poids d'un coup (admin seulement) ; le total doit faire 1000 ‰.
create or replace function public.set_rarity_weights(p_weights jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_r text;
  v_sum int := 0;
begin
  if not public.is_admin() then raise exception 'Réservé à l''admin'; end if;
  foreach v_r in array array['commun','rare','epique','legendaire','prismatique','unique'] loop
    if (p_weights->>v_r) is null or (p_weights->>v_r)::int < 0 then raise exception 'WEIGHTS_INVALID'; end if;
    v_sum := v_sum + (p_weights->>v_r)::int;
  end loop;
  if v_sum <> 1000 then raise exception 'WEIGHTS_TOTAL'; end if;
  insert into public.rarity_weights (rarity, weight)
    select r, (p_weights->>r)::int from unnest(array['commun','rare','epique','legendaire','prismatique','unique']) r
  on conflict (rarity) do update set weight = excluded.weight;
end $$;
revoke execute on function public.set_rarity_weights(jsonb) from public, anon;
grant  execute on function public.set_rarity_weights(jsonb) to authenticated;

create or replace function public.open_pack() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_now   timestamptz := now();
  v_last  timestamptz;
  v_admin boolean;
  v_total int;
  v_roll  int;
  v_acc   int;
  v_rar   record;
  v_pick  text;
  v_n     int;
  v_card  public.cards;
  v_new   boolean;
  v_slots jsonb;
  v_all   jsonb := '[]'::jsonb;
  v_drawn uuid[] := '{}';   -- cartes déjà tirées dans CE pack (pas de doublon dans un même pack)
  v_ex    uuid[];
  v_holo  boolean;
  v_q     int;
  v_h     int;
  -- Poids en ‰ réglés par l'admin (table rarity_weights) ; valeurs par défaut si une rareté manque
  w jsonb := '{"commun":600,"rare":250,"epique":100,"legendaire":40,"prismatique":9,"unique":1}'::jsonb
    || coalesce((select jsonb_object_agg(rarity, weight) from public.rarity_weights), '{}'::jsonb);
begin
  if v_uid is null then raise exception 'Non connecté'; end if;

  select last_free_crate_at, is_admin into v_last, v_admin from public.profiles where id = v_uid for update;
  if not found then raise exception 'Profil introuvable'; end if;
  -- Les admins n'ont pas de cooldown (pour tester)
  if not v_admin and v_last is not null and v_now < v_last + interval '90 minutes' then
    raise exception 'COOLDOWN' using detail = (v_last + interval '90 minutes')::text;
  end if;
  if not exists (select 1 from public.cards) then raise exception 'Aucune carte disponible'; end if;
  if not v_admin then update public.profiles set last_free_crate_at = v_now where id = v_uid; end if;

  for i in 1..5 loop
    -- Raretés qui ont au moins une carte tirable dans le pool du joueur (admins à part)
    v_ex := v_drawn;
    select coalesce(sum((w->>rarity)::int), 0) into v_total from (
      select distinct c.rarity from public.cards c
      where public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin) and c.id <> all(v_ex)
    ) r;
    if v_total = 0 and cardinality(v_ex) > 0 then
      -- Moins de 5 cartes différentes disponibles : on autorise alors les répétitions
      v_ex := '{}';
      select coalesce(sum((w->>rarity)::int), 0) into v_total from (
        select distinct c.rarity from public.cards c
        where public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin)
      ) r;
    end if;
    if v_total = 0 then
      -- Seuls des Uniques déjà trouvés existent : on donne une carte au hasard
      select * into v_card from public.cards order by random() limit 1;
    else
    -- 32 bits crypto-sûrs mod total
    v_roll := (('x' || lpad(encode(extensions.gen_random_bytes(4), 'hex'), 16, '0'))::bit(64)::bigint % v_total)::int;
    v_acc := 0; v_pick := null;
    for v_rar in
      select rarity from (
        select distinct c.rarity from public.cards c
        where public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin) and c.id <> all(v_ex)
      ) r order by array_position(array['commun','rare','epique','legendaire','prismatique','unique'], rarity)
    loop
      v_acc := v_acc + (w->>v_rar.rarity)::int;
      if v_roll < v_acc then v_pick := v_rar.rarity; exit; end if;
    end loop;

    select count(*) into v_n from public.cards c
      where c.rarity = v_pick and public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin) and c.id <> all(v_ex);
    v_roll := (('x' || lpad(encode(extensions.gen_random_bytes(4), 'hex'), 16, '0'))::bit(64)::bigint % v_n)::int;
    select * into v_card from public.cards
      where id = (select c.id from public.cards c
        where c.rarity = v_pick and public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin) and c.id <> all(v_ex)
        order by c.card_number offset v_roll limit 1)
      for update;
    -- Course sur un Unique : quelqu'un du même pool l'a pris entre-temps → on retombe sur une autre carte
    if not public.card_drawable(v_card.id, v_card.rarity, v_card.first_discovered_by, v_admin) then
      select * into v_card from public.cards where rarity <> 'unique' and id <> all(v_drawn) order by random() limit 1;
      if v_card.id is null then select * into v_card from public.cards order by random() limit 1; end if;
    end if;
    end if;

    v_drawn := v_drawn || v_card.id;
    -- Version holo : 1 chance sur 20 par carte tirée (modifier le 20 ci-dessous pour changer la rareté)
    v_holo := (('x' || lpad(encode(extensions.gen_random_bytes(2), 'hex'), 16, '0'))::bit(64)::bigint % 20) = 0;
    select quantity, holo_quantity into v_q, v_h from public.user_cards where user_id = v_uid and card_id = v_card.id;
    -- « Nouveau » = première fois que le joueur obtient CETTE version (normale ou holo)
    v_new := case when v_holo then coalesce(v_h, 0) = 0 else coalesce(v_q, 0) - coalesce(v_h, 0) = 0 end;
    insert into public.user_cards (user_id, card_id, holo_quantity) values (v_uid, v_card.id, case when v_holo then 1 else 0 end)
      on conflict (user_id, card_id) do update set quantity = public.user_cards.quantity + 1,
        holo_quantity = public.user_cards.holo_quantity + case when v_holo then 1 else 0 end;
    -- Les tirages des admins ne laissent aucune trace commune (fil « Derniers exploits », First Drop)
    if not v_admin then
      -- Le fil « Derniers exploits » ne garde que les Légendaires (ou mieux) et les holo
      if v_holo or array_position(array['commun','rare','epique','legendaire','prismatique','unique'], v_card.rarity) >= 4 then
        insert into public.pulls_log (user_id, card_id, is_holo) values (v_uid, v_card.id, v_holo);
      end if;
      update public.cards set first_discovered_by = v_uid where id = v_card.id and first_discovered_by is null;
    end if;

    v_all := v_all || jsonb_build_array(jsonb_build_object('pos', i, 'card', to_jsonb(v_card), 'is_new', v_new, 'is_holo', v_holo,
      'rank', array_position(array['commun','rare','epique','legendaire','prismatique','unique'], v_card.rarity)));
  end loop;

  -- De la moins rare à la plus rare : la meilleure carte est révélée en dernier
  select jsonb_agg(jsonb_build_object('card', e->'card', 'is_new', e->'is_new', 'is_holo', e->'is_holo')
    order by (e->>'rank')::int, (e->>'is_holo')::boolean, (e->>'pos')::int)
    into v_slots from jsonb_array_elements(v_all) e;
  return jsonb_build_object('slots', v_slots, 'next_at', v_now + interval '90 minutes');
end $$;
revoke execute on function public.open_pack() from public, anon;
grant  execute on function public.open_pack() to authenticated;
