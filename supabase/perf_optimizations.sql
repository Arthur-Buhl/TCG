-- Optimisations SQL de performance (Plan A) :
--  1. Index manquants sur trade_offers, trade_listings, private_trades, user_cards et cards.
--  2. Policies RLS et is_admin() optimisées avec (select auth.uid()) / (select public.is_admin()) (InitPlan).
--  3. Purge automatique de pulls_log déplacée dans un trigger sur insertion (au lieu de scanner à chaque /trades).
--  4. trade_cleanup() réécrit ensembliste sans appels ligne-par-ligne à trade_spare().
--  5. trade_overview() 100 % lecture seule (STABLE) : zéro écriture/verrou à l'ouverture de /trades.
--  6. trade_cleanup() exécuté lors des créations (create_listing, create_trade_offer, create_private_trade).
--  7. count_pending_trades() optimisé avec (select auth.uid()).
--
-- À exécuter dans le SQL Editor de Supabase (après db_cleanup.sql et secret_mode.sql).

-- === 1. Index ===
create index if not exists trade_offers_listing_pending_idx
  on public.trade_offers (listing_id)
  where status = 'pending' and listing_id is not null;

create index if not exists trade_offers_to_created_idx
  on public.trade_offers (to_user, created_at desc)
  where status = 'pending';

create index if not exists trade_offers_resolved_idx
  on public.trade_offers (coalesce(resolved_at, created_at))
  where status in ('accepted', 'refused', 'cancelled', 'expired');

create index if not exists trade_listings_open_created_idx
  on public.trade_listings (created_at desc)
  where status = 'open';

create index if not exists trade_listings_closed_idx
  on public.trade_listings (coalesce(closed_at, created_at))
  where status = 'closed';

create index if not exists private_trades_to_status_created_idx
  on public.private_trades (to_user, status, created_at desc)
  where status in ('awaiting_counter', 'awaiting_confirm');

create index if not exists private_trades_from_status_created_idx
  on public.private_trades (from_user, status, created_at desc)
  where status in ('awaiting_counter', 'awaiting_confirm');

create index if not exists private_trades_resolved_idx
  on public.private_trades (coalesce(resolved_at, created_at))
  where status in ('accepted', 'refused', 'cancelled', 'expired');

create index if not exists user_cards_card_id_idx
  on public.user_cards (card_id);

create index if not exists cards_rarity_number_idx
  on public.cards (rarity, card_number);

-- === 2. RLS & is_admin() (InitPlan) ===
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = (select auth.uid())), false)
$$;

drop policy if exists "user_cards: les siennes" on public.user_cards;
create policy "user_cards: les siennes" on public.user_cards
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "trade_offers: les miennes" on public.trade_offers;
create policy "trade_offers: les miennes" on public.trade_offers
  for select to authenticated
  using (from_user = (select auth.uid()) or to_user = (select auth.uid()));

drop policy if exists "private_trades: les miens" on public.private_trades;
create policy "private_trades: les miens" on public.private_trades
  for select to authenticated
  using (from_user = (select auth.uid()) or to_user = (select auth.uid()));

drop policy if exists "cards: admin insert" on public.cards;
drop policy if exists "cards: admin update" on public.cards;
drop policy if exists "cards: admin delete" on public.cards;
create policy "cards: admin insert" on public.cards
  for insert to authenticated with check ((select public.is_admin()));
create policy "cards: admin update" on public.cards
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "cards: admin delete" on public.cards
  for delete to authenticated using ((select public.is_admin()));

drop policy if exists "invitations: admin lecture" on public.invitations;
create policy "invitations: admin lecture" on public.invitations
  for select to authenticated using ((select public.is_admin()));

drop policy if exists "admin_images: admin select" on public.admin_images;
drop policy if exists "admin_images: admin insert" on public.admin_images;
drop policy if exists "admin_images: admin update" on public.admin_images;
drop policy if exists "admin_images: admin delete" on public.admin_images;
create policy "admin_images: admin select" on public.admin_images
  for select to authenticated using ((select public.is_admin()));
create policy "admin_images: admin insert" on public.admin_images
  for insert to authenticated with check ((select public.is_admin()));
create policy "admin_images: admin update" on public.admin_images
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin_images: admin delete" on public.admin_images
  for delete to authenticated using ((select public.is_admin()));

drop policy if exists "cards bucket: admin insert" on storage.objects;
drop policy if exists "cards bucket: admin update" on storage.objects;
drop policy if exists "cards bucket: admin delete" on storage.objects;
create policy "cards bucket: admin insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'cards' and (select public.is_admin()));
create policy "cards bucket: admin update" on storage.objects
  for update to authenticated using (bucket_id = 'cards' and (select public.is_admin()));
create policy "cards bucket: admin delete" on storage.objects
  for delete to authenticated using (bucket_id = 'cards' and (select public.is_admin()));

drop policy if exists "admin-images bucket: admin select" on storage.objects;
drop policy if exists "admin-images bucket: admin insert" on storage.objects;
drop policy if exists "admin-images bucket: admin delete" on storage.objects;
create policy "admin-images bucket: admin select" on storage.objects
  for select to authenticated using (bucket_id = 'admin-images' and (select public.is_admin()));
create policy "admin-images bucket: admin insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'admin-images' and (select public.is_admin()));
create policy "admin-images bucket: admin delete" on storage.objects
  for delete to authenticated using (bucket_id = 'admin-images' and (select public.is_admin()));

-- === 3. Purge pulls_log sur insertion uniquement ===
create or replace function public.trim_pulls_log() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.pulls_log
  where id not in (
    select id from public.pulls_log
    order by created_at desc, id desc
    limit 100
  );
  return null;
end $$;
revoke execute on function public.trim_pulls_log() from public, anon, authenticated;

drop trigger if exists on_pulls_log_trim on public.pulls_log;
create trigger on_pulls_log_trim
  after insert on public.pulls_log
  for each statement execute function public.trim_pulls_log();

-- === 4. trade_cleanup() ensembliste (sans trade_spare ligne-par-ligne ni scan pulls_log) ===
create or replace function public.trade_cleanup() returns void
language sql security definer set search_path = '' as $$
  -- Annonces publiques expirées après 24 h ou doublon indisponible
  update public.trade_listings l set status = 'closed', closed_at = now()
    where l.status = 'open'
      and (
        l.created_at < now() - interval '24 hours'
        or not exists (
          select 1 from public.user_cards uc
          where uc.user_id = l.user_id and uc.card_id = l.card_id
            and uc.quantity > 1 and uc.quantity > uc.holo_quantity
        )
      );

  -- Offres publiques expirées après 24 h, liées à une annonce fermée, ou doublon indisponible
  update public.trade_offers set status = 'expired', resolved_at = now()
    where status = 'pending' and created_at < now() - interval '24 hours';

  update public.trade_offers o set status = 'cancelled', resolved_at = now()
    where o.status = 'pending'
      and (
        not exists (
          select 1 from public.user_cards uc
          where uc.user_id = o.from_user and uc.card_id = o.give_card
            and uc.quantity > 1 and uc.quantity > uc.holo_quantity
        )
        or not exists (
          select 1 from public.user_cards uc
          where uc.user_id = o.to_user and uc.card_id = o.want_card
            and uc.quantity > 1 and uc.quantity > uc.holo_quantity
        )
      );

  update public.trade_offers o set status = 'cancelled', resolved_at = now()
    from public.trade_listings l
    where o.listing_id = l.id and o.status = 'pending' and l.status = 'closed';

  -- Échanges privés expirés après 24 h ou doublon indisponible
  update public.private_trades set status = 'expired', resolved_at = now()
    where status in ('awaiting_counter', 'awaiting_confirm')
      and created_at < now() - interval '24 hours';

  update public.private_trades pt set status = 'cancelled', resolved_at = now()
    where pt.status in ('awaiting_counter', 'awaiting_confirm')
      and (
        not exists (
          select 1 from public.user_cards uc
          where uc.user_id = pt.from_user and uc.card_id = pt.give_card
            and uc.quantity > 1 and uc.quantity > uc.holo_quantity
        )
        or (
          pt.status = 'awaiting_confirm'
          and (
            pt.want_card is null
            or not exists (
              select 1 from public.user_cards uc
              where uc.user_id = pt.to_user and uc.card_id = pt.want_card
                and uc.quantity > 1 and uc.quantity > uc.holo_quantity
            )
          )
        )
      );

  -- Purge définitive des anciens échanges résolus (> 7 jours)
  delete from public.trade_offers
    where status in ('accepted', 'refused', 'cancelled', 'expired')
      and coalesce(resolved_at, created_at) < now() - interval '7 days';
  delete from public.trade_listings
    where status = 'closed'
      and coalesce(closed_at, created_at) < now() - interval '7 days';
  delete from public.private_trades
    where status in ('accepted', 'refused', 'cancelled', 'expired')
      and coalesce(resolved_at, created_at) < now() - interval '7 days';
$$;
revoke execute on function public.trade_cleanup() from public, anon, authenticated;

-- === 5. trade_overview() 100 % lecture seule (STABLE) ===
create or replace function public.trade_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  v_admin  boolean;
  v_last   timestamptz;
  v_now    timestamptz := now();
  v_cutoff timestamptz := v_now - interval '24 hours';
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  select is_admin, last_trade_at into v_admin, v_last from public.profiles where id = v_uid;
  if not found then raise exception 'Profil introuvable'; end if;

  return jsonb_build_object(
    'is_admin', v_admin,
    'next_trade_at', case when not v_admin and v_last is not null and v_last + interval '12 hours' > v_now
      then v_last + interval '12 hours' end,
    'mine', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'card', public.card_public_json(c),
          'spare', least(uc.quantity - 1, uc.quantity - uc.holo_quantity)
        ) order by c.card_number
      )
      from public.user_cards uc
      join public.cards c on c.id = uc.card_id
      where uc.user_id = v_uid
        and uc.quantity > 1
        and uc.quantity > uc.holo_quantity), '[]'::jsonb),
    'players', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username) order by lower(p.username))
      from public.profiles p
      where p.id <> v_uid and p.is_admin = v_admin), '[]'::jsonb),
    'market', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', l.id,
          'user_id', p.id,
          'username', p.username,
          'card', public.card_public_json(c),
          'created_at', l.created_at,
          'expires_at', l.created_at + interval '24 hours',
          'owned', exists (select 1 from public.user_cards m where m.user_id = v_uid and m.card_id = c.id),
          'offered', exists (
            select 1 from public.trade_offers o
            where o.listing_id = l.id and o.from_user = v_uid and o.status = 'pending' and o.created_at > v_cutoff
          )
        ) order by l.created_at desc)
      from public.trade_listings l
      join public.profiles p on p.id = l.user_id
      join public.cards c on c.id = l.card_id
      join public.user_cards uc on uc.user_id = l.user_id and uc.card_id = l.card_id
      where l.status = 'open'
        and l.created_at > v_cutoff
        and l.user_id <> v_uid
        and p.is_admin = v_admin
        and uc.quantity > 1
        and uc.quantity > uc.holo_quantity), '[]'::jsonb),
    'my_listings', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', l.id,
          'card', public.card_public_json(c),
          'created_at', l.created_at,
          'expires_at', l.created_at + interval '24 hours',
          'offers', (
            select count(*) from public.trade_offers o
            where o.listing_id = l.id and o.status = 'pending' and o.created_at > v_cutoff
          )
        ) order by l.created_at desc)
      from public.trade_listings l
      join public.cards c on c.id = l.card_id
      join public.user_cards uc on uc.user_id = l.user_id and uc.card_id = l.card_id
      where l.status = 'open'
        and l.created_at > v_cutoff
        and l.user_id = v_uid
        and uc.quantity > 1
        and uc.quantity > uc.holo_quantity), '[]'::jsonb),
    'incoming', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', o.id,
          'username', p.username,
          'created_at', o.created_at,
          'listing_id', o.listing_id,
          'expires_at', o.created_at + interval '24 hours',
          'give', public.card_public_json(g),
          'want', public.card_public_json(w)
        ) order by o.created_at desc)
      from public.trade_offers o
      join public.profiles p on p.id = o.from_user
      join public.cards g on g.id = o.give_card
      join public.cards w on w.id = o.want_card
      join public.user_cards ug on ug.user_id = o.from_user and ug.card_id = o.give_card
      join public.user_cards uw on uw.user_id = o.to_user and uw.card_id = o.want_card
      where o.to_user = v_uid
        and o.status = 'pending'
        and o.created_at > v_cutoff
        and ug.quantity > 1 and ug.quantity > ug.holo_quantity
        and uw.quantity > 1 and uw.quantity > uw.holo_quantity
        and (o.listing_id is null or exists (
          select 1 from public.trade_listings l
          where l.id = o.listing_id and l.status = 'open' and l.created_at > v_cutoff
        ))), '[]'::jsonb),
    'outgoing', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', o.id,
          'username', p.username,
          'created_at', o.created_at,
          'listing_id', o.listing_id,
          'expires_at', o.created_at + interval '24 hours',
          'give', public.card_public_json(g),
          'want', public.card_public_json(w)
        ) order by o.created_at desc)
      from public.trade_offers o
      join public.profiles p on p.id = o.to_user
      join public.cards g on g.id = o.give_card
      join public.cards w on w.id = o.want_card
      join public.user_cards ug on ug.user_id = o.from_user and ug.card_id = o.give_card
      join public.user_cards uw on uw.user_id = o.to_user and uw.card_id = o.want_card
      where o.from_user = v_uid
        and o.status = 'pending'
        and o.created_at > v_cutoff
        and ug.quantity > 1 and ug.quantity > ug.holo_quantity
        and uw.quantity > 1 and uw.quantity > uw.holo_quantity
        and (o.listing_id is null or exists (
          select 1 from public.trade_listings l
          where l.id = o.listing_id and l.status = 'open' and l.created_at > v_cutoff
        ))), '[]'::jsonb),
    'private_trades', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', pt.id,
          'role', case when pt.from_user = v_uid then 'sender' else 'recipient' end,
          'other_username', case when pt.from_user = v_uid then pto.username else pfr.username end,
          'status', pt.status,
          'give', public.card_public_json(g),
          'want', case when w.id is not null then public.card_public_json(w) else null end,
          'created_at', pt.created_at,
          'expires_at', pt.created_at + interval '24 hours'
        ) order by pt.created_at desc)
      from public.private_trades pt
      join public.profiles pfr on pfr.id = pt.from_user
      join public.profiles pto on pto.id = pt.to_user
      join public.cards g on g.id = pt.give_card
      join public.user_cards ug on ug.user_id = pt.from_user and ug.card_id = pt.give_card
      left join public.cards w on w.id = pt.want_card
      left join public.user_cards uw on uw.user_id = pt.to_user and uw.card_id = pt.want_card
      where (pt.from_user = v_uid or pt.to_user = v_uid)
        and pt.status in ('awaiting_counter', 'awaiting_confirm')
        and pt.created_at > v_cutoff
        and ug.quantity > 1 and ug.quantity > ug.holo_quantity
        and (pt.status = 'awaiting_counter'
             or (pt.want_card is not null and uw.quantity > 1 and uw.quantity > uw.holo_quantity))), '[]'::jsonb)
  );
end $$;
revoke execute on function public.trade_overview() from public, anon;
grant  execute on function public.trade_overview() to authenticated;

-- === 6. Nettoyage au début des créations d'annonces / échanges ===
create or replace function public.create_listing(p_card uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  perform public.trade_cleanup();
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

create or replace function public.create_trade_offer(p_to uuid, p_give uuid, p_want uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  perform public.trade_cleanup();
  if p_to = v_uid then raise exception 'TRADE_SELF'; end if;
  if (select is_admin from public.profiles where id = v_uid) is distinct from
     (select is_admin from public.profiles where id = p_to) then raise exception 'TRADE_POOL'; end if;
  if (select rarity from public.cards where id = p_give) is distinct from
     (select rarity from public.cards where id = p_want) then raise exception 'TRADE_RARITY'; end if;
  if public.trade_spare(v_uid, p_give) < 1 or public.trade_spare(p_to, p_want) < 1 then
    raise exception 'TRADE_UNAVAILABLE';
  end if;
  if exists (select 1 from public.trade_offers where status = 'pending' and from_user = v_uid and to_user = p_to
             and give_card = p_give and want_card = p_want and created_at > now() - interval '24 hours') then
    raise exception 'TRADE_EXISTS';
  end if;
  if (select count(*) from public.trade_offers where status = 'pending' and from_user = v_uid
      and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'TRADE_LIMIT';
  end if;
  insert into public.trade_offers (from_user, to_user, give_card, want_card)
    values (v_uid, p_to, p_give, p_want) returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.create_trade_offer(uuid, uuid, uuid) from public, anon;
grant  execute on function public.create_trade_offer(uuid, uuid, uuid) to authenticated;

create or replace function public.create_private_trade(p_to uuid, p_give uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  perform public.trade_cleanup();
  if p_to = v_uid then raise exception 'TRADE_SELF'; end if;
  if (select is_admin from public.profiles where id = v_uid) is distinct from
     (select is_admin from public.profiles where id = p_to) then raise exception 'TRADE_POOL'; end if;
  if public.trade_spare(v_uid, p_give) < 1 then raise exception 'TRADE_UNAVAILABLE'; end if;
  if exists (select 1 from public.private_trades
             where from_user = v_uid and to_user = p_to and give_card = p_give
               and status in ('awaiting_counter', 'awaiting_confirm')
               and created_at > now() - interval '24 hours') then
    raise exception 'TRADE_EXISTS';
  end if;
  if (select count(*) from public.private_trades
      where from_user = v_uid and status in ('awaiting_counter', 'awaiting_confirm')) >= 10 then
    raise exception 'TRADE_LIMIT';
  end if;
  insert into public.private_trades (from_user, to_user, give_card)
    values (v_uid, p_to, p_give) returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.create_private_trade(uuid, uuid) from public, anon;
grant  execute on function public.create_private_trade(uuid, uuid) to authenticated;

-- === 7. count_pending_trades() optimisé ===
create or replace function public.count_pending_trades() returns int
language sql stable security definer set search_path = '' as $$
  with me as (
    select (select auth.uid()) as uid, now() - interval '24 hours' as cutoff
  )
  select (
    coalesce((
      select count(*)::int from public.trade_offers, me
      where to_user = me.uid and status = 'pending' and created_at > me.cutoff
    ), 0)
    + coalesce((
      select count(*)::int from public.private_trades, me
      where to_user = me.uid and status = 'awaiting_counter' and created_at > me.cutoff
    ), 0)
    + coalesce((
      select count(*)::int from public.private_trades, me
      where from_user = me.uid and status = 'awaiting_confirm' and created_at > me.cutoff
    ), 0)
  );
$$;
revoke execute on function public.count_pending_trades() from public, anon;
grant  execute on function public.count_pending_trades() to authenticated;
