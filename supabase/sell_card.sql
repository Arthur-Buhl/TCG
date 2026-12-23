-- Vente d'un doublon à l'unité depuis la fenêtre d'une carte.
-- À exécuter dans le SQL Editor de Supabase (après coins_market.sql).
-- Mêmes règles et mêmes prix que sell_duplicates() : copies normales uniquement, 1 exemplaire conservé, Secrètes exclues.
create or replace function public.sell_card(p_card uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid       uuid := auth.uid();
  v_row       record;
  v_price     int;
  v_new_coins int;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;

  -- Même ordre de verrouillage que sell_duplicates() : profil, puis carte.
  perform 1 from public.profiles where id = v_uid for update;
  if not found then raise exception 'Profil introuvable'; end if;

  select uc.id, uc.quantity, uc.holo_quantity, c.rarity
    into v_row
    from public.user_cards uc
    join public.cards c on c.id = uc.card_id
    where uc.user_id = v_uid and uc.card_id = p_card
    for update of uc;
  if not found or least(v_row.quantity - 1, v_row.quantity - v_row.holo_quantity) < 1 then
    raise exception 'SELL_NOTHING';
  end if;

  v_price := case v_row.rarity
    when 'commun'      then 1
    when 'rare'        then 2
    when 'epique'      then 4
    when 'legendaire'  then 6
    when 'prismatique' then 10
  end;
  if v_price is null then raise exception 'SELL_INVALID_RARITY'; end if;

  update public.user_cards set quantity = quantity - 1 where id = v_row.id;
  update public.profiles set coins = coins + v_price where id = v_uid returning coins into v_new_coins;

  -- Annule proprement les échanges/annonces dont le doublon vient d'être vendu.
  perform public.trade_cleanup();

  return jsonb_build_object('sold', 1, 'earned', v_price, 'coins', v_new_coins);
end $$;
revoke execute on function public.sell_card(uuid) from public, anon;
grant  execute on function public.sell_card(uuid) to authenticated;
