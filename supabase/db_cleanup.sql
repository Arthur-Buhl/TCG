-- Économie BDD & bande passante JSON :
--  1. Purge automatique des vieux échanges/annonces résolus de plus de 7 jours et plafond de 100 lignes sur pulls_log.
--  2. `card_public_json()` n'envoie que les 5 champs utiles des cartes dans `trade_overview()` (pas de colonnes historiques).
-- À exécuter dans le SQL Editor de Supabase (après trades_v2.sql).

create or replace function public.card_public_json(c public.cards) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id,
    'card_number', c.card_number,
    'name', c.name,
    'rarity', c.rarity,
    'image_url', c.image_url
  )
$$;
revoke execute on function public.card_public_json(public.cards) from public, anon, authenticated;

-- Range les échanges (24 h max) et purge l'historique résolu > 7 jours + les anciens pulls_log (> 100 derniers).
create or replace function public.trade_cleanup() returns void
language sql security definer set search_path = '' as $$
  -- Annonces publiques expirées après 24 h ou doublon indisponible
  update public.trade_listings set status = 'closed', closed_at = now()
    where status = 'open'
      and (created_at < now() - interval '24 hours' or public.trade_spare(user_id, card_id) < 1);

  -- Offres publiques expirées après 24 h, liées à une annonce fermée, ou doublon indisponible
  update public.trade_offers set status = 'expired', resolved_at = now()
    where status = 'pending' and created_at < now() - interval '24 hours';
  update public.trade_offers set status = 'cancelled', resolved_at = now()
    where status = 'pending'
      and (public.trade_spare(from_user, give_card) < 1 or public.trade_spare(to_user, want_card) < 1);
  update public.trade_offers o set status = 'cancelled', resolved_at = now()
    from public.trade_listings l
    where o.listing_id = l.id and o.status = 'pending' and l.status = 'closed';

  -- Échanges privés expirés après 24 h ou doublon indisponible
  update public.private_trades set status = 'expired', resolved_at = now()
    where status in ('awaiting_counter','awaiting_confirm') and created_at < now() - interval '24 hours';
  update public.private_trades set status = 'cancelled', resolved_at = now()
    where status in ('awaiting_counter','awaiting_confirm')
      and (public.trade_spare(from_user, give_card) < 1
           or (status = 'awaiting_confirm' and (want_card is null or public.trade_spare(to_user, want_card) < 1)));

  -- Purge définitive des anciens échanges résolus (> 7 jours)
  delete from public.trade_offers
    where status in ('accepted','refused','cancelled','expired')
      and coalesce(resolved_at, created_at) < now() - interval '7 days';
  delete from public.trade_listings
    where status = 'closed'
      and coalesce(closed_at, created_at) < now() - interval '7 days';
  delete from public.private_trades
    where status in ('accepted','refused','cancelled','expired')
      and coalesce(resolved_at, created_at) < now() - interval '7 days';

  -- Ne conserve que les 100 derniers exploits dans pulls_log
  delete from public.pulls_log
    where id not in (select id from public.pulls_log order by created_at desc limit 100);
$$;
revoke execute on function public.trade_cleanup() from public, anon, authenticated;

-- Vue complète de la page Échanges avec payload JSON carte allégé.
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
      select jsonb_agg(jsonb_build_object('card', public.card_public_json(c), 'spare', public.trade_spare(v_uid, c.id)) order by c.card_number)
      from public.user_cards uc join public.cards c on c.id = uc.card_id
      where uc.user_id = v_uid and public.trade_spare(v_uid, c.id) >= 1), '[]'::jsonb),
    'players', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username) order by lower(p.username))
      from public.profiles p
      where p.id <> v_uid and p.is_admin = v_admin), '[]'::jsonb),
    'market', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'user_id', p.id, 'username', p.username, 'card', public.card_public_json(c),
          'created_at', l.created_at, 'expires_at', l.created_at + interval '24 hours',
          'owned', exists (select 1 from public.user_cards m where m.user_id = v_uid and m.card_id = c.id),
          'offered', exists (select 1 from public.trade_offers o where o.listing_id = l.id and o.from_user = v_uid and o.status = 'pending'))
        order by l.created_at desc)
      from public.trade_listings l
      join public.profiles p on p.id = l.user_id
      join public.cards c on c.id = l.card_id
      where l.status = 'open' and l.user_id <> v_uid and p.is_admin = v_admin), '[]'::jsonb),
    'my_listings', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'card', public.card_public_json(c), 'created_at', l.created_at,
          'expires_at', l.created_at + interval '24 hours',
          'offers', (select count(*) from public.trade_offers o where o.listing_id = l.id and o.status = 'pending'))
        order by l.created_at desc)
      from public.trade_listings l join public.cards c on c.id = l.card_id
      where l.status = 'open' and l.user_id = v_uid), '[]'::jsonb),
    'incoming', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'username', p.username, 'created_at', o.created_at,
          'listing_id', o.listing_id,
          'expires_at', o.created_at + interval '24 hours', 'give', public.card_public_json(g), 'want', public.card_public_json(w)) order by o.created_at desc)
      from public.trade_offers o
      join public.profiles p on p.id = o.from_user
      join public.cards g on g.id = o.give_card
      join public.cards w on w.id = o.want_card
      where o.to_user = v_uid and o.status = 'pending'), '[]'::jsonb),
    'outgoing', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'username', p.username, 'created_at', o.created_at,
          'listing_id', o.listing_id,
          'expires_at', o.created_at + interval '24 hours', 'give', public.card_public_json(g), 'want', public.card_public_json(w)) order by o.created_at desc)
      from public.trade_offers o
      join public.profiles p on p.id = o.to_user
      join public.cards g on g.id = o.give_card
      join public.cards w on w.id = o.want_card
      where o.from_user = v_uid and o.status = 'pending'), '[]'::jsonb),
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
      left join public.cards w on w.id = pt.want_card
      where (pt.from_user = v_uid or pt.to_user = v_uid)
        and pt.status in ('awaiting_counter','awaiting_confirm')), '[]'::jsonb)
  );
end $$;
revoke execute on function public.trade_overview() from public, anon;
grant  execute on function public.trade_overview() to authenticated;
