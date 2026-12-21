-- Économie de coins : vente de doublons (par rareté ou tout) et achat de boosters (100 coins).
-- À exécuter dans le SQL Editor de Supabase (après card_proposals.sql).

-- === 1. Colonne public.profiles.coins ===
alter table public.profiles
  add column if not exists coins int not null default 0 check (coins >= 0);

-- === 2. Vente de doublons (copies normales uniquement, minimum 1 exemplaire conservé, Secrètes exclues) ===
create or replace function public.sell_duplicates(p_rarity text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid       uuid := auth.uid();
  v_row       record;
  v_spare     int;
  v_price     int;
  v_sold      int := 0;
  v_earned    int := 0;
  v_new_coins int;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;

  if p_rarity is not null and p_rarity not in ('commun','rare','epique','legendaire','prismatique') then
    raise exception 'SELL_INVALID_RARITY';
  end if;

  -- Verrouille le profil pour éviter les courses concurrentes sur le solde.
  perform 1 from public.profiles where id = v_uid for update;
  if not found then raise exception 'Profil introuvable'; end if;

  for v_row in
    select uc.id, uc.quantity, uc.holo_quantity, c.rarity
      from public.user_cards uc
      join public.cards c on c.id = uc.card_id
      where uc.user_id = v_uid
        and c.rarity in ('commun','rare','epique','legendaire','prismatique')
        and (p_rarity is null or c.rarity = p_rarity)
      order by uc.card_id
      for update of uc
  loop
    v_spare := greatest(0, least(v_row.quantity - 1, v_row.quantity - v_row.holo_quantity));
    if v_spare > 0 then
      v_price := case v_row.rarity
        when 'commun'      then 1
        when 'rare'        then 2
        when 'epique'      then 4
        when 'legendaire'  then 6
        when 'prismatique' then 10
        else 0
      end;
      update public.user_cards
        set quantity = quantity - v_spare
        where id = v_row.id;
      v_sold := v_sold + v_spare;
      v_earned := v_earned + (v_spare * v_price);
    end if;
  end loop;

  if v_sold = 0 then
    raise exception 'SELL_NOTHING';
  end if;

  update public.profiles
    set coins = coins + v_earned
    where id = v_uid
    returning coins into v_new_coins;

  -- Annule proprement les échanges/annonces dont le doublon vient d'être vendu.
  perform public.trade_cleanup();

  return jsonb_build_object(
    'sold', v_sold,
    'earned', v_earned,
    'coins', v_new_coins
  );
end $$;
revoke execute on function public.sell_duplicates(text) from public, anon;
grant  execute on function public.sell_duplicates(text) to authenticated;

-- === 3. Achat de boosters pour 100 coins pièce (ajoutés dans bonus_packs hors plafond 10/10) ===
create or replace function public.buy_boosters(p_amount int default 1) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid       uuid := auth.uid();
  v_admin     boolean;
  v_coins     int;
  v_bonus     int;
  v_cost      int;
  v_new_coins int;
  v_new_bonus int;
  c_price     constant int := 100;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if p_amount is null or p_amount < 1 or p_amount > 50 then
    raise exception 'BUY_INVALID_AMOUNT';
  end if;

  select is_admin, coins, bonus_packs
    into v_admin, v_coins, v_bonus
    from public.profiles
    where id = v_uid
    for update;
  if not found then raise exception 'Profil introuvable'; end if;

  if v_admin then
    raise exception 'BUY_ADMIN_UNLIMITED';
  end if;

  v_cost := p_amount * c_price;
  if v_coins < v_cost then
    raise exception 'BUY_INSUFFICIENT_COINS';
  end if;

  update public.profiles
    set coins = coins - v_cost,
        bonus_packs = bonus_packs + p_amount
    where id = v_uid
    returning coins, bonus_packs into v_new_coins, v_new_bonus;

  return jsonb_build_object(
    'bought', p_amount,
    'spent', v_cost,
    'coins', v_new_coins,
    'bonus_packs', v_new_bonus
  );
end $$;
revoke execute on function public.buy_boosters(int) from public, anon;
grant  execute on function public.buy_boosters(int) to authenticated;
