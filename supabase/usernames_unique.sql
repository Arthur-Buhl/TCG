-- Pseudos uniques sans tenir compte des majuscules ni des espaces autour : « Arthur » bloque « arthur ».
-- Si la création de l'index échoue, deux comptes existants ont déjà le même pseudo à la casse près :
--   select lower(trim(username)), array_agg(username) from public.profiles group by 1 having count(*) > 1;
-- renomme l'un des deux puis relance ce fichier.
create unique index if not exists profiles_username_lower_uniq on public.profiles (lower(trim(username)));

-- Vérification avant l'inscription (appelée par la page de connexion, même sans être connecté).
create or replace function public.username_available(p_username text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles where lower(trim(username)) = lower(trim(p_username)))
$$;
revoke execute on function public.username_available(text) from public;
grant  execute on function public.username_available(text) to anon, authenticated;
