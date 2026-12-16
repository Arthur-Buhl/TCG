-- Règle de tirage des cartes Secrètes (`unique`), configurable depuis /admin (onglet Drop) :
--   * global_unique  : 1 exemplaire au total pour tous les joueurs
--   * one_per_player : 1 exemplaire max de chaque Secrète par joueur
--   * unlimited      : tirage illimité comme les autres raretés
-- À exécuter dans le SQL Editor de Supabase (après admin_secrete_each.sql).

create table if not exists public.app_settings (
  key   text primary key,
  value text not null
);

insert into public.app_settings (key, value)
values ('secret_mode', 'global_unique')
on conflict (key) do nothing;

alter table public.app_settings enable row level security;
drop policy if exists "app_settings: lecture" on public.app_settings;
create policy "app_settings: lecture" on public.app_settings for select to authenticated using (true);
grant select on public.app_settings to authenticated;

create or replace function public.set_secret_mode(p_mode text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Réservé à l''admin'; end if;
  if p_mode not in ('global_unique', 'one_per_player', 'unlimited') then
    raise exception 'SECRET_MODE_INVALID';
  end if;
  insert into public.app_settings (key, value)
  values ('secret_mode', p_mode)
  on conflict (key) do update set value = excluded.value;
end $$;
revoke execute on function public.set_secret_mode(text) from public, anon;
grant  execute on function public.set_secret_mode(text) to authenticated;

create or replace function public.card_drawable(p_card uuid, p_rarity text, p_discoverer uuid, p_admin boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_rarity <> 'unique'
    or coalesce((select value from public.app_settings where key = 'secret_mode'), 'global_unique') = 'unlimited'
    or case
      when p_admin or coalesce((select value from public.app_settings where key = 'secret_mode'), 'global_unique') = 'one_per_player' then
        not exists (
          select 1 from public.user_cards uc
          where uc.card_id = p_card and uc.user_id = auth.uid() and uc.quantity > 0
        )
      else p_discoverer is null
    end
$$;
revoke execute on function public.card_drawable(uuid, text, uuid, boolean) from public, anon, authenticated;
