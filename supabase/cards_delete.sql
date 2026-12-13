-- Suppression de cartes par l'admin (les user_cards / pulls_log liés sont supprimés en cascade).
-- À exécuter seul si schema.sql a déjà été appliqué (déjà inclus dans schema.sql sinon).
grant delete on public.cards to authenticated;
drop policy if exists "cards: admin delete" on public.cards;
create policy "cards: admin delete" on public.cards for delete to authenticated using (public.is_admin());
