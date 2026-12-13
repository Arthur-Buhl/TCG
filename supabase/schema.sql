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
  obtained_at timestamptz not null default now(),
  unique (user_id, card_id)
);

create table public.pulls_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  card_id uuid not null references public.cards(id) on delete cascade,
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

-- Ouverture d'un pack : cooldown 90 min, 5 tirages, le tout atomique
create function public.open_pack() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := auth.uid();
  v_now  timestamptz := now();
  v_last timestamptz;
  v_roll int;
  v_card public.cards;
  v_slots jsonb := '[]'::jsonb;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;

  select last_free_crate_at into v_last from public.profiles where id = v_uid for update;
  if not found then raise exception 'Profil introuvable'; end if;
  if v_last is not null and v_now < v_last + interval '90 minutes' then
    raise exception 'COOLDOWN' using detail = (v_last + interval '90 minutes')::text;
  end if;
  update public.profiles set last_free_crate_at = v_now where id = v_uid;

  for i in 1..5 loop
    -- 32 bits crypto-sûrs mod 1000 (biais ~1e-7, négligeable)
    v_roll := (('x' || lpad(encode(extensions.gen_random_bytes(4), 'hex'), 16, '0'))::bit(64)::bigint % 1000)::int;
    v_card := null;
    if v_roll < 3 then
      select * into v_card from public.cards where card_number = v_roll + 1;
    end if;

    if v_card.id is null then
      v_slots := v_slots || jsonb_build_array(jsonb_build_object('legendary', false));
    else
      insert into public.user_cards (user_id, card_id) values (v_uid, v_card.id)
        on conflict (user_id, card_id) do update set quantity = public.user_cards.quantity + 1;
      insert into public.pulls_log (user_id, card_id) values (v_uid, v_card.id);
      update public.cards set first_discovered_by = v_uid
        where id = v_card.id and first_discovered_by is null;
      v_slots := v_slots || jsonb_build_array(jsonb_build_object('legendary', true, 'card', to_jsonb(v_card)));
    end if;
  end loop;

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

