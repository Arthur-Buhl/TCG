-- 6 raretés (cadres de Matis) + holo, et plus de limite à 3 cartes.
-- À exécuter seul si schema.sql a déjà été appliqué (déjà inclus dans schema.sql sinon).
alter table public.cards drop constraint if exists cards_card_number_check;
alter table public.cards drop constraint if exists cards_rarity_check;
update public.cards set rarity = 'legendaire' where rarity = 'legendary';
alter table public.cards alter column rarity set default 'commun';
alter table public.cards add constraint cards_rarity_check
  check (rarity in ('commun','rare','epique','legendaire','prismatique','unique'));
alter table public.cards add column if not exists is_holo boolean not null default false;
