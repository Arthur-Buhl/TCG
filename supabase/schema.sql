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

-- Ouverture d'un pack : cooldown 90 min, 5 cartes pondérées par rareté, le tout atomique
create function public.open_pack() returns jsonb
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
    -- Raretés qui ont au moins une carte tirable (un Unique déjà trouvé n'est plus tirable)
    v_ex := v_drawn;
    select coalesce(sum((w->>rarity)::int), 0) into v_total from (
      select distinct rarity from public.cards
      where (rarity <> 'unique' or first_discovered_by is null) and id <> all(v_ex)
    ) r;
    if v_total = 0 and cardinality(v_ex) > 0 then
      -- Moins de 5 cartes différentes disponibles : on autorise alors les répétitions
      v_ex := '{}';
      select coalesce(sum((w->>rarity)::int), 0) into v_total from (
        select distinct rarity from public.cards where rarity <> 'unique' or first_discovered_by is null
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
        select distinct rarity from public.cards
        where (rarity <> 'unique' or first_discovered_by is null) and id <> all(v_ex)
      ) r order by array_position(array['commun','rare','epique','legendaire','prismatique','unique'], rarity)
    loop
      v_acc := v_acc + (w->>v_rar.rarity)::int;
      if v_roll < v_acc then v_pick := v_rar.rarity; exit; end if;
    end loop;

    select count(*) into v_n from public.cards
      where rarity = v_pick and (rarity <> 'unique' or first_discovered_by is null) and id <> all(v_ex);
    v_roll := (('x' || lpad(encode(extensions.gen_random_bytes(4), 'hex'), 16, '0'))::bit(64)::bigint % v_n)::int;
    select * into v_card from public.cards
      where id = (select id from public.cards
        where rarity = v_pick and (rarity <> 'unique' or first_discovered_by is null) and id <> all(v_ex)
        order by card_number offset v_roll limit 1)
      for update;
    -- Course sur un Unique : un autre joueur l'a pris entre-temps → on retombe sur un commun
    if v_card.rarity = 'unique' and v_card.first_discovered_by is not null then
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
    -- Le fil « Derniers exploits » ne garde que les Légendaires (ou mieux) et les holo
    if v_holo or array_position(array['commun','rare','epique','legendaire','prismatique','unique'], v_card.rarity) >= 4 then
      insert into public.pulls_log (user_id, card_id, is_holo) values (v_uid, v_card.id, v_holo);
    end if;
    update public.cards set first_discovered_by = v_uid where id = v_card.id and first_discovered_by is null;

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
