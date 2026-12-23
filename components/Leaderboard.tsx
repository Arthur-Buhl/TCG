"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { RARITIES, type Rarity } from "@/lib/types";
import { useT } from "./I18nProvider";

export type LeaderboardPlayer = {
  id: string;
  username: string;
  count: number;
  holo: number;
  packs?: number;
  pct: number;
  by_rarity: Record<Rarity, number>;
};

export type LeaderboardData = {
  total: number;
  totals_by_rarity: Partial<Record<Rarity, number>>;
  players: LeaderboardPlayer[];
};

const RARITY_COLOR: Record<Rarity, string> = {
  commun: "text-zinc-300 border-zinc-700/80",
  rare: "text-sky-300 border-sky-800/70",
  epique: "text-purple-300 border-purple-800/70",
  legendaire: "text-amber-300 border-amber-700/70",
  prismatique: "text-fuchsia-300 border-fuchsia-800/70",
  unique: "text-amber-200 border-amber-400/50",
};

const PODIUM = ["text-amber-300", "text-zinc-300", "text-[#b87f52]"];

export default function Leaderboard({ data, currentUserId, isAdmin = false }: { data: LeaderboardData; currentUserId: string; isAdmin?: boolean }) {
  const t = useT();
  const [openId, setOpenId] = useState<string | null>(null);

  if (data.players.length === 0) {
    return <p className="empty">{t.leaderboard.empty}</p>;
  }

  const secretTotal = data.totals_by_rarity?.unique ?? 0;
  const baseTotal = Math.max(0, data.total - secretTotal);

  return (
    <ul className="space-y-2">
      {data.players.map((p, i) => {
        const open = openId === p.id;
        const isMe = p.id === currentUserId;
        const secretOwned = p.by_rarity?.unique ?? 0;
        const denom = isAdmin ? data.total : baseTotal + secretOwned;
        const pct = isAdmin ? p.pct : (denom > 0 ? Math.round((p.count / denom) * 1000) / 10 : 0);
        const pctLabel = Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(1).replace(".", ",")}%`;

        return (
          <li
            key={p.id}
            className={`overflow-hidden rounded-xl border transition-colors ${
              isMe ? "border-amber-400/60 bg-amber-400/10" : i < 3 ? "border-zinc-700 bg-zinc-900" : "border-zinc-800 bg-zinc-900/40"
            }`}
          >
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpenId(open ? null : p.id)}
              className={`flex w-full items-center gap-3 px-4 text-left transition-colors hover:bg-zinc-800/40 sm:gap-5 ${i < 3 ? "py-5" : "py-3"}`}
            >
              <span className={`w-9 shrink-0 text-center font-serif font-semibold leading-none tabular-nums ${i < 3 ? `text-4xl ${PODIUM[i]}` : "text-xl text-zinc-500"}`}>
                {i + 1}
              </span>

              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                  <span className={`truncate font-semibold text-zinc-100 ${i < 3 ? "text-lg" : ""}`}>
                    {p.username}
                    {isMe && <span className="ml-2 text-xs font-medium text-amber-300">{t.leaderboard.you}</span>}
                  </span>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-amber-300">
                    {pctLabel}
                    <span className="ml-2 font-normal text-xs text-zinc-400">{p.count} / {denom}</span>
                  </span>
                </div>
                <div className="h-1 overflow-hidden rounded-full bg-zinc-800">
                  <div className="h-full rounded-full bg-amber-400 transition-all" style={{ width: `${Math.min(100, pct)}%` }} />
                </div>
                <p className="mt-1.5 text-xs tabular-nums text-zinc-500">
                  {t.leaderboard.packs(p.packs ?? 0)}
                </p>
              </div>

              <svg
                viewBox="0 0 20 20"
                aria-hidden
                className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform ${open ? "rotate-180 text-amber-300" : ""}`}
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m6 8 4 4 4-4" />
              </svg>
            </button>

            <AnimatePresence initial={false}>
              {open && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  className="overflow-hidden border-t border-zinc-800/80"
                >
                  <div className="grid grid-cols-2 gap-2 p-3.5 sm:grid-cols-3">
                    {RARITIES.filter((r) => isAdmin || r !== "unique" || (p.by_rarity?.unique ?? 0) > 0).map((r) => {
                      const owned = p.by_rarity?.[r] ?? 0;
                      const tot = data.totals_by_rarity?.[r] ?? 0;
                      return (
                        <div key={r} className={`flex items-center justify-between rounded-lg border bg-zinc-950/60 px-3 py-2 text-xs ${RARITY_COLOR[r]}`}>
                          <span className="font-medium">{t.rarity[r]}</span>
                          <span className="font-mono font-bold tabular-nums">
                            {owned}
                            {tot > 0 && (isAdmin || r !== "unique") && <span className="font-normal text-zinc-500"> / {tot}</span>}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {p.holo > 0 && (
                    <p className="px-4 pb-3 text-right text-xs font-semibold text-sky-300">✦ {p.holo} Holo</p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </li>
        );
      })}
    </ul>
  );
}
