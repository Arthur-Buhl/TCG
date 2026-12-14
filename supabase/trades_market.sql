-- Marché des échanges : on met un doublon « au marché », visible par tous les joueurs de son pool.
-- Les autres proposent un de leurs doublons de même rareté ; le vendeur accepte l'offre qu'il préfère
-- et l'échange se fait (mêmes règles que trades.sql : 12 h entre deux échanges, admins entre admins).
-- À exécuter après trades.sql.

create table if not exists public.trade_listings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  card_id uuid not null references public.cards(id) on delete cascade,
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create unique index if not exists trade_listings_open_uniq on public.trade_listings (user_id, card_id) where status = 'open';

alter table public.trade_listings enable row level security;
-- Lecture réservée aux fonctions ci-dessous (le pool admin/joueurs y est filtré)
alter table public.trade_offers add column if not exists listing_id uuid references public.trade_listings(id) on delete set null;

-- Range aussi les annonces : fermées si le vendeur n'a plus le doublon (et leurs offres annulées).
create or replace function public.trade_cleanup() returns void
language sql security definer set search_path = '' as $$
  update public.trade_offers set status = 'expired', resolved_at = now()
    where status = 'pending' and created_at < now() - interval '48 hours';
  update public.trade_offers set status = 'cancelled', resolved_at = now()
    where status = 'pending'
      and (public.trade_spare(from_user, give_card) < 1 or public.trade_spare(to_user, want_card) < 1);
  update public.trade_listings set status = 'closed', closed_at = now()
    where status = 'open' and public.trade_spare(user_id, card_id) < 1;
  update public.trade_offers o set status = 'cancelled', resolved_at = now()
    from public.trade_listings l
    where o.listing_id = l.id and o.status = 'pending' and l.status = 'closed';
$$;
revoke execute on function public.trade_cleanup() from public, anon, authenticated;

-- Mettre un doublon au marché.
create or replace function public.create_listing(p_card uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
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

-- Retirer mon annonce (les offres reçues dessus sont annulées).
create or replace function public.cancel_listing(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.trade_listings set status = 'closed', closed_at = now()
    where id = p_id and user_id = auth.uid() and status = 'open';
  if not found then raise exception 'TRADE_NOT_FOUND'; end if;
  update public.trade_offers set status = 'cancelled', resolved_at = now()
    where listing_id = p_id and status = 'pending';
end $$;
revoke execute on function public.cancel_listing(uuid) from public, anon;
grant  execute on function public.cancel_listing(uuid) to authenticated;

-- Proposer mon doublon p_give contre la carte d'une annonce du marché.
create or replace function public.offer_on_listing(p_listing uuid, p_give uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_l  public.trade_listings;
  v_id uuid;
begin
  select * into v_l from public.trade_listings where id = p_listing and status = 'open';
  if not found then raise exception 'TRADE_NOT_FOUND'; end if;
  if exists (select 1 from public.trade_offers where listing_id = p_listing and from_user = auth.uid() and status = 'pending') then
    raise exception 'TRADE_EXISTS';
  end if;
  -- Mêmes vérifications qu'une proposition directe (rareté, pool, doublons, limite)
  v_id := public.create_trade_offer(v_l.user_id, p_give, v_l.card_id);
  update public.trade_offers set listing_id = p_listing where id = v_id;
  return v_id;
end $$;
revoke execute on function public.offer_on_listing(uuid, uuid) from public, anon;
grant  execute on function public.offer_on_listing(uuid, uuid) to authenticated;

-- Accepter une offre faite sur une annonce ferme l'annonce et annule les autres offres dessus.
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

  if v_o.created_at < now() - interval '48 hours' then
    update public.trade_offers set status = 'expired', resolved_at = now() where id = p_id;
    raise exception 'TRADE_NOT_FOUND';
  end if;

  -- Verrouille les deux profils (toujours dans le même ordre) puis vérifie le délai de 12 h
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

  -- Chacun cède une copie normale de son doublon…
  update public.user_cards set quantity = quantity - 1 where user_id = v_o.from_user and card_id = v_o.give_card;
  update public.user_cards set quantity = quantity - 1 where user_id = v_o.to_user   and card_id = v_o.want_card;
  -- …et reçoit celle de l'autre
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

-- Page Échanges : ajoute le marché, mes annonces et le lien offre → annonce.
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
    'others', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', p.id, 'username', p.username, 'card', to_jsonb(c),
          'spare', public.trade_spare(p.id, c.id), 'owned', exists (
            select 1 from public.user_cards m where m.user_id = v_uid and m.card_id = c.id))
        order by c.card_number, p.username)
      from public.user_cards uc
      join public.profiles p on p.id = uc.user_id
      join public.cards c on c.id = uc.card_id
      where uc.user_id <> v_uid and p.is_admin = v_admin and public.trade_spare(p.id, c.id) >= 1), '[]'::jsonb),
    -- Annonces des autres joueurs du même pool ; offered = j'ai déjà fait une offre dessus
    'market', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'user_id', p.id, 'username', p.username, 'card', to_jsonb(c),
          'created_at', l.created_at,
          'owned', exists (select 1 from public.user_cards m where m.user_id = v_uid and m.card_id = c.id),
          'offered', exists (select 1 from public.trade_offers o where o.listing_id = l.id and o.from_user = v_uid and o.status = 'pending'))
        order by l.created_at desc)
      from public.trade_listings l
      join public.profiles p on p.id = l.user_id
      join public.cards c on c.id = l.card_id
      where l.status = 'open' and l.user_id <> v_uid and p.is_admin = v_admin), '[]'::jsonb),
    'my_listings', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'card', to_jsonb(c), 'created_at', l.created_at,
          'offers', (select count(*) from public.trade_offers o where o.listing_id = l.id and o.status = 'pending'))
        order by l.created_at desc)
      from public.trade_listings l join public.cards c on c.id = l.card_id
      where l.status = 'open' and l.user_id = v_uid), '[]'::jsonb),
    'incoming', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'username', p.username, 'created_at', o.created_at,
          'listing_id', o.listing_id,
          'expires_at', o.created_at + interval '48 hours', 'give', to_jsonb(g), 'want', to_jsonb(w)) order by o.created_at desc)
      from public.trade_offers o
      join public.profiles p on p.id = o.from_user
      join public.cards g on g.id = o.give_card
      join public.cards w on w.id = o.want_card
      where o.to_user = v_uid and o.status = 'pending'), '[]'::jsonb),
    'outgoing', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'username', p.username, 'created_at', o.created_at,
          'listing_id', o.listing_id,
          'expires_at', o.created_at + interval '48 hours', 'give', to_jsonb(g), 'want', to_jsonb(w)) order by o.created_at desc)
      from public.trade_offers o
      join public.profiles p on p.id = o.to_user
      join public.cards g on g.id = o.give_card
      join public.cards w on w.id = o.want_card
      where o.from_user = v_uid and o.status = 'pending'), '[]'::jsonb)
  );
end $$;
revoke execute on function public.trade_overview() from public, anon;
grant  execute on function public.trade_overview() to authenticated;
