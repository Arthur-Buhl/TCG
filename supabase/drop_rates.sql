-- Pourcentages de drop réglables depuis /admin (onglet Drop).
-- Poids en ‱ (dix-millièmes) par rareté (total 10000 = 100 %). Remplace la fonction open_pack() d'admin_pool.sql (même format).
-- À exécuter après admin_pool.sql ; ne plus ré-exécuter admin_pool.sql ensuite (ça remettrait les poids fixes).

create table if not exists public.rarity_weights (
  rarity text primary key check (rarity in ('commun','rare','epique','legendaire','prismatique','unique')),
  weight int not null check (weight >= 0 and weight <= 10000)
);
alter table public.rarity_weights drop constraint if exists rarity_weights_weight_check;
alter table public.rarity_weights add constraint rarity_weights_weight_check check (weight >= 0 and weight <= 10000);
-- Migration éventuelle d'anciens poids sur 1000 vers 10000
update public.rarity_weights set weight = weight * 10
  where (select coalesce(sum(weight), 0) from public.rarity_weights) = 1000;
insert into public.rarity_weights (rarity, weight) values
  ('commun', 6000), ('rare', 2500), ('epique', 1000), ('legendaire', 400), ('prismatique', 90), ('unique', 10)
on conflict (rarity) do nothing;

alter table public.rarity_weights enable row level security;
drop policy if exists "rarity_weights: lecture" on public.rarity_weights;
create policy "rarity_weights: lecture" on public.rarity_weights for select to authenticated using (true);
grant select on public.rarity_weights to authenticated;

-- Enregistre les 6 poids d'un coup (admin seulement) ; le total doit faire 10000 ‱ (100 %).
create or replace function public.set_rarity_weights(p_weights jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_r text;
  v_sum int := 0;
begin
  if not public.is_admin() then raise exception 'Réservé à l''admin'; end if;
  foreach v_r in array array['commun','rare','epique','legendaire','prismatique','unique'] loop
    if (p_weights->>v_r) is null or (p_weights->>v_r)::int < 0 then raise exception 'WEIGHTS_INVALID'; end if;
    v_sum := v_sum + (p_weights->>v_r)::int;
  end loop;
  if v_sum <> 10000 then raise exception 'WEIGHTS_TOTAL'; end if;
  insert into public.rarity_weights (rarity, weight)
    select r, (p_weights->>r)::int from unnest(array['commun','rare','epique','legendaire','prismatique','unique']) r
  on conflict (rarity) do update set weight = excluded.weight;
end $$;
revoke execute on function public.set_rarity_weights(jsonb) from public, anon;
grant  execute on function public.set_rarity_weights(jsonb) to authenticated;

create or replace function public.open_pack() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_now   timestamptz := now();
  v_last  timestamptz;
  v_admin boolean;
  v_total int;
  v_roll  int;
  v_acc   int;
  v_rar   record;
  v_pick  text;
  v_n     int;
  v_card  public.cards;
  v_new   boolean;
  v_slots jsonb;
  v_all   jsonb := '[]'::jsonb;
  v_drawn uuid[] := '{}';   -- cartes déjà tirées dans CE pack (pas de doublon dans un même pack)
  v_ex    uuid[];
  v_holo  boolean;
  v_q     int;
  v_h     int;
  -- Poids en ‱ réglés par l'admin (table rarity_weights) ; valeurs par défaut si une rareté manque
  w jsonb := '{"commun":6000,"rare":2500,"epique":1000,"legendaire":400,"prismatique":90,"unique":10}'::jsonb
    || coalesce((select jsonb_object_agg(rarity, weight) from public.rarity_weights), '{}'::jsonb);
begin
  if v_uid is null then raise exception 'Non connecté'; end if;

  select last_free_crate_at, is_admin into v_last, v_admin from public.profiles where id = v_uid for update;
  if not found then raise exception 'Profil introuvable'; end if;
  -- Les admins n'ont pas de cooldown (pour tester)
  if not v_admin and v_last is not null and v_now < v_last + interval '90 minutes' then
    raise exception 'COOLDOWN' using detail = (v_last + interval '90 minutes')::text;
  end if;
  if not exists (select 1 from public.cards) then raise exception 'Aucune carte disponible'; end if;
  if not v_admin then update public.profiles set last_free_crate_at = v_now where id = v_uid; end if;

  for i in 1..5 loop
    -- Raretés qui ont au moins une carte tirable dans le pool du joueur (admins à part)
    v_ex := v_drawn;
    select coalesce(sum((w->>rarity)::int), 0) into v_total from (
      select distinct c.rarity from public.cards c
      where public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin) and c.id <> all(v_ex)
    ) r;
    if v_total = 0 and cardinality(v_ex) > 0 then
      -- Moins de 5 cartes différentes disponibles : on autorise alors les répétitions
      v_ex := '{}';
      select coalesce(sum((w->>rarity)::int), 0) into v_total from (
        select distinct c.rarity from public.cards c
        where public.card_drawable(c.id, c.rarity, c.first_discovered_by, v_admin)
      ) r;
    end if;
    if v_total = 0 then
      -- Seuls des Uniques déjà trouvés existent : on donne une carte au hasard
      select * into v_card from public.cards order by random() limit 1;
    else
    -- 32 bits crypto-sûrs mod total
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
    -- Course sur un Unique : quelqu'un du même pool l'a pris entre-temps → on retombe sur une autre carte
    if not public.card_drawable(v_card.id, v_card.rarity, v_card.first_discovered_by, v_admin) then
      select * into v_card from public.cards where rarity <> 'unique' and id <> all(v_drawn) order by random() limit 1;
      if v_card.id is null then select * into v_card from public.cards order by random() limit 1; end if;
    end if;
    end if;

    v_drawn := v_drawn || v_card.id;
    -- Version holo : 1 chance sur 20 par carte tirée (modifier le 20 ci-dessous pour changer la rareté)
    v_holo := (('x' || lpad(encode(extensions.gen_random_bytes(2), 'hex'), 16, '0'))::bit(64)::bigint % 20) = 0;
    select quantity, holo_quantity into v_q, v_h from public.user_cards where user_id = v_uid and card_id = v_card.id;
    -- « Nouveau » = première fois que le joueur obtient CETTE version (normale ou holo)
    v_new := case when v_holo then coalesce(v_h, 0) = 0 else coalesce(v_q, 0) - coalesce(v_h, 0) = 0 end;
    insert into public.user_cards (user_id, card_id, holo_quantity) values (v_uid, v_card.id, case when v_holo then 1 else 0 end)
      on conflict (user_id, card_id) do update set quantity = public.user_cards.quantity + 1,
        holo_quantity = public.user_cards.holo_quantity + case when v_holo then 1 else 0 end;
    -- Les tirages des admins ne laissent aucune trace commune (fil « Derniers exploits », First Drop)
    if not v_admin then
      -- Le fil « Derniers exploits » ne garde que les Légendaires (ou mieux) et les holo
      if v_holo or array_position(array['commun','rare','epique','legendaire','prismatique','unique'], v_card.rarity) >= 4 then
        insert into public.pulls_log (user_id, card_id, is_holo) values (v_uid, v_card.id, v_holo);
      end if;
      update public.cards set first_discovered_by = v_uid where id = v_card.id and first_discovered_by is null;
    end if;

    v_all := v_all || jsonb_build_array(jsonb_build_object('pos', i, 'card', to_jsonb(v_card), 'is_new', v_new, 'is_holo', v_holo,
      'rank', array_position(array['commun','rare','epique','legendaire','prismatique','unique'], v_card.rarity)));
  end loop;

  -- De la moins rare à la plus rare : la meilleure carte est révélée en dernier
  select jsonb_agg(jsonb_build_object('card', e->'card', 'is_new', e->'is_new', 'is_holo', e->'is_holo')
    order by (e->>'rank')::int, (e->>'is_holo')::boolean, (e->>'pos')::int)
    into v_slots from jsonb_array_elements(v_all) e;
  return jsonb_build_object('slots', v_slots, 'next_at', v_now + interval '90 minutes');
end $$;
revoke execute on function public.open_pack() from public, anon;
grant  execute on function public.open_pack() to authenticated;
