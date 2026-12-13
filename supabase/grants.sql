-- Droits d'accès API (les projets Supabase récents n'accordent plus rien automatiquement).
-- Le RLS reste le vrai contrôle : ces GRANT ouvrent seulement la porte aux policies.
grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.cards, public.user_cards, public.pulls_log, public.invitations to authenticated;
grant insert, update on public.cards to authenticated;
