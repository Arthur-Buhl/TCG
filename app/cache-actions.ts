"use server";

import { updateTag } from "next/cache";

/** Invalide le cache routeur client (bfcache / prefetches) après une mutation directe vers Supabase. */
export async function invalidateClientRoutes(tag = "app-sync") {
  updateTag(tag);
}
