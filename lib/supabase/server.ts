import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";

export const createClient = cache(async () => {
  // Next 16 (cacheComponents) : le client Supabase lit l'heure (Date.now) ; on attend une vraie requête avant.
  await connection();
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Appelé depuis un Server Component : le proxy rafraîchit déjà la session.
          }
        },
      },
    },
  );
});

/** Utilisateur + profil mis en cache par requête HTTP pour éviter les appels dupliqués (Nav + page). */
export const getSessionProfile = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, profile: null };
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, last_free_crate_at, is_admin")
    .eq("id", user.id)
    .single();
  return { supabase, user, profile: profile ?? null };
});

/** Client + profil du joueur connecté, sinon redirection vers /login. */
export async function requireProfile() {
  const { supabase, profile } = await getSessionProfile();
  if (!profile) redirect("/login");
  return { supabase, profile };
}
