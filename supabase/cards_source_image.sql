-- Lien carte -> image source de la bibliothèque admin + synchronisation automatique de `admin_images.done`.
alter table public.cards
  add column if not exists source_image_id uuid references public.admin_images(id) on delete set null;

create index if not exists cards_source_image_id_idx
  on public.cards (source_image_id) where source_image_id is not null;

create or replace function public.sync_admin_image_done() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.source_image_id is not null then
      update public.admin_images set done = true where id = new.source_image_id;
    end if;
    return new;
  elsif tg_op = 'UPDATE' then
    if old.source_image_id is distinct from new.source_image_id then
      if new.source_image_id is not null then
        update public.admin_images set done = true where id = new.source_image_id;
      end if;
      if old.source_image_id is not null and not exists (
        select 1 from public.cards where source_image_id = old.source_image_id
      ) then
        update public.admin_images set done = false where id = old.source_image_id;
      end if;
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    if old.source_image_id is not null and not exists (
      select 1 from public.cards where source_image_id = old.source_image_id
    ) then
      update public.admin_images set done = false where id = old.source_image_id;
    end if;
    return old;
  end if;
  return null;
end $$;

drop trigger if exists on_cards_source_image_change on public.cards;
create trigger on_cards_source_image_change
  after insert or update of source_image_id or delete on public.cards
  for each row execute function public.sync_admin_image_done();
