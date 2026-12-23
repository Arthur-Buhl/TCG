"use server";

import { updateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { RouletteOutcome, Slot } from "@/lib/types";

/** Résultat d'une action d'échange ; `error` = code renvoyé par la base (traduit dans lib/i18n.ts). */
export type TradeResult = { ok?: true; error?: string; who?: "me" | "them"; until?: string; raw?: string };

async function call(fn: string, args: Record<string, unknown>): Promise<TradeResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, args);
  if (!error) {
    updateTag("trades");
    return { ok: true };
  }
  const code = error.message.match(/TRADE_[A-Z_]+/)?.[0];
  if (code === "TRADE_COOLDOWN") return { error: code, who: error.details === "them" ? "them" : "me", until: error.hint ?? undefined };
  if (code) return { error: code };
  if (error.code === "PGRST202" || error.code === "42883") return { error: "sql" };
  return { error: "unknown", raw: error.message };
}

export async function proposeTrade(to: string, give: string, want: string) {
  return call("create_trade_offer", { p_to: to, p_give: give, p_want: want });
}

export async function respondTrade(id: string, accept: boolean) {
  return call("respond_trade_offer", { p_id: id, p_accept: accept });
}

export async function cancelTrade(id: string) {
  return call("cancel_trade_offer", { p_id: id });
}

export async function listCard(card: string) {
  return call("create_listing", { p_card: card });
}

export async function cancelListing(id: string) {
  return call("cancel_listing", { p_id: id });
}

export async function offerOnListing(listing: string, give: string) {
  return call("offer_on_listing", { p_listing: listing, p_give: give });
}

export async function createPrivateTrade(to: string, give: string) {
  return call("create_private_trade", { p_to: to, p_give: give });
}

export async function counterPrivateTrade(id: string, card: string) {
  return call("counter_private_trade", { p_id: id, p_card: card });
}

export async function respondPrivateTrade(id: string, accept: boolean) {
  return call("respond_private_trade", { p_id: id, p_accept: accept });
}

export async function cancelPrivateTrade(id: string) {
  return call("cancel_private_trade", { p_id: id });
}

export type BuyBoostersResult = {
  ok?: true;
  bought?: number;
  spent?: number;
  coins?: number;
  bonusPacks?: number;
  error?: "insufficient" | "admin" | "amount" | "sql" | "unknown";
  raw?: string;
};

export async function buyBoosters(amount: number): Promise<BuyBoostersResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("buy_boosters", { p_amount: amount });
  if (error) {
    if (error.message.includes("BUY_INSUFFICIENT_COINS")) return { error: "insufficient" };
    if (error.message.includes("BUY_ADMIN_UNLIMITED")) return { error: "admin" };
    if (error.message.includes("BUY_INVALID_AMOUNT")) return { error: "amount" };
    if (error.code === "PGRST202" || error.code === "42883") return { error: "sql" };
    return { error: "unknown", raw: error.message };
  }
  const payload = (data ?? {}) as { bought?: number; spent?: number; coins?: number; bonus_packs?: number };
  updateTag("trades");
  updateTag("profile");
  return {
    ok: true,
    bought: typeof payload.bought === "number" ? payload.bought : amount,
    spent: typeof payload.spent === "number" ? payload.spent : undefined,
    coins: typeof payload.coins === "number" ? payload.coins : undefined,
    bonusPacks: typeof payload.bonus_packs === "number" ? payload.bonus_packs : undefined,
  };
}

export type SpinResult =
  | { ok: true; outcome: RouletteOutcome; slot: Slot | null; coins: number }
  | { ok?: undefined; error: "insufficient" | "bet" | "sql" | "unknown"; raw?: string };

export async function spinRoulette(bet: number): Promise<SpinResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("spin_roulette", { p_bet: bet });
  if (error) {
    if (error.message.includes("ROULETTE_INSUFFICIENT_COINS")) return { error: "insufficient" };
    if (error.message.includes("ROULETTE_INVALID_BET")) return { error: "bet" };
    if (error.code === "PGRST202" || error.code === "42883") return { error: "sql" };
    return { error: "unknown", raw: error.message };
  }
  const { outcome, coins, ...slot } = data as { outcome: RouletteOutcome; coins: number } & Slot;
  updateTag("collection");
  updateTag("trades");
  updateTag("profile");
  return { ok: true, outcome, coins, slot: outcome === "perdu" ? null : slot };
}
