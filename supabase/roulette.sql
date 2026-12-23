-- Roulette du Market : miser des coins pour tenter une carte, jusqu'à la Secrète.
-- À exécuter dans le SQL Editor de Supabase (après coins_market.sql et secret_mode.sql).

-- === 1. Paliers et chances réelles (seule source, lue par l'affichage ET par le tirage) ===
-- Poids sur 10000, dans l'ordre : perdu, commun, rare, epique, legendaire, prismatique, unique.
create or replace function public.roulette_odds(p_admin boolean) returns table (bet int, weights int[])
language plpgsql stable security definer set search_path = '' as $$
declare
  c_rarities constant text[] := array['commun','rare','epique','legendaire','prismatique','unique'];
  v_open     text[];
begin
  select coalesce(array_agg(distinct c.rarity), '{}') into v_open
    from public.cards c
    where public.card_drawable(c.id, c.rarity, c.first_discovered_by, p_admin);

  for bet, weights in
    select * from (values
      ( 10, array[5000, 3000, 1400,  440,  130,   20,  10]),
      ( 25, array[4500, 2400, 1800,  900,  330,   50,  20]),
      ( 50, array[4000, 1700, 2000, 1500,  650,  120,  30]),
      (100, array[3500,  750, 1800, 2200, 1300,  400,  50]),
      (250, array[3000,    0, 1000, 2600, 2300,  950, 150]),
      (500, array[2500,    0,    0, 1200, 4000, 2000, 300])
    ) v(b, w) order by b
  loop
    -- Rareté sans carte disponible (ex. Secrètes épuisées) : sa part passe à la rareté juste en dessous.
    for i in reverse 7..2 loop
      if not (c_rarities[i - 1] = any(v_open)) then
        weights[i - 1] := weights[i - 1] + weights[i];
        weights[i] := 0;
      end if;
    end loop;
    return next;
  end loop;
end $$;
revoke execute on function public.roulette_odds(boolean) from public, anon, authenticated;

create or replace function public.roulette_info() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_agg(jsonb_build_object('bet', o.bet, 'weights', o.weights) order by o.bet)
    from public.roulette_odds(coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false)) o
$$;
revoke execute on function public.roulette_info() from public, anon;
grant  execute on function public.roulette_info() to authenticated;

-- === 2. Lancer : débit, tirage et gain dans une seule transaction ===
create or replace function public.spin_roulette(p_bet int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c_rarities constant text[] := array['commun','rare','epique','legendaire','prismatique','unique'];
  v_uid     uuid := auth.uid();
  v_admin   boolean;
  v_coins   int;
  v_weights int[];
  v_roll    int;
  v_acc     int := 0;
  v_tier    int := 1;
  v_n       int;
  v_card    public.cards;
  v_holo    boolean;
  v_q       int;
  v_h       int;
  v_new     boolean;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;

  select is_admin, coins into v_admin, v_coins from public.profiles where id = v_uid for update;
  if not found then raise exception 'Profil introuvable'; end if;
  v_admin := coalesce(v_admin, false);

  select o.weights into v_weights from public.roulette_odds(v_admin) o where o.bet = p_bet;
  if v_weights is null then raise exception 'ROULETTE_INVALID_BET'; end if;
  if v_coins < p_bet then raise exception 'ROULETTE_INSUFFICIENT_COINS'; end if;

  update public.profiles set coins = coins - p_bet where id = v_uid returning coins into v_coins;

  v_roll := (('x' || lpad(encode(extensions.gen_random_bytes(4), 'hex'), 16, '0'))::bit(64)::bigint % 10000)::int;
  for i in 1..7 loop
    v_acc := v_acc + v_weights[i];
    if v_roll < v_acc then v_tier := i; exit; end if;
  end loop;

  -- v_tier 1 = perdu. Si un autre joueur vient de prendre la Secrète, on descend d'une rareté.
  while v_tier > 1 loop
    select count(*) into v_n from public.cards c
      where c.rarity = c_rarities[v_tier - 1] and public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin);
    if v_n > 0 then
      v_roll := (('x' || lpad(encode(extensions.gen_random_bytes(4), 'hex'), 16, '0'))::bit(64)::bigint % v_n)::int;
      select * into v_card from public.cards
        where id = (select c.id from public.cards c
          where c.rarity = c_rarities[v_tier - 1] and public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin)
          order by c.card_number offset v_roll limit 1)
        for update;
      -- Second contrôle après le verrou : l'état a pu changer pendant l'attente.
      exit when v_card.id is not null
        and public.card_drawable(v_card.id, v_card.rarity, v_card.first_discovered_by, v_admin);
    end if;
    v_tier := v_tier - 1;
  end loop;

  if v_tier = 1 then
    return jsonb_build_object('outcome', 'perdu', 'coins', v_coins);
  end if;

  -- Gain : mêmes règles que open_pack() (Holo 1/20, First Drop et exploits hors admins).
  v_holo := (('x' || lpad(encode(extensions.gen_random_bytes(2), 'hex'), 16, '0'))::bit(64)::bigint % 20) = 0;
  select quantity, holo_quantity into v_q, v_h from public.user_cards where user_id = v_uid and card_id = v_card.id;
  v_new := case when v_holo then coalesce(v_h, 0) = 0 else coalesce(v_q, 0) - coalesce(v_h, 0) = 0 end;
  insert into public.user_cards (user_id, card_id, holo_quantity) values (v_uid, v_card.id, case when v_holo then 1 else 0 end)
    on conflict (user_id, card_id) do update set quantity = public.user_cards.quantity + 1,
      holo_quantity = public.user_cards.holo_quantity + case when v_holo then 1 else 0 end;
  if not v_admin then
    if v_holo or array_position(c_rarities, v_card.rarity) >= 4 then
      insert into public.pulls_log (user_id, card_id, is_holo) values (v_uid, v_card.id, v_holo);
    end if;
    update public.cards set first_discovered_by = v_uid where id = v_card.id and first_discovered_by is null;
  end if;

  return jsonb_build_object('outcome', v_card.rarity, 'card', to_jsonb(v_card), 'is_new', v_new, 'is_holo', v_holo, 'coins', v_coins);
end $$;
revoke execute on function public.spin_roulette(int) from public, anon;
grant  execute on function public.spin_roulette(int) to authenticated;
