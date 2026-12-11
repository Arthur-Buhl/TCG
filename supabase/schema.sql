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
  card_number int not null unique check (card_number between 1 and 3),
  name text not null,
  flavor_text text not null default '',
  rarity text not null default 'legendary' check (rarity = 'legendary'),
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

-- Inscription : vérifie le code d'invitation et crée le profil
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.raw_user_meta_data->>'invite_code', '') is distinct from
     (select value from public.app_secrets where key = 'invite_code') then
    raise exception 'Code d''invitation invalide';
  end if;
  insert into public.profiles (id, username)
  values (new.id, trim(new.raw_user_meta_data->>'username'));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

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

-- Données de démo
insert into public.cards (card_number, name, flavor_text) values
 (1, 'Lucas, Seigneur du Kebab de 4h', 'Capable de commander un menu maxi-best-of les yeux fermés après 6h de soirée.'),
 (2, 'Thomas, l''Homme des 5 Minutes', 'Sa notion du temps défie la physique : 5 minutes chez lui équivalent à 45 minutes terrestres.'),
 (3, 'Maxime, PDG du Remboursement Demain', 'Aussi rare que son virement Lydia : 0,1% de chance d''apparition.');

-- APRÈS ta propre inscription :
-- update public.profiles set is_admin = true where username = 'TON_PSEUDO';
