-- Case « déjà fait » sur les images de la bibliothèque, partagée entre tous les admins.
alter table public.admin_images add column if not exists done boolean not null default false;

drop policy if exists "admin_images: admin update" on public.admin_images;
create policy "admin_images: admin update" on public.admin_images for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant update on public.admin_images to authenticated;
