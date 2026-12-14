-- Admins dans un pool à part : leurs tirages de test ne changent RIEN pour les autres joueurs.
--  * Un Unique tiré par un admin reste tirable par les joueurs (et inversement, chaque pool a « son » exemplaire).
--  * Les admins ne deviennent jamais « First Drop » et n'apparaissent pas dans « Derniers exploits ».
--  * Les poids des raretés restent ceux d'open_pack_v2.sql (600 / 250 / 100 / 40 / 9 / 1 ‰).
-- À exécuter après open_pack_v2.sql. Cette version d'open_pack() remplace la précédente (même format de retour) :
-- ne plus ré-exécuter open_pack_v2.sql ensuite, ça remettrait l'ancien tirage. schema.sql contient déjà cette version.

-- Une carte est-elle tirable pour ce pool ? Seuls les Uniques sont limités (un exemplaire par pool).
--  * joueurs : l'Unique n'a pas encore été trouvé par un joueur (first_discovered_by n'est rempli que par des joueurs)
--  * admins  : aucun admin ne le possède déjà
create or replace function public.card_drawable(p_card uuid, p_rarity text, p_discoverer uuid, p_admin boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_rarity <> 'unique' or case
    when p_admin then not exists (
      select 1 from public.user_cards uc join public.profiles p on p.id = uc.user_id
      where uc.card_id = p_card and p.is_admin)
    else p_discoverer is null
  end
$$;
revoke execute on function public.card_drawable(uuid, text, uuid, boolean) from public, anon, authenticated;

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
  -- poids en ‰ : commun 600, rare 250, épique 100, légendaire 40, prismatique 9, unique 1
  w constant jsonb := '{"commun":600,"rare":250,"epique":100,"legendaire":40,"prismatique":9,"unique":1}';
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

-- Nettoyage des tests déjà faits par les admins (à exécuter une seule fois, sans risque de le refaire) :
-- 1) plus aucune trace des admins dans « Derniers exploits »
delete from public.pulls_log l using public.profiles p where p.id = l.user_id and p.is_admin;
-- 2) First Drop : retiré aux admins, rendu au premier joueur qui a cette carte (d'après le fil, sinon sa date d'obtention).
--    Un Unique tiré seulement par un admin redevient ainsi tirable par les joueurs.
update public.cards c set first_discovered_by = (
  select uc.user_id from public.user_cards uc join public.profiles p on p.id = uc.user_id
  where uc.card_id = c.id and not p.is_admin
  order by (select min(l.created_at) from public.pulls_log l where l.user_id = uc.user_id and l.card_id = c.id) nulls last,
    uc.obtained_at
  limit 1)
where c.first_discovered_by in (select id from public.profiles where is_admin);
