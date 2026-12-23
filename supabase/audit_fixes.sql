-- Audit : Secrètes cachées aux joueurs qui ne les ont pas, et pastille « Échanges » juste.
-- À exécuter dans le SQL Editor de Supabase (après roulette.sql). Relançable sans risque, aucune donnée modifiée.

-- === 1. Une Secrète n'est lisible que par ses propriétaires et les admins ===
-- Les tirages, échanges et classements passent par des fonctions SECURITY DEFINER : ils ne changent pas.
drop policy if exists "cards: lecture" on public.cards;
create policy "cards: lecture" on public.cards
  for select to authenticated
  using (
    rarity <> 'unique'
    or (select public.is_admin())
    or exists (
      select 1 from public.user_cards uc
      where uc.card_id = cards.id and uc.user_id = (select auth.uid())
    )
  );

-- === 2. Pastille de la barre du haut : mêmes filtres que trade_overview() ===
create or replace function public.count_pending_trades() returns int
language sql stable security definer set search_path = '' as $$
  with me as (
    select (select auth.uid()) as uid, now() - interval '24 hours' as cutoff
  )
  select (
    (select count(*) from public.trade_offers o
      cross join me
      join public.user_cards ug on ug.user_id = o.from_user and ug.card_id = o.give_card
      join public.user_cards uw on uw.user_id = o.to_user and uw.card_id = o.want_card
      where o.to_user = me.uid and o.status = 'pending' and o.created_at > me.cutoff
        and ug.quantity > 1 and ug.quantity > ug.holo_quantity
        and uw.quantity > 1 and uw.quantity > uw.holo_quantity
        and (o.listing_id is null or exists (
          select 1 from public.trade_listings l
          where l.id = o.listing_id and l.status = 'open' and l.created_at > me.cutoff
        )))
    + (select count(*) from public.private_trades pt
      cross join me
      join public.user_cards ug on ug.user_id = pt.from_user and ug.card_id = pt.give_card
      where pt.to_user = me.uid and pt.status = 'awaiting_counter' and pt.created_at > me.cutoff
        and ug.quantity > 1 and ug.quantity > ug.holo_quantity)
    + (select count(*) from public.private_trades pt
      cross join me
      join public.user_cards ug on ug.user_id = pt.from_user and ug.card_id = pt.give_card
      join public.user_cards uw on uw.user_id = pt.to_user and uw.card_id = pt.want_card
      where pt.from_user = me.uid and pt.status = 'awaiting_confirm' and pt.created_at > me.cutoff
        and ug.quantity > 1 and ug.quantity > ug.holo_quantity
        and uw.quantity > 1 and uw.quantity > uw.holo_quantity)
  )::int;
$$;
revoke execute on function public.count_pending_trades() from public, anon;
grant  execute on function public.count_pending_trades() to authenticated;

-- === 3. Contrôle (lecture seule) : les deux lignes doivent afficher « OK » ===
select 'Ouverture des boosters' as controle,
  case when exists (
    select 1 from pg_proc where oid = to_regprocedure('public.open_pack()') and prosrc like '%bonus_packs%'
  ) then 'OK' else 'À corriger : relance la section 6 (open_pack) de account_boosters_messages.sql' end as resultat
union all
select 'Secrètes cachées',
  case when (
    select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'cards' and cmd in ('SELECT', 'ALL')
  ) = 1 then 'OK' else 'À corriger : une autre règle de lecture existe sur la table cards' end;
