-- Invitations à usage unique, générées depuis /admin.
-- À exécuter seul si schema.sql a déjà été appliqué (déjà inclus dans schema.sql sinon).
create table if not exists public.invitations (
  code text primary key,
  created_by uuid references public.profiles(id) on delete set null,
  used_by uuid references public.profiles(id) on delete set null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.invitations enable row level security;
-- Lecture réservée à l'admin ; écriture uniquement via create_invite() et le trigger d'inscription.
drop policy if exists "invitations: admin lecture" on public.invitations;
create policy "invitations: admin lecture" on public.invitations for select to authenticated
  using (public.is_admin());

create or replace function public.create_invite() returns text
language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
  if not public.is_admin() then raise exception 'Réservé à l''admin'; end if;
  -- 8 caractères sans ambiguïté (pas de 0/O/1/I)
  v_code := upper(translate(substr(encode(extensions.gen_random_bytes(8), 'base64'), 1, 12), '+/=0O1Il', 'XYZABCDE'));
  v_code := substr(v_code, 1, 8);
  insert into public.invitations (code, created_by) values (v_code, auth.uid());
  return v_code;
end $$;
revoke execute on function public.create_invite() from public, anon;
grant  execute on function public.create_invite() to authenticated;

-- Inscription : accepte une invitation non utilisée (consommée ici) ou le code maître app_secrets
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(trim(coalesce(new.raw_user_meta_data->>'invite_code', '')));
  v_master text := (select value from public.app_secrets where key = 'invite_code');
begin
  insert into public.profiles (id, username)
  values (new.id, trim(new.raw_user_meta_data->>'username'));

  if v_code = upper(v_master) then
    return new;
  end if;
  update public.invitations set used_by = new.id, used_at = now()
    where code = v_code and used_by is null;
  if not found then raise exception 'Code d''invitation invalide'; end if;
  return new;
end $$;
