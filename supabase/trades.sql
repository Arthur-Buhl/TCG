-- Échanges entre joueurs : un doublon contre un doublon de même rareté.
--  * On ne donne que des copies normales (les holo ne s'échangent pas) et on garde toujours au moins 1 exemplaire.
--  * 1 échange accepté toutes les 12 h par joueur (pour les deux joueurs) ; les admins n'ont pas de limite.
--  * Les admins échangent seulement entre admins, les joueurs entre joueurs (pool à part, cf. admin_pool.sql).
--  * Une proposition expire au bout de 48 h, et s'annule si l'un des deux n'a plus le doublon.
-- Tout passe par des fonctions security definer : le client ne peut rien écrire directement.

alter table public.profiles add column if not exists last_trade_at timestamptz;

create table if not exists public.trade_offers (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.profiles(id) on delete cascade,
  to_user   uuid not null references public.profiles(id) on delete cascade,
  give_card uuid not null references public.cards(id) on delete cascade,   -- doublon donné par from_user
  want_card uuid not null references public.cards(id) on delete cascade,   -- doublon demandé à to_user
  status text not null default 'pending' check (status in ('pending','accepted','refused','cancelled','expired')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check (from_user <> to_user)
);
create index if not exists trade_offers_to_idx   on public.trade_offers (to_user)   where status = 'pending';
create index if not exists trade_offers_from_idx on public.trade_offers (from_user) where status = 'pending';

alter table public.trade_offers enable row level security;
drop policy if exists "trade_offers: les miennes" on public.trade_offers;
create policy "trade_offers: les miennes" on public.trade_offers for select to authenticated
  using (from_user = auth.uid() or to_user = auth.uid());
grant select on public.trade_offers to authenticated;

-- Nombre de copies que ce joueur peut céder : copies normales, en gardant au moins 1 exemplaire.
create or replace function public.trade_spare(p_user uuid, p_card uuid) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select greatest(0, least(quantity - 1, quantity - holo_quantity))
    from public.user_cards where user_id = p_user and card_id = p_card), 0)
$$;
revoke execute on function public.trade_spare(uuid, uuid) from public, anon, authenticated;

-- Range les propositions : expirées au bout de 48 h, annulées si une carte n'est plus disponible.
create or replace function public.trade_cleanup() returns void
language sql security definer set search_path = '' as $$
  update public.trade_offers set status = 'expired', resolved_at = now()
    where status = 'pending' and created_at < now() - interval '48 hours';
  update public.trade_offers set status = 'cancelled', resolved_at = now()
    where status = 'pending'
      and (public.trade_spare(from_user, give_card) < 1 or public.trade_spare(to_user, want_card) < 1);
$$;
revoke execute on function public.trade_cleanup() from public, anon, authenticated;

-- Tout ce qu'affiche la page Échanges, en un appel.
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
    -- Mes doublons échangeables
    'mine', coalesce((
      select jsonb_agg(jsonb_build_object('card', to_jsonb(c), 'spare', public.trade_spare(v_uid, c.id)) order by c.card_number)
      from public.user_cards uc join public.cards c on c.id = uc.card_id
      where uc.user_id = v_uid and public.trade_spare(v_uid, c.id) >= 1), '[]'::jsonb),
    -- Les doublons des autres joueurs du même pool
    'others', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', p.id, 'username', p.username, 'card', to_jsonb(c),
          'spare', public.trade_spare(p.id, c.id), 'owned', exists (
            select 1 from public.user_cards m where m.user_id = v_uid and m.card_id = c.id))
        order by c.card_number, p.username)
      from public.user_cards uc
      join public.profiles p on p.id = uc.user_id
      join public.cards c on c.id = uc.card_id
      where uc.user_id <> v_uid and p.is_admin = v_admin and public.trade_spare(p.id, c.id) >= 1), '[]'::jsonb),
    'incoming', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'username', p.username, 'created_at', o.created_at,
          'expires_at', o.created_at + interval '48 hours', 'give', to_jsonb(g), 'want', to_jsonb(w)) order by o.created_at desc)
      from public.trade_offers o
      join public.profiles p on p.id = o.from_user
      join public.cards g on g.id = o.give_card
      join public.cards w on w.id = o.want_card
      where o.to_user = v_uid and o.status = 'pending'), '[]'::jsonb),
    'outgoing', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'username', p.username, 'created_at', o.created_at,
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

-- Proposer : mon doublon p_give contre le doublon p_want du joueur p_to (même rareté).
create or replace function public.create_trade_offer(p_to uuid, p_give uuid, p_want uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if p_to = v_uid then raise exception 'TRADE_SELF'; end if;
  if (select is_admin from public.profiles where id = v_uid) is distinct from
     (select is_admin from public.profiles where id = p_to) then raise exception 'TRADE_POOL'; end if;
  if (select rarity from public.cards where id = p_give) is distinct from
     (select rarity from public.cards where id = p_want) then raise exception 'TRADE_RARITY'; end if;
  if public.trade_spare(v_uid, p_give) < 1 or public.trade_spare(p_to, p_want) < 1 then
    raise exception 'TRADE_UNAVAILABLE';
  end if;
  if exists (select 1 from public.trade_offers where status = 'pending' and from_user = v_uid and to_user = p_to
             and give_card = p_give and want_card = p_want and created_at > now() - interval '48 hours') then
    raise exception 'TRADE_EXISTS';
  end if;
  if (select count(*) from public.trade_offers where status = 'pending' and from_user = v_uid
      and created_at > now() - interval '48 hours') >= 10 then
    raise exception 'TRADE_LIMIT';
  end if;
  insert into public.trade_offers (from_user, to_user, give_card, want_card)
    values (v_uid, p_to, p_give, p_want) returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.create_trade_offer(uuid, uuid, uuid) from public, anon;
grant  execute on function public.create_trade_offer(uuid, uuid, uuid) to authenticated;

-- Répondre à une proposition reçue. Accepter échange les deux cartes d'un seul coup.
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
  perform public.trade_cleanup();
end $$;
revoke execute on function public.respond_trade_offer(uuid, boolean) from public, anon;
grant  execute on function public.respond_trade_offer(uuid, boolean) to authenticated;

-- Retirer une proposition que j'ai envoyée.
create or replace function public.cancel_trade_offer(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.trade_offers set status = 'cancelled', resolved_at = now()
    where id = p_id and from_user = auth.uid() and status = 'pending';
  if not found then raise exception 'TRADE_NOT_FOUND'; end if;
end $$;
revoke execute on function public.cancel_trade_offer(uuid) from public, anon;
grant  execute on function public.cancel_trade_offer(uuid) to authenticated;
