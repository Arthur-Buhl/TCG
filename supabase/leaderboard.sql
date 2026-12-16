-- Classement des joueurs par pool (utilisateurs entre eux, admins entre admins),
-- trié par pourcentage de collection décroissant, avec détail du nombre de cartes par rareté.
-- À exécuter dans le SQL Editor de Supabase.

alter table public.profiles add column if not exists packs_opened int not null default 0;

update public.profiles p
set packs_opened = round(coalesce((
  select sum(uc.quantity) from public.user_cards uc where uc.user_id = p.id
), 0)::numeric / 5.0)::int
where p.packs_opened = 0
  and exists (select 1 from public.user_cards uc where uc.user_id = p.id);

create or replace function public.get_leaderboard() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_admin boolean;
  v_total int;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  select is_admin into v_admin from public.profiles where id = v_uid;
  if not found then raise exception 'Profil introuvable'; end if;

  select count(*) into v_total from public.cards;

  return jsonb_build_object(
    'total', v_total,
    'totals_by_rarity', coalesce((
      select jsonb_object_agg(r, cnt)
      from (
        select rarity as r, count(*)::int as cnt
        from public.cards
        group by rarity
      ) t
    ), '{}'::jsonb),
    'players', coalesce((
      select jsonb_agg(row_json order by unique_count desc, holo_count desc, lower(username) asc)
      from (
        select
          p.username,
          count(uc.card_id) filter (where uc.quantity > 0)::int as unique_count,
          count(uc.card_id) filter (where uc.holo_quantity > 0)::int as holo_count,
          jsonb_build_object(
            'id', p.id,
            'username', p.username,
            'count', count(uc.card_id) filter (where uc.quantity > 0)::int,
            'holo', count(uc.card_id) filter (where uc.holo_quantity > 0)::int,
            'packs', p.packs_opened,
            'pct', case when v_total > 0
              then round((count(uc.card_id) filter (where uc.quantity > 0)::numeric / v_total) * 100, 1)
              else 0 end,
            'by_rarity', jsonb_build_object(
              'commun',      count(uc.card_id) filter (where uc.quantity > 0 and c.rarity = 'commun')::int,
              'rare',        count(uc.card_id) filter (where uc.quantity > 0 and c.rarity = 'rare')::int,
              'epique',      count(uc.card_id) filter (where uc.quantity > 0 and c.rarity = 'epique')::int,
              'legendaire',  count(uc.card_id) filter (where uc.quantity > 0 and c.rarity = 'legendaire')::int,
              'prismatique', count(uc.card_id) filter (where uc.quantity > 0 and c.rarity = 'prismatique')::int,
              'unique',      count(uc.card_id) filter (where uc.quantity > 0 and c.rarity = 'unique')::int
            )
          ) as row_json
        from public.profiles p
        left join public.user_cards uc on uc.user_id = p.id and uc.quantity > 0
        left join public.cards c on c.id = uc.card_id
        where p.is_admin = v_admin
        group by p.id, p.username, p.packs_opened
      ) s
    ), '[]'::jsonb)
  );
end $$;
revoke execute on function public.get_leaderboard() from public, anon;
grant  execute on function public.get_leaderboard() to authenticated;
