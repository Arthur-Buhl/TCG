-- Compte en 1 seule requête SQL les actions d'échange en attente pour la pastille de navigation
-- (offres publiques reçues + échanges privés en attente d'action, 24 h max).
-- À exécuter dans le SQL Editor de Supabase (après trades_v2.sql).

create or replace function public.count_pending_trades() returns int
language sql stable security definer set search_path = '' as $$
  select (
    coalesce((
      select count(*)::int from public.trade_offers
      where to_user = auth.uid() and status = 'pending' and created_at > now() - interval '24 hours'
    ), 0)
    + coalesce((
      select count(*)::int from public.private_trades
      where to_user = auth.uid() and status = 'awaiting_counter' and created_at > now() - interval '24 hours'
    ), 0)
    + coalesce((
      select count(*)::int from public.private_trades
      where from_user = auth.uid() and status = 'awaiting_confirm' and created_at > now() - interval '24 hours'
    ), 0)
  );
$$;
revoke execute on function public.count_pending_trades() from public, anon;
grant  execute on function public.count_pending_trades() to authenticated;
