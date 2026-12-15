-- Échanges v2 :
--  1. Marché public (24 h max) : tu mets un doublon au marché, les autres proposent un doublon de même rareté, tu acceptes ou refuses.
--  2. Échanges privés (24 h max) : tu cherches un joueur par pseudo et lui proposes un de tes doublons ;
--     il choisit un de ses doublons de même rareté en retour (ou refuse), puis l'émetteur accepte ou refuse.
-- À exécuter après trades_market.sql dans le SQL Editor Supabase.

create table if not exists public.private_trades (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.profiles(id) on delete cascade,
  to_user   uuid not null references public.profiles(id) on delete cascade,
  give_card uuid not null references public.cards(id) on delete cascade,
  want_card uuid references public.cards(id) on delete cascade,
  status text not null default 'awaiting_counter'
    check (status in ('awaiting_counter','awaiting_confirm','accepted','refused','cancelled','expired')),
  created_at timestamptz not null default now(),
  countered_at timestamptz,
  resolved_at timestamptz,
  check (from_user <> to_user)
);
create index if not exists private_trades_to_idx   on public.private_trades (to_user)   where status in ('awaiting_counter','awaiting_confirm');
create index if not exists private_trades_from_idx on public.private_trades (from_user) where status in ('awaiting_counter','awaiting_confirm');

alter table public.private_trades enable row level security;
drop policy if exists "private_trades: les miens" on public.private_trades;
create policy "private_trades: les miens" on public.private_trades for select to authenticated
  using (from_user = auth.uid() or to_user = auth.uid());
grant select on public.private_trades to authenticated;

-- Nettoyage unifié : 24 h max pour le marché public ET les échanges privés.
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
$$;
revoke execute on function public.trade_cleanup() from public, anon, authenticated;

-- Offre sur une annonce publique (vérifie aussi la limite de 24 h).
create or replace function public.offer_on_listing(p_listing uuid, p_give uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_l  public.trade_listings;
  v_id uuid;
begin
  select * into v_l from public.trade_listings where id = p_listing and status = 'open';
  if not found or v_l.created_at < now() - interval '24 hours' then
    update public.trade_listings set status = 'closed', closed_at = now() where id = p_listing and status = 'open';
    raise exception 'TRADE_NOT_FOUND';
  end if;
  if exists (select 1 from public.trade_offers where listing_id = p_listing and from_user = auth.uid() and status = 'pending') then
    raise exception 'TRADE_EXISTS';
  end if;
  v_id := public.create_trade_offer(v_l.user_id, p_give, v_l.card_id);
  update public.trade_offers set listing_id = p_listing where id = v_id;
  return v_id;
end $$;
revoke execute on function public.offer_on_listing(uuid, uuid) from public, anon;
grant  execute on function public.offer_on_listing(uuid, uuid) to authenticated;

-- Réponse à une offre publique (expiration 24 h).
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

  if v_o.created_at < now() - interval '24 hours' then
    update public.trade_offers set status = 'expired', resolved_at = now() where id = p_id;
    raise exception 'TRADE_NOT_FOUND';
  end if;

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

  update public.user_cards set quantity = quantity - 1 where user_id = v_o.from_user and card_id = v_o.give_card;
  update public.user_cards set quantity = quantity - 1 where user_id = v_o.to_user   and card_id = v_o.want_card;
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

-- 1) Émetteur : envoyer une demande d'échange privé (mon doublon p_give → au joueur p_to).
create or replace function public.create_private_trade(p_to uuid, p_give uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if p_to = v_uid then raise exception 'TRADE_SELF'; end if;
  if (select is_admin from public.profiles where id = v_uid) is distinct from
     (select is_admin from public.profiles where id = p_to) then raise exception 'TRADE_POOL'; end if;
  if public.trade_spare(v_uid, p_give) < 1 then raise exception 'TRADE_UNAVAILABLE'; end if;
  if exists (select 1 from public.private_trades
             where from_user = v_uid and to_user = p_to and give_card = p_give
               and status in ('awaiting_counter','awaiting_confirm')
               and created_at > now() - interval '24 hours') then
    raise exception 'TRADE_EXISTS';
  end if;
  if (select count(*) from public.private_trades
      where from_user = v_uid and status in ('awaiting_counter','awaiting_confirm')) >= 10 then
    raise exception 'TRADE_LIMIT';
  end if;
  insert into public.private_trades (from_user, to_user, give_card)
    values (v_uid, p_to, p_give) returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.create_private_trade(uuid, uuid) from public, anon;
grant  execute on function public.create_private_trade(uuid, uuid) to authenticated;

-- 2) Destinataire : proposer un de ses doublons (même rareté) en échange de la demande privée.
create or replace function public.counter_private_trade(p_id uuid, p_card uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_t   public.private_trades;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  select * into v_t from public.private_trades where id = p_id and to_user = v_uid for update;
  if not found or v_t.status <> 'awaiting_counter' then raise exception 'TRADE_NOT_FOUND'; end if;
  if v_t.created_at < now() - interval '24 hours' then
    update public.private_trades set status = 'expired', resolved_at = now() where id = p_id;
    raise exception 'TRADE_NOT_FOUND';
  end if;
  if p_card = v_t.give_card then raise exception 'TRADE_UNAVAILABLE'; end if;
  if (select rarity from public.cards where id = p_card) is distinct from
     (select rarity from public.cards where id = v_t.give_card) then raise exception 'TRADE_RARITY'; end if;
  if public.trade_spare(v_uid, p_card) < 1 or public.trade_spare(v_t.from_user, v_t.give_card) < 1 then
    raise exception 'TRADE_UNAVAILABLE';
  end if;
  update public.private_trades
    set want_card = p_card, status = 'awaiting_confirm', countered_at = now()
    where id = p_id;
end $$;
revoke execute on function public.counter_private_trade(uuid, uuid) from public, anon;
grant  execute on function public.counter_private_trade(uuid, uuid) to authenticated;

-- 3) Réponse à un échange privé :
--    * p_accept = false : le destinataire refuse une demande (awaiting_counter) OU l'émetteur refuse la contre-proposition (awaiting_confirm).
--    * p_accept = true  : l'émetteur accepte la contre-proposition (awaiting_confirm) → échange atomique.
create or replace function public.respond_private_trade(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_t   public.private_trades;
  v_p   record;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  select * into v_t from public.private_trades where id = p_id for update;
  if not found then raise exception 'TRADE_NOT_FOUND'; end if;

  if not p_accept then
    if (v_t.to_user = v_uid and v_t.status = 'awaiting_counter')
       or (v_t.from_user = v_uid and v_t.status = 'awaiting_confirm') then
      update public.private_trades set status = 'refused', resolved_at = now() where id = p_id;
      return;
    end if;
    raise exception 'TRADE_NOT_FOUND';
  end if;

  -- Seul l'émetteur peut accepter une contre-proposition
  if v_t.from_user <> v_uid or v_t.status <> 'awaiting_confirm' or v_t.want_card is null then
    raise exception 'TRADE_NOT_FOUND';
  end if;

  if v_t.created_at < now() - interval '24 hours' then
    update public.private_trades set status = 'expired', resolved_at = now() where id = p_id;
    raise exception 'TRADE_NOT_FOUND';
  end if;

  for v_p in select id, is_admin, last_trade_at from public.profiles
    where id in (v_t.from_user, v_t.to_user) order by id for update
  loop
    if not v_p.is_admin and v_p.last_trade_at is not null and v_p.last_trade_at + interval '12 hours' > now() then
      raise exception 'TRADE_COOLDOWN' using detail = case when v_p.id = v_uid then 'me' else 'them' end,
        hint = (v_p.last_trade_at + interval '12 hours')::text;
    end if;
  end loop;

  perform 1 from public.user_cards where (user_id = v_t.from_user and card_id = v_t.give_card)
    or (user_id = v_t.to_user and card_id = v_t.want_card) for update;
  if public.trade_spare(v_t.from_user, v_t.give_card) < 1 or public.trade_spare(v_t.to_user, v_t.want_card) < 1 then
    update public.private_trades set status = 'cancelled', resolved_at = now() where id = p_id;
    raise exception 'TRADE_UNAVAILABLE';
  end if;

  update public.user_cards set quantity = quantity - 1 where user_id = v_t.from_user and card_id = v_t.give_card;
  update public.user_cards set quantity = quantity - 1 where user_id = v_t.to_user   and card_id = v_t.want_card;
  insert into public.user_cards (user_id, card_id) values (v_t.to_user, v_t.give_card)
    on conflict (user_id, card_id) do update set quantity = public.user_cards.quantity + 1;
  insert into public.user_cards (user_id, card_id) values (v_t.from_user, v_t.want_card)
    on conflict (user_id, card_id) do update set quantity = public.user_cards.quantity + 1;

  update public.private_trades set status = 'accepted', resolved_at = now() where id = p_id;
  update public.profiles set last_trade_at = now() where id in (v_t.from_user, v_t.to_user);
  perform public.trade_cleanup();
end $$;
revoke execute on function public.respond_private_trade(uuid, boolean) from public, anon;
grant  execute on function public.respond_private_trade(uuid, boolean) to authenticated;

-- 4) Émetteur : annuler une demande privée en cours.
create or replace function public.cancel_private_trade(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.private_trades set status = 'cancelled', resolved_at = now()
    where id = p_id and from_user = auth.uid() and status in ('awaiting_counter','awaiting_confirm');
  if not found then raise exception 'TRADE_NOT_FOUND'; end if;
end $$;
revoke execute on function public.cancel_private_trade(uuid) from public, anon;
grant  execute on function public.cancel_private_trade(uuid) to authenticated;

-- Vue complète de la page Échanges (marché public 24 h + échanges privés 24 h + liste des joueurs du pool).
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
    'players', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username) order by lower(p.username))
      from public.profiles p
      where p.id <> v_uid and p.is_admin = v_admin), '[]'::jsonb),
    'market', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'user_id', p.id, 'username', p.username, 'card', to_jsonb(c),
          'created_at', l.created_at, 'expires_at', l.created_at + interval '24 hours',
          'owned', exists (select 1 from public.user_cards m where m.user_id = v_uid and m.card_id = c.id),
          'offered', exists (select 1 from public.trade_offers o where o.listing_id = l.id and o.from_user = v_uid and o.status = 'pending'))
        order by l.created_at desc)
      from public.trade_listings l
      join public.profiles p on p.id = l.user_id
      join public.cards c on c.id = l.card_id
      where l.status = 'open' and l.user_id <> v_uid and p.is_admin = v_admin), '[]'::jsonb),
    'my_listings', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'card', to_jsonb(c), 'created_at', l.created_at,
          'expires_at', l.created_at + interval '24 hours',
          'offers', (select count(*) from public.trade_offers o where o.listing_id = l.id and o.status = 'pending'))
        order by l.created_at desc)
      from public.trade_listings l join public.cards c on c.id = l.card_id
      where l.status = 'open' and l.user_id = v_uid), '[]'::jsonb),
    'incoming', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'username', p.username, 'created_at', o.created_at,
          'listing_id', o.listing_id,
          'expires_at', o.created_at + interval '24 hours', 'give', to_jsonb(g), 'want', to_jsonb(w)) order by o.created_at desc)
      from public.trade_offers o
      join public.profiles p on p.id = o.from_user
      join public.cards g on g.id = o.give_card
      join public.cards w on w.id = o.want_card
      where o.to_user = v_uid and o.status = 'pending'), '[]'::jsonb),
    'outgoing', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'username', p.username, 'created_at', o.created_at,
          'listing_id', o.listing_id,
          'expires_at', o.created_at + interval '24 hours', 'give', to_jsonb(g), 'want', to_jsonb(w)) order by o.created_at desc)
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
          'give', to_jsonb(g),
          'want', case when w.id is not null then to_jsonb(w) else null end,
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
