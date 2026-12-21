import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCachedJwks } from "@/lib/supabase/jwks";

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

/** Identifiant utilisateur vérifié localement via JWT/JWKS (mis en cache par requête HTTP). */
export const getSessionUserId = cache(async () => {
  const supabase = await createClient();
  const jwks = await getCachedJwks();
  const { data } = await supabase.auth.getClaims(undefined, jwks?.keys.length ? { jwks } : undefined);
  const userId = typeof data?.claims?.sub === "string" ? data.claims.sub : null;
  return { supabase, userId };
});

/** Utilisateur + profil mis en cache par requête HTTP pour éviter les appels dupliqués (Nav + page). */
export const getSessionProfile = cache(async () => {
  const { supabase, userId } = await getSessionUserId();
  if (!userId) return { supabase, userId: null, profile: null };
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, username, last_free_crate_at, is_admin, bonus_packs, coins")
    .eq("id", userId)
    .single();
  if (!error) {
    return {
      supabase,
      userId,
      profile: profile
        ? { ...profile, bonus_packs: profile.bonus_packs ?? 0, coins: profile.coins ?? 0, coinsEnabled: true }
        : null,
    };
  }
  // Dégradation gracieuse si coins_market.sql n'a pas encore ajouté coins.
  if (error.code === "42703" || error.message.includes("coins")) {
    const { data: mid, error: midErr } = await supabase
      .from("profiles")
      .select("id, username, last_free_crate_at, is_admin, bonus_packs")
      .eq("id", userId)
      .single();
    if (!midErr) {
      return {
        supabase,
        userId,
        profile: mid ? { ...mid, bonus_packs: mid.bonus_packs ?? 0, coins: 0, coinsEnabled: false } : null,
      };
    }
    if (midErr.code === "42703" || midErr.message.includes("bonus_packs")) {
      const { data: fallback } = await supabase
        .from("profiles")
        .select("id, username, last_free_crate_at, is_admin")
        .eq("id", userId)
        .single();
      return {
        supabase,
        userId,
        profile: fallback ? { ...fallback, bonus_packs: 0, coins: 0, coinsEnabled: false } : null,
      };
    }
  }
  // Dégradation gracieuse si account_boosters_messages.sql n'a pas encore ajouté bonus_packs.
  if (error.code === "42703" || error.message.includes("bonus_packs")) {
    const { data: fallback } = await supabase
      .from("profiles")
      .select("id, username, last_free_crate_at, is_admin")
      .eq("id", userId)
      .single();
    return {
      supabase,
      userId,
      profile: fallback ? { ...fallback, bonus_packs: 0, coins: 0, coinsEnabled: false } : null,
    };
  }
  return { supabase, userId, profile: null };
});

/** Client + profil du joueur connecté, sinon redirection vers /login. */
export async function requireProfile() {
  const { supabase, profile } = await getSessionProfile();
  if (!profile) redirect("/login");
  return { supabase, profile };
}
