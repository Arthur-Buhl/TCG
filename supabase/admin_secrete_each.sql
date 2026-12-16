-- Chaque admin peut tirer 1 exemplaire de CHAQUE carte Secrète (`unique`),
-- indépendamment des autres admins.
-- Ne change rien pour les joueurs normaux (une Secrète reste strictement 1/1 au total).
-- À exécuter dans le SQL Editor de Supabase.

create or replace function public.card_drawable(p_card uuid, p_rarity text, p_discoverer uuid, p_admin boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_rarity <> 'unique' or case
    when p_admin then not exists (
      select 1 from public.user_cards uc
      where uc.card_id = p_card and uc.user_id = auth.uid() and uc.quantity > 0)
    else p_discoverer is null
  end
$$;
revoke execute on function public.card_drawable(uuid, text, uuid, boolean) from public, anon, authenticated;
