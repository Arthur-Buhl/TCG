-- Bibliothèque d'images réservée à l'admin (bucket PRIVÉ, rien de public).
-- Les images servent uniquement à fabriquer des cartes ; seul le résultat recadré est publié dans le bucket "cards".
create table if not exists public.admin_images (
  id uuid primary key default gen_random_uuid(),
  path text not null unique,
  created_at timestamptz not null default now()
);
alter table public.admin_images enable row level security;

drop policy if exists "admin_images: admin select" on public.admin_images;
drop policy if exists "admin_images: admin insert" on public.admin_images;
drop policy if exists "admin_images: admin delete" on public.admin_images;
create policy "admin_images: admin select" on public.admin_images for select to authenticated using (public.is_admin());
create policy "admin_images: admin insert" on public.admin_images for insert to authenticated with check (public.is_admin());
create policy "admin_images: admin delete" on public.admin_images for delete to authenticated using (public.is_admin());

grant select, insert, delete on public.admin_images to authenticated;

insert into storage.buckets (id, name, public) values ('admin-images', 'admin-images', false)
  on conflict (id) do update set public = false;

drop policy if exists "admin-images bucket: admin select" on storage.objects;
drop policy if exists "admin-images bucket: admin insert" on storage.objects;
drop policy if exists "admin-images bucket: admin delete" on storage.objects;
create policy "admin-images bucket: admin select" on storage.objects for select to authenticated
  using (bucket_id = 'admin-images' and public.is_admin());
create policy "admin-images bucket: admin insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'admin-images' and public.is_admin());
create policy "admin-images bucket: admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'admin-images' and public.is_admin());
