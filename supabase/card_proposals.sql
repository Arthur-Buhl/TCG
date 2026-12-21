-- Propositions de cartes par les joueurs et validation/création par les admins.
-- À exécuter dans le SQL Editor de Supabase (après account_boosters_messages.sql).

-- === 1. Table public.card_proposals ===
create table if not exists public.card_proposals (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid references public.profiles(id) on delete set null,
  proposer_username      text not null,
  name                   text not null check (char_length(trim(name)) between 1 and 80),
  rarity                 text not null check (rarity in ('commun','rare','epique','legendaire','prismatique','unique')),
  note                   text not null default '' check (char_length(note) <= 300),
  image_path             text,
  status                 text not null default 'pending' check (status in ('pending','approved','rejected')),
  review_note            text not null default '' check (char_length(review_note) <= 300),
  reviewed_by            uuid references public.profiles(id) on delete set null,
  reviewed_by_username   text,
  reviewed_at            timestamptz,
  created_card_id        uuid references public.cards(id) on delete set null,
  created_card_number    int,
  created_card_image_url text,
  created_at             timestamptz not null default now()
);

create index if not exists card_proposals_status_created_idx
  on public.card_proposals (status, created_at desc);
create index if not exists card_proposals_user_created_idx
  on public.card_proposals (user_id, created_at desc);

alter table public.card_proposals enable row level security;

drop policy if exists "card_proposals: select own or admin" on public.card_proposals;
drop policy if exists "card_proposals: delete pending own or admin" on public.card_proposals;

create policy "card_proposals: select own or admin" on public.card_proposals
  for select to authenticated
  using ((select auth.uid()) = user_id or (select public.is_admin()));

create policy "card_proposals: delete pending own or admin" on public.card_proposals
  for delete to authenticated
  using (((select auth.uid()) = user_id and status = 'pending') or (select public.is_admin()));

-- Pas de policy insert/update directe : les créations et validations passent par les RPC SECURITY DEFINER.
grant select, delete on public.card_proposals to authenticated;

-- === 2. Bucket Storage privé card-proposals ===
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('card-proposals', 'card-proposals', false, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
  on conflict (id) do update
    set public = false,
        file_size_limit = 2097152,
        allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png'];

drop policy if exists "card-proposals bucket: select own or admin" on storage.objects;
drop policy if exists "card-proposals bucket: insert own" on storage.objects;
drop policy if exists "card-proposals bucket: delete own or admin" on storage.objects;

create policy "card-proposals bucket: select own or admin" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'card-proposals'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin()))
  );

create policy "card-proposals bucket: insert own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'card-proposals'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "card-proposals bucket: delete own or admin" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'card-proposals'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin()))
  );

-- === 3. Soumission d'une proposition par un joueur ===
create or replace function public.submit_card_proposal(
  p_name       text,
  p_rarity     text,
  p_image_path text,
  p_note       text default ''
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid        uuid := auth.uid();
  v_clean_name text := trim(coalesce(p_name, ''));
  v_clean_note text := trim(coalesce(p_note, ''));
  v_clean_path text := trim(coalesce(p_image_path, ''));
  v_username   text;
  v_admin      boolean;
  v_id         uuid;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if char_length(v_clean_name) < 1 or char_length(v_clean_name) > 80 then
    raise exception 'PROPOSAL_NAME_LENGTH';
  end if;
  if char_length(v_clean_note) > 300 then
    raise exception 'PROPOSAL_NOTE_LENGTH';
  end if;

  -- Verrouille le profil pour éviter le contournement concurrent du plafond de 5 propositions.
  select username, is_admin into v_username, v_admin
    from public.profiles
    where id = v_uid
    for update;
  if not found then raise exception 'Profil introuvable'; end if;

  if v_admin then
    if p_rarity not in ('commun','rare','epique','legendaire','prismatique','unique') then
      raise exception 'PROPOSAL_INVALID_RARITY';
    end if;
  else
    if p_rarity not in ('commun','rare','epique','legendaire','prismatique') then
      raise exception 'PROPOSAL_INVALID_RARITY';
    end if;
  end if;

  if v_clean_path = ''
     or left(v_clean_path, char_length(v_uid::text) + 1) <> v_uid::text || '/'
     or position('..' in v_clean_path) > 0 then
    raise exception 'PROPOSAL_INVALID_IMAGE';
  end if;

  if not v_admin and (
    select count(*) from public.card_proposals
    where user_id = v_uid and status = 'pending'
  ) >= 5 then
    raise exception 'PROPOSAL_LIMIT';
  end if;

  insert into public.card_proposals (user_id, proposer_username, name, rarity, note, image_path)
    values (v_uid, v_username, v_clean_name, p_rarity, v_clean_note, v_clean_path)
    returning id into v_id;

  return v_id;
end $$;
revoke execute on function public.submit_card_proposal(text, text, text, text) from public, anon;
grant  execute on function public.submit_card_proposal(text, text, text, text) to authenticated;

-- === 4. Acceptation par un admin : crée la carte atomiquement ===
create or replace function public.approve_card_proposal(
  p_proposal_id uuid,
  p_name        text,
  p_rarity      text,
  p_image_url   text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid         uuid := auth.uid();
  v_clean_name  text := trim(coalesce(p_name, ''));
  v_clean_url   text := trim(coalesce(p_image_url, ''));
  v_admin_name  text;
  v_prop        public.card_proposals;
  v_next_number int;
  v_card_id     uuid;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if not public.is_admin() then raise exception 'ADMIN_ONLY'; end if;

  if char_length(v_clean_name) < 1 or char_length(v_clean_name) > 80 then
    raise exception 'PROPOSAL_NAME_LENGTH';
  end if;
  if p_rarity not in ('commun','rare','epique','legendaire','prismatique','unique') then
    raise exception 'PROPOSAL_INVALID_RARITY';
  end if;
  if v_clean_url = '' then
    raise exception 'PROPOSAL_INVALID_IMAGE';
  end if;

  select * into v_prop
    from public.card_proposals
    where id = p_proposal_id
    for update;
  if not found or v_prop.status <> 'pending' then
    raise exception 'PROPOSAL_NOT_PENDING';
  end if;

  select username into v_admin_name from public.profiles where id = v_uid;

  -- Verrou consultatif pour attribuer le prochain card_number sans collision concurrente.
  perform pg_advisory_xact_lock(hashtext('public.cards.card_number'));
  select coalesce(max(card_number), 0) + 1 into v_next_number from public.cards;

  insert into public.cards (card_number, name, rarity, image_url)
    values (v_next_number, v_clean_name, p_rarity, v_clean_url)
    returning id into v_card_id;

  update public.card_proposals
    set name                   = v_clean_name,
        rarity                 = p_rarity,
        status                 = 'approved',
        reviewed_by            = v_uid,
        reviewed_by_username   = coalesce(v_admin_name, 'Admin'),
        reviewed_at            = now(),
        created_card_id        = v_card_id,
        created_card_number    = v_next_number,
        created_card_image_url = v_clean_url,
        image_path             = null
    where id = p_proposal_id;

  return jsonb_build_object(
    'card_id', v_card_id,
    'card_number', v_next_number,
    'old_image_path', v_prop.image_path
  );
end $$;
revoke execute on function public.approve_card_proposal(uuid, text, text, text) from public, anon;
grant  execute on function public.approve_card_proposal(uuid, text, text, text) to authenticated;

-- === 5. Refus par un admin ===
create or replace function public.reject_card_proposal(
  p_proposal_id uuid,
  p_review_note text default ''
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid        uuid := auth.uid();
  v_clean_note text := trim(coalesce(p_review_note, ''));
  v_admin_name text;
  v_prop       public.card_proposals;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if not public.is_admin() then raise exception 'ADMIN_ONLY'; end if;

  if char_length(v_clean_note) > 300 then
    raise exception 'PROPOSAL_NOTE_LENGTH';
  end if;

  select * into v_prop
    from public.card_proposals
    where id = p_proposal_id
    for update;
  if not found or v_prop.status <> 'pending' then
    raise exception 'PROPOSAL_NOT_PENDING';
  end if;

  select username into v_admin_name from public.profiles where id = v_uid;

  update public.card_proposals
    set status               = 'rejected',
        review_note          = v_clean_note,
        reviewed_by          = v_uid,
        reviewed_by_username = coalesce(v_admin_name, 'Admin'),
        reviewed_at          = now(),
        image_path           = null
    where id = p_proposal_id;

  return v_prop.image_path;
end $$;
revoke execute on function public.reject_card_proposal(uuid, text) from public, anon;
grant  execute on function public.reject_card_proposal(uuid, text) to authenticated;
