-- Paramètres du compte (pseudo, suppression), dons de boosters par les admins
-- et messages à sens unique des joueurs vers les admins.
-- À exécuter dans le SQL Editor de Supabase (après perf_optimizations.sql).

-- === 1. Colonne bonus_packs & historique des dons ===
alter table public.profiles
  add column if not exists bonus_packs int not null default 0 check (bonus_packs >= 0);

create table if not exists public.booster_grants (
  id                  uuid primary key default gen_random_uuid(),
  to_user             uuid references public.profiles(id) on delete set null,
  to_username         text not null,
  granted_by          uuid references public.profiles(id) on delete set null,
  granted_by_username text not null,
  amount              int not null check (amount > 0),
  created_at          timestamptz not null default now()
);
create index if not exists booster_grants_created_idx on public.booster_grants (created_at desc);

alter table public.booster_grants enable row level security;
drop policy if exists "booster_grants: admin select" on public.booster_grants;
create policy "booster_grants: admin select" on public.booster_grants
  for select to authenticated using ((select public.is_admin()));
grant select on public.booster_grants to authenticated;

-- === 2. Messages à sens unique vers les admins ===
create table if not exists public.admin_messages (
  id              uuid primary key default gen_random_uuid(),
  sender_id       uuid references public.profiles(id) on delete set null,
  sender_username text not null,
  content         text not null check (char_length(trim(content)) between 1 and 1000),
  is_read         boolean not null default false,
  created_at      timestamptz not null default now()
);
create index if not exists admin_messages_read_created_idx
  on public.admin_messages (is_read, created_at desc);
create index if not exists admin_messages_sender_created_idx
  on public.admin_messages (sender_id, created_at desc);

alter table public.admin_messages enable row level security;
drop policy if exists "admin_messages: admin select" on public.admin_messages;
drop policy if exists "admin_messages: admin update" on public.admin_messages;
drop policy if exists "admin_messages: admin delete" on public.admin_messages;
create policy "admin_messages: admin select" on public.admin_messages
  for select to authenticated using ((select public.is_admin()));
create policy "admin_messages: admin update" on public.admin_messages
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin_messages: admin delete" on public.admin_messages
  for delete to authenticated using ((select public.is_admin()));
grant select, update, delete on public.admin_messages to authenticated;

-- === 3. Changement de pseudo ===
create or replace function public.change_username(p_username text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_clean text := trim(coalesce(p_username, ''));
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if char_length(v_clean) < 2 or char_length(v_clean) > 24 then
    raise exception 'USERNAME_LENGTH';
  end if;
  if exists (
    select 1 from public.profiles
    where lower(trim(username)) = lower(v_clean) and id <> v_uid
  ) then
    raise exception 'USERNAME_TAKEN';
  end if;

  update public.profiles set username = v_clean where id = v_uid;
  if not found then raise exception 'Profil introuvable'; end if;
  return v_clean;
exception
  when unique_violation then
    raise exception 'USERNAME_TAKEN';
end $$;
revoke execute on function public.change_username(text) from public, anon;
grant  execute on function public.change_username(text) to authenticated;

-- === 4. Suppression de compte ===
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_admin boolean;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  select is_admin into v_admin from public.profiles where id = v_uid for update;
  if not found then raise exception 'Profil introuvable'; end if;

  if v_admin and (select count(*) from public.profiles where is_admin) <= 1 then
    raise exception 'LAST_ADMIN';
  end if;

  delete from auth.users where id = v_uid;
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant  execute on function public.delete_my_account() to authenticated;

-- Durcit handle_new_user() pour qu'une invitation déjà consommée ne redevienne jamais réutilisable
-- si le compte associé est supprimé (used_by devient null mais used_at reste renseigné).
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
    where code = v_code and used_by is null and used_at is null;
  if not found then raise exception 'Code d''invitation invalide'; end if;
  return new;
end $$;

-- === 5. Don de boosters par les admins ===
create or replace function public.grant_boosters(p_username text, p_amount int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid          uuid := auth.uid();
  v_admin_name   text;
  v_target_id    uuid;
  v_target_name  text;
  v_target_admin boolean;
  v_new_bonus    int;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if not public.is_admin() then raise exception 'ADMIN_ONLY'; end if;
  if p_amount is null or p_amount < 1 or p_amount > 500 then
    raise exception 'INVALID_AMOUNT';
  end if;

  select id, username, is_admin
    into v_target_id, v_target_name, v_target_admin
    from public.profiles
    where lower(trim(username)) = lower(trim(coalesce(p_username, '')))
    for update;
  if not found then raise exception 'USER_NOT_FOUND'; end if;
  if v_target_admin then raise exception 'TARGET_IS_ADMIN'; end if;

  select username into v_admin_name from public.profiles where id = v_uid;

  update public.profiles
    set bonus_packs = bonus_packs + p_amount
    where id = v_target_id
    returning bonus_packs into v_new_bonus;

  insert into public.booster_grants (to_user, to_username, granted_by, granted_by_username, amount)
    values (v_target_id, v_target_name, v_uid, coalesce(v_admin_name, 'Admin'), p_amount);

  return jsonb_build_object(
    'username', v_target_name,
    'added', p_amount,
    'bonus_packs', v_new_bonus
  );
end $$;
revoke execute on function public.grant_boosters(text, int) from public, anon;
grant  execute on function public.grant_boosters(text, int) to authenticated;

-- === 6. open_pack() : support des bonus_packs sans perturber le timer 30 min ===
create or replace function public.open_pack() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid      uuid := auth.uid();
  v_now      timestamptz := now();
  v_last     timestamptz;
  v_new_last timestamptz;
  v_admin    boolean;
  v_bonus    int;
  v_packs    int;
  v_rem      int;
  v_next_at  timestamptz;
  v_total    int;
  v_roll     int;
  v_acc      int;
  v_rar      record;
  v_pick     text;
  v_n        int;
  v_card     public.cards;
  v_new      boolean;
  v_slots    jsonb;
  v_all      jsonb := '[]'::jsonb;
  v_drawn    uuid[] := '{}';
  v_ex       uuid[];
  v_holo     boolean;
  v_q        int;
  v_h        int;
  c_step     constant interval := interval '30 minutes';
  c_max      constant int := 10;
  c_starter  constant int := 5;
  -- Poids en ‰ réglés par l'admin (table rarity_weights)
  w jsonb := '{"commun":600,"rare":250,"epique":100,"legendaire":40,"prismatique":9,"unique":1}'::jsonb
    || coalesce((select jsonb_object_agg(rarity, weight) from public.rarity_weights), '{}'::jsonb);
begin
  if v_uid is null then raise exception 'Non connecté'; end if;

  select last_free_crate_at, is_admin, bonus_packs
    into v_last, v_admin, v_bonus
    from public.profiles where id = v_uid for update;
  if not found then raise exception 'Profil introuvable'; end if;

  if not exists (select 1 from public.cards) then raise exception 'Aucune carte disponible'; end if;

  if v_admin then
    update public.profiles set packs_opened = packs_opened + 1 where id = v_uid;
    v_rem := c_max;
    v_bonus := 0;
    v_next_at := null;
  else
    if v_last is null then
      -- Nouveau compte : 5 boosters de départ ; après ouverture du 1er, il en reste 4 et le suivant recharge dans 30 min
      v_packs := c_starter;
      v_new_last := v_now - (c_step * (c_starter - 1));
      v_rem := v_packs - 1;
      v_next_at := v_new_last + (c_step * (v_rem + 1));
    else
      v_packs := least(c_max, greatest(0, floor(extract(epoch from (v_now - v_last)) / 1800)::int));
      if v_packs >= 1 then
        if v_packs >= c_max then
          -- Au plafond (10/10) : on passe à 9 et le chrono du 10e repart maintenant
          v_new_last := v_now - (c_step * (c_max - 1));
        else
          -- On consomme 1 pack tout en conservant l'avancement vers le suivant
          v_new_last := v_last + c_step;
        end if;
        v_rem := v_packs - 1;
        v_next_at := case when v_rem < c_max then v_new_last + (c_step * (v_rem + 1)) else null end;
      elsif v_bonus >= 1 then
        -- Stack rechargeable à 0 : on consomme un booster offert sans toucher au chrono de recharge
        v_bonus := v_bonus - 1;
        v_new_last := v_last;
        v_rem := 0;
        v_next_at := v_last + c_step;
      else
        raise exception 'COOLDOWN' using detail = (v_last + c_step)::text;
      end if;
    end if;

    update public.profiles
      set last_free_crate_at = v_new_last, bonus_packs = v_bonus, packs_opened = packs_opened + 1
      where id = v_uid;
  end if;

  for i in 1..5 loop
    v_ex := v_drawn;
    select coalesce(sum((w->>rarity)::int), 0) into v_total from (
      select distinct c.rarity from public.cards c
      where public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin) and c.id <> all(v_ex)
    ) r;
    if v_total = 0 and cardinality(v_ex) > 0 then
      v_ex := '{}';
      select coalesce(sum((w->>rarity)::int), 0) into v_total from (
        select distinct c.rarity from public.cards c
        where public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin)
      ) r;
    end if;
    if v_total = 0 then
      select * into v_card from public.cards order by random() limit 1;
    else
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
      if not public.card_drawable(v_card.id, v_card.rarity, v_card.first_discovered_by, v_admin) then
        select * into v_card from public.cards where rarity <> 'unique' and id <> all(v_drawn) order by random() limit 1;
        if v_card.id is null then select * into v_card from public.cards order by random() limit 1; end if;
      end if;
    end if;

    v_drawn := v_drawn || v_card.id;
    v_holo := (('x' || lpad(encode(extensions.gen_random_bytes(2), 'hex'), 16, '0'))::bit(64)::bigint % 20) = 0;
    select quantity, holo_quantity into v_q, v_h from public.user_cards where user_id = v_uid and card_id = v_card.id;
    v_new := case when v_holo then coalesce(v_h, 0) = 0 else coalesce(v_q, 0) - coalesce(v_h, 0) = 0 end;
    insert into public.user_cards (user_id, card_id, holo_quantity) values (v_uid, v_card.id, case when v_holo then 1 else 0 end)
      on conflict (user_id, card_id) do update set quantity = public.user_cards.quantity + 1,
        holo_quantity = public.user_cards.holo_quantity + case when v_holo then 1 else 0 end;
    if not v_admin then
      if v_holo or array_position(array['commun','rare','epique','legendaire','prismatique','unique'], v_card.rarity) >= 4 then
        insert into public.pulls_log (user_id, card_id, is_holo) values (v_uid, v_card.id, v_holo);
      end if;
      update public.cards set first_discovered_by = v_uid where id = v_card.id and first_discovered_by is null;
    end if;

    v_all := v_all || jsonb_build_array(jsonb_build_object('pos', i, 'card', to_jsonb(v_card), 'is_new', v_new, 'is_holo', v_holo,
      'rank', array_position(array['commun','rare','epique','legendaire','prismatique','unique'], v_card.rarity)));
  end loop;

  select jsonb_agg(jsonb_build_object('card', e->'card', 'is_new', e->'is_new', 'is_holo', e->'is_holo')
    order by (e->>'rank')::int, (e->>'is_holo')::boolean, (e->>'pos')::int)
    into v_slots from jsonb_array_elements(v_all) e;
  return jsonb_build_object(
    'slots', v_slots,
    'next_at', v_next_at,
    'packs', v_rem + v_bonus,
    'last_at', v_new_last,
    'bonus_packs', v_bonus
  );
end $$;
revoke execute on function public.open_pack() from public, anon;
grant  execute on function public.open_pack() to authenticated;

-- === 7. Envoi de message à sens unique aux admins ===
create or replace function public.send_admin_message(p_content text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid      uuid := auth.uid();
  v_clean    text := trim(coalesce(p_content, ''));
  v_username text;
  v_admin    boolean;
  v_id       uuid;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if char_length(v_clean) < 3 or char_length(v_clean) > 1000 then
    raise exception 'MESSAGE_LENGTH';
  end if;

  select username, is_admin into v_username, v_admin from public.profiles where id = v_uid;
  if not found then raise exception 'Profil introuvable'; end if;

  if not v_admin and exists (
    select 1 from public.admin_messages
    where sender_id = v_uid and created_at > now() - interval '2 minutes'
  ) then
    raise exception 'MESSAGE_COOLDOWN';
  end if;

  insert into public.admin_messages (sender_id, sender_username, content)
    values (v_uid, v_username, v_clean)
    returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.send_admin_message(text) from public, anon;
grant  execute on function public.send_admin_message(text) to authenticated;
