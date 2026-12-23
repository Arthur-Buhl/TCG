"use server";

import { updateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { SellableRarity } from "@/lib/types";

export type SellDuplicatesResult = {
  ok?: true;
  sold?: number;
  earned?: number;
  coins?: number;
  error?: "nothing" | "rarity" | "sql" | "unknown";
  raw?: string;
};

/** Vend tous les doublons d'une rareté (ou tous si `null`). */
export async function sellDuplicates(rarity: SellableRarity | null): Promise<SellDuplicatesResult> {
  return sell("sell_duplicates", { p_rarity: rarity });
}

/** Vend un seul doublon d'une carte. */
export async function sellCard(cardId: string): Promise<SellDuplicatesResult> {
  return sell("sell_card", { p_card: cardId });
}

async function sell(fn: string, args: Record<string, unknown>): Promise<SellDuplicatesResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(fn, args);

  if (error) {
    if (error.message.includes("SELL_NOTHING")) return { error: "nothing" };
    if (error.message.includes("SELL_INVALID_RARITY")) return { error: "rarity" };
    if (error.code === "PGRST202" || error.code === "42883") return { error: "sql" };
    return { error: "unknown", raw: error.message };
  }

  const payload = (data ?? {}) as { sold?: number; earned?: number; coins?: number };
  updateTag("collection");
  updateTag("trades");
  updateTag("profile");
  return {
    ok: true,
    sold: typeof payload.sold === "number" ? payload.sold : 0,
    earned: typeof payload.earned === "number" ? payload.earned : 0,
    coins: typeof payload.coins === "number" ? payload.coins : undefined,
  };
}
