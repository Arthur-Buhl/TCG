-- Recharge de boosters toutes les 30 minutes, cumulables jusqu'à 10 pour les joueurs normaux
-- (5 boosters de départ pour tout nouveau compte ; les admins restent illimités).
-- Remplace open_pack() de drop_rates.sql en conservant rarity_weights.
-- À exécuter dans le SQL Editor de Supabase (après drop_rates.sql).

alter table public.profiles add column if not exists packs_opened int not null default 0;

create or replace function public.open_pack() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid      uuid := auth.uid();
  v_now      timestamptz := now();
  v_last     timestamptz;
  v_new_last timestamptz;
  v_admin    boolean;
  v_packs    int;
  v_rem      int;
  v_next_at  timestamptz;
  v_total    int;
  v_roll     int;
  v_acc      int;
  v_rar      record;
  v_pick     text;
  v_n        int;
  v_card     public.cards;
  v_new      boolean;
  v_slots    jsonb;
  v_all      jsonb := '[]'::jsonb;
  v_drawn    uuid[] := '{}';
  v_ex       uuid[];
  v_holo     boolean;
  v_q        int;
  v_h        int;
  c_step     constant interval := interval '30 minutes';
  c_max      constant int := 10;
  c_starter  constant int := 5;
  -- Poids en ‱ (total 10000 = 100 %) :
  --   * non-admin : 50 % commun, 29 % rare, 15 % épique, 4.15 % légendaire, 1.8 % prismatique, 0.05 % secret
  --   * admin     : poids réglés dans rarity_weights (onglet Drop)
  w jsonb;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;

  select last_free_crate_at, is_admin into v_last, v_admin from public.profiles where id = v_uid for update;
  if not found then raise exception 'Profil introuvable'; end if;

  if not exists (select 1 from public.cards) then raise exception 'Aucune carte disponible'; end if;

  if v_admin then
    w := '{"commun":6000,"rare":2500,"epique":1000,"legendaire":400,"prismatique":90,"unique":10}'::jsonb
      || coalesce((select jsonb_object_agg(rarity, weight) from public.rarity_weights), '{}'::jsonb);
    update public.profiles set packs_opened = packs_opened + 1 where id = v_uid;
    v_rem := c_max;
    v_next_at := null;
  else
    w := '{"commun":5000,"rare":2900,"epique":1500,"legendaire":415,"prismatique":180,"unique":5}'::jsonb;
    if v_last is null then
      -- Nouveau compte : 5 boosters de départ ; après ouverture du 1er, il en reste 4 et le suivant recharge dans 30 min
      v_packs := c_starter;
      v_new_last := v_now - (c_step * (c_starter - 1));
    else
      v_packs := least(c_max, greatest(0, floor(extract(epoch from (v_now - v_last)) / 1800)::int));
      if v_packs < 1 then
        raise exception 'COOLDOWN' using detail = (v_last + c_step)::text;
      end if;
      if v_packs >= c_max then
        -- Au plafond (10/10) : on passe à 9 et le chrono du 10e repart maintenant
        v_new_last := v_now - (c_step * (c_max - 1));
      else
        -- On consomme 1 pack tout en conservant l'avancement vers le suivant
        v_new_last := v_last + c_step;
      end if;
    end if;

    update public.profiles set last_free_crate_at = v_new_last, packs_opened = packs_opened + 1 where id = v_uid;
    v_rem := v_packs - 1;
    v_next_at := case when v_rem < c_max then v_new_last + (c_step * (v_rem + 1)) else null end;
  end if;

  for i in 1..5 loop
    v_ex := v_drawn;
    select coalesce(sum((w->>rarity)::int), 0) into v_total from (
      select distinct c.rarity from public.cards c
      where public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin) and c.id <> all(v_ex)
    ) r;
    if v_total = 0 and cardinality(v_ex) > 0 then
      v_ex := '{}';
      select coalesce(sum((w->>rarity)::int), 0) into v_total from (
        select distinct c.rarity from public.cards c
        where public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin)
      ) r;
    end if;
    if v_total = 0 then
      select * into v_card from public.cards order by random() limit 1;
    else
      v_roll := (('x' || lpad(encode(extensions.gen_random_bytes(4), 'hex'), 16, '0'))::bit(64)::bigint % v_total)::int;
      v_acc := 0; v_pick := null;
      for v_rar in
        select rarity from (
          select distinct c.rarity from public.cards c
          where public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin) and c.id <> all(v_ex)
        ) r order by array_position(array['commun','rare','epique','legendaire','prismatique','unique'], rarity)
      loop
        v_acc := v_acc + (w->>v_rar.rarity)::int;
        if v_roll < v_acc then v_pick := v_rar.rarity; exit; end if;
      end loop;

      select count(*) into v_n from public.cards c
        where c.rarity = v_pick and public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin) and c.id <> all(v_ex);
      v_roll := (('x' || lpad(encode(extensions.gen_random_bytes(4), 'hex'), 16, '0'))::bit(64)::bigint % v_n)::int;
      select * into v_card from public.cards
        where id = (select c.id from public.cards c
          where c.rarity = v_pick and public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin) and c.id <> all(v_ex)
          order by c.card_number offset v_roll limit 1)
        for update;
      if not public.card_drawable(v_card.id, v_card.rarity, v_card.first_discovered_by, v_admin) then
        select * into v_card from public.cards where rarity <> 'unique' and id <> all(v_drawn) order by random() limit 1;
        if v_card.id is null then select * into v_card from public.cards order by random() limit 1; end if;
      end if;
    end if;

    v_drawn := v_drawn || v_card.id;
    v_holo := (('x' || lpad(encode(extensions.gen_random_bytes(2), 'hex'), 16, '0'))::bit(64)::bigint % 100) < case v_card.rarity
      when 'commun' then 4
      when 'rare' then 6
      when 'epique' then 10
      when 'legendaire' then 20
      when 'prismatique' then 30
      else 100
    end;
    select quantity, holo_quantity into v_q, v_h from public.user_cards where user_id = v_uid and card_id = v_card.id;
    v_new := case when v_holo then coalesce(v_h, 0) = 0 else coalesce(v_q, 0) - coalesce(v_h, 0) = 0 end;
    insert into public.user_cards (user_id, card_id, holo_quantity) values (v_uid, v_card.id, case when v_holo then 1 else 0 end)
      on conflict (user_id, card_id) do update set quantity = public.user_cards.quantity + 1,
        holo_quantity = public.user_cards.holo_quantity + case when v_holo then 1 else 0 end;
    if not v_admin then
      if v_holo or array_position(array['commun','rare','epique','legendaire','prismatique','unique'], v_card.rarity) >= 4 then
        insert into public.pulls_log (user_id, card_id, is_holo) values (v_uid, v_card.id, v_holo);
      end if;
      update public.cards set first_discovered_by = v_uid where id = v_card.id and first_discovered_by is null;
    end if;

    v_all := v_all || jsonb_build_array(jsonb_build_object('pos', i, 'card', to_jsonb(v_card), 'is_new', v_new, 'is_holo', v_holo,
      'rank', array_position(array['commun','rare','epique','legendaire','prismatique','unique'], v_card.rarity)));
  end loop;

  select jsonb_agg(jsonb_build_object('card', e->'card', 'is_new', e->'is_new', 'is_holo', e->'is_holo')
    order by (e->>'rank')::int, (e->>'is_holo')::boolean, (e->>'pos')::int)
    into v_slots from jsonb_array_elements(v_all) e;
  return jsonb_build_object('slots', v_slots, 'next_at', v_next_at, 'packs', v_rem, 'last_at', v_new_last);
end $$;
revoke execute on function public.open_pack() from public, anon;
grant  execute on function public.open_pack() to authenticated;
