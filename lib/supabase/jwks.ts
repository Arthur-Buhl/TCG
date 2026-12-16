import type { SupabaseClient } from "@supabase/supabase-js";

type ClaimsOptions = NonNullable<Parameters<SupabaseClient["auth"]["getClaims"]>[1]>;
export type Jwks = NonNullable<ClaimsOptions["jwks"]>;

const JWKS_TTL_MS = 10 * 60_000;

let cached: Jwks | undefined;
let cachedAt = 0;
let inflight: Promise<Jwks | undefined> | null = null;

/**
 * Cache mémoire serveur des clés JWKS Supabase (TTL 10 min) avec déduplication des appels en vol.
 * Important (Next.js 16 cacheComponents) : appeler uniquement depuis proxy.ts ou après `await connection()`.
 */
export async function getCachedJwks(): Promise<Jwks | undefined> {
  const now = Date.now();
  if (cached && now - cachedAt < JWKS_TTL_MS) return cached;
  if (inflight) return inflight;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const apikey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !apikey) return undefined;

  inflight = (async () => {
    try {
      const res = await fetch(`${url}/auth/v1/.well-known/jwks.json`, {
        headers: { apikey },
        cache: "no-store",
      });
      if (!res.ok) return undefined;
      const data = (await res.json()) as { keys?: unknown };
      if (!Array.isArray(data?.keys)) return undefined;
      const jwks: Jwks = { keys: data.keys as Jwks["keys"] };
      cached = jwks;
      cachedAt = Date.now();
      return jwks;
    } catch {
      return undefined;
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}
