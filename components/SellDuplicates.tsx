"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { sellDuplicates } from "@/app/collection/actions";
import {
  DUPLICATE_SELL_PRICE,
  PUBLIC_RARITIES,
  sellableDuplicates,
  type SellableRarity,
} from "@/lib/types";
import type { CollectionEntry } from "./CollectionGrid";
import { useT } from "./I18nProvider";

const RARITY_BADGE: Record<SellableRarity, string> = {
  commun: "text-zinc-300",
  rare: "text-sky-300",
  epique: "text-fuchsia-300",
  legendaire: "text-amber-300",
  prismatique: "text-cyan-300",
};

export default function SellDuplicates({
  entries,
  coins,
  coinsEnabled,
}: {
  entries: CollectionEntry[];
  coins: number;
  coinsEnabled: boolean;
}) {
  const t = useT();
  const c = t.collection;
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [balance, setBalance] = useState(coins);
  const [prevCoins, setPrevCoins] = useState(coins);
  if (prevCoins !== coins) {
    setPrevCoins(coins);
    setBalance(coins);
  }

  const [pending, start] = useTransition();
  const [activeTarget, setActiveTarget] = useState<SellableRarity | "all" | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const breakdown = useMemo(() => {
    const counts = new Map<SellableRarity, number>();
    for (const r of PUBLIC_RARITIES) counts.set(r, 0);
    for (const e of entries) {
      if (e.card.rarity === "unique") continue;
      const spare = sellableDuplicates(e.quantity, e.holoQuantity, e.card.rarity);
      if (spare > 0) {
        counts.set(e.card.rarity, (counts.get(e.card.rarity) ?? 0) + spare);
      }
    }
    const rows = PUBLIC_RARITIES.map((rarity) => {
      const count = counts.get(rarity) ?? 0;
      const unitPrice = DUPLICATE_SELL_PRICE[rarity];
      return { rarity, count, unitPrice, gain: count * unitPrice };
    });
    const totalCount = rows.reduce((sum, r) => sum + r.count, 0);
    const totalGain = rows.reduce((sum, r) => sum + r.gain, 0);
    return { rows, totalCount, totalGain };
  }, [entries]);

  function handleSell(rarity: SellableRarity | null, count: number, gain: number) {
    if (!coinsEnabled || count <= 0 || pending) return;
    const confirmText =
      rarity === null
        ? c.sellConfirmAll(count, gain)
        : c.sellConfirmRarity(t.rarity[rarity], count, gain);
    if (!window.confirm(confirmText)) return;

    setMsg(null);
    setActiveTarget(rarity ?? "all");
    start(async () => {
      const res = await sellDuplicates(rarity);
      setActiveTarget(null);
      if (res.ok) {
        if (typeof res.coins === "number") setBalance(res.coins);
        setMsg({ ok: true, text: c.sellSuccess(res.sold ?? count, res.earned ?? gain) });
        router.refresh();
        return;
      }
      if (res.error === "nothing") {
        setMsg({ ok: false, text: c.sellNothing });
      } else if (res.error === "sql") {
        setMsg({ ok: false, text: c.sellSql });
      } else {
        setMsg({ ok: false, text: c.sellError(res.raw ?? res.error ?? "?") });
      }
      router.refresh();
    });
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/50 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/10 px-3 py-1 font-semibold tabular-nums text-amber-300">
            <span aria-hidden="true">🪙</span>
            {c.coins(balance)}
          </span>
          {msg && !open && (
            <span role="status" className={`text-xs sm:text-sm ${msg.ok ? "text-emerald-400" : "text-red-400"}`}>
              {msg.text}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => { setOpen(true); setMsg(null); }}
          className="rounded-lg bg-amber-400 px-3.5 py-1.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-300"
        >
          <span className="hidden sm:inline">{c.sellButton(breakdown.totalCount, breakdown.totalGain)}</span>
          <span className="sm:hidden">
            {breakdown.totalCount > 0 ? `${c.sellButtonShort} (${breakdown.totalCount} · +${breakdown.totalGain})` : c.sellButtonShort}
          </span>
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={c.sellTitle}
          onClick={(e) => {
            if (e.target === e.currentTarget && !pending) setOpen(false);
          }}
          className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-zinc-100">{c.sellTitle}</h2>
                <p className="mt-1 text-xs text-zinc-400">{c.sellSubtitle}</p>
              </div>
              <button
                type="button"
                disabled={pending}
                onClick={() => setOpen(false)}
                aria-label={c.close}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-sm text-zinc-300 hover:border-zinc-600 hover:text-white disabled:opacity-50"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-900/60 px-3.5 py-2.5 text-sm">
              <span className="text-zinc-400">{t.trades.marketBalance}</span>
              <span className="inline-flex items-center gap-1.5 font-bold tabular-nums text-amber-300">
                <span aria-hidden="true">🪙</span>
                {c.coins(balance)}
              </span>
            </div>

            {!coinsEnabled && (
              <p className="mt-3 rounded-xl border border-amber-900/60 bg-amber-950/20 px-3.5 py-2.5 text-xs text-amber-200">
                {c.sellSql}
              </p>
            )}

            <p className="mt-3 text-xs leading-relaxed text-zinc-400">{c.sellRule}</p>

            <ul className="mt-4 divide-y divide-zinc-800/80 overflow-hidden rounded-xl border border-zinc-800">
              {breakdown.rows.map((row) => (
                <li key={row.rarity} className="flex items-center justify-between gap-3 bg-zinc-900/40 px-3.5 py-2.5 text-sm">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`font-semibold ${RARITY_BADGE[row.rarity]}`}>{t.rarity[row.rarity]}</span>
                      <span className="text-xs text-zinc-500">{c.sellUnit(row.unitPrice)}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      {c.sellDupes(row.count)}
                      {row.count > 0 && <span className="ml-1.5 font-semibold text-amber-300">{c.sellGain(row.gain)}</span>}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!coinsEnabled || row.count === 0 || pending}
                    onClick={() => handleSell(row.rarity, row.count, row.gain)}
                    className="shrink-0 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-100 transition-colors hover:border-amber-400/60 hover:text-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {pending && activeTarget === row.rarity ? c.selling : c.sellRarity}
                  </button>
                </li>
              ))}
            </ul>

            {msg && (
              <p role="status" className={`mt-3 text-sm ${msg.ok ? "text-emerald-400" : "text-red-400"}`}>
                {msg.text}
              </p>
            )}

            {breakdown.totalCount === 0 && coinsEnabled && (
              <p className="mt-3 text-xs text-zinc-500">{c.sellNone}</p>
            )}

            <div className="mt-4 flex flex-wrap gap-2 border-t border-zinc-800 pt-4">
              <button
                type="button"
                disabled={!coinsEnabled || breakdown.totalCount === 0 || pending}
                onClick={() => handleSell(null, breakdown.totalCount, breakdown.totalGain)}
                className="flex-1 rounded-lg bg-amber-400 px-4 py-2 text-sm font-bold text-zinc-950 transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {pending && activeTarget === "all"
                  ? c.selling
                  : c.sellAll(breakdown.totalCount, breakdown.totalGain)}
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => setOpen(false)}
                className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:border-zinc-500 disabled:opacity-50"
              >
                {c.close}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
