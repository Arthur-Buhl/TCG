-- Permet aux admins de supprimer les anciennes photos du bucket public `cards`
-- lors de la modification ou suppression d'une carte (évite les fichiers orphelins).
-- À exécuter dans le SQL Editor de Supabase.

drop policy if exists "cards bucket: admin delete" on storage.objects;
create policy "cards bucket: admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'cards' and public.is_admin());
