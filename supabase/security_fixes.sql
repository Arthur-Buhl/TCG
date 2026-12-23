-- Sécurité (étape 29). À exécuter dans le SQL Editor de Supabase, après audit_fixes.sql. Relançable.

-- === 1. Code d'invitation maître ===
-- « CHANGE-MOI » est écrit dans schema.sql, visible par tous sur GitHub : s'il est encore actif,
-- n'importe qui peut s'inscrire. Il est alors remplacé par un code aléatoire (les invitations de /admin marchent toujours).
update public.app_secrets
  set value = upper(encode(extensions.gen_random_bytes(12), 'hex'))
  where key = 'invite_code' and upper(trim(value)) = 'CHANGE-MOI';

-- === 2. Envoi d'images de proposition : 30 fichiers max par joueur ===
create or replace function public.my_proposal_files() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from storage.objects
  where bucket_id = 'card-proposals' and name like (select auth.uid())::text || '/%'
$$;
revoke execute on function public.my_proposal_files() from public, anon;
grant  execute on function public.my_proposal_files() to authenticated;

drop policy if exists "card-proposals bucket: insert own" on storage.objects;
create policy "card-proposals bucket: insert own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'card-proposals'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.my_proposal_files()) < 30
  );

-- === 3. Contrôle : les trois lignes doivent dire « OK » ===
select 'Code maître' as controle,
  case when exists (select 1 from public.app_secrets where key = 'invite_code' and upper(trim(value)) = 'CHANGE-MOI')
    then 'À CHANGER' else 'OK' end as resultat
union all
select 'perf_optimizations.sql',
  case when exists (select 1 from pg_trigger where tgname = 'on_pulls_log_trim')
    then 'OK' else 'ABSENT : exécuter perf_optimizations.sql, puis audit_fixes.sql' end
union all
select 'Tables sans protection RLS',
  coalesce((select string_agg(c.relname, ', ') from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not c.relrowsecurity), 'OK');
