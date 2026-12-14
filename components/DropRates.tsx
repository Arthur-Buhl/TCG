"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { RARITIES, type Rarity } from "@/lib/types";
import { useT } from "./I18nProvider";

/** Réglage des chances de drop par rareté (poids en ‰ dans rarity_weights, saisis en %). */
export default function DropRates({ weights }: { weights: Record<Rarity, number> | null }) {
  const t = useT();
  const a = t.admin;
  const router = useRouter();
  const [pct, setPct] = useState<Record<Rarity, string>>(() =>
    Object.fromEntries(RARITIES.map((r) => [r, String((weights?.[r] ?? 0) / 10)])) as Record<Rarity, string>);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  if (!weights) return <p className="text-sm text-red-400">{a.dropSql}</p>;

  const perMille = (r: Rarity) => Math.round((Number(pct[r].replace(",", ".")) || 0) * 10);
  const total = RARITIES.reduce((s, r) => s + perMille(r), 0);

  const save = () => start(async () => {
    setMsg(null);
    const { error } = await createClient().rpc("set_rarity_weights", {
      p_weights: Object.fromEntries(RARITIES.map((r) => [r, perMille(r)])),
    });
    setMsg(error ? { ok: false, text: a.error(error.message) } : { ok: true, text: a.saved });
    if (!error) router.refresh();
  });

  return (
    <div className="max-w-md space-y-4">
      <p className="text-sm text-zinc-400">{a.dropHint}</p>
      <div className="space-y-2">
        {RARITIES.map((r) => (
          <label key={r} className="flex items-center justify-between gap-4 rounded-lg bg-zinc-900 px-3 py-2 text-sm">
            <span className="text-zinc-200">{t.rarity[r]}</span>
            <span className="flex items-center gap-1">
              <input type="number" inputMode="decimal" min={0} max={100} step={0.1} value={pct[r]}
                onChange={(e) => setPct({ ...pct, [r]: e.target.value })}
                className="w-24 rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-right text-zinc-100" />
              <span className="text-zinc-500">%</span>
            </span>
          </label>
        ))}
      </div>
      <p className={`text-sm font-semibold ${total === 1000 ? "text-emerald-400" : "text-amber-300"}`}>
        {a.dropTotal((total / 10).toLocaleString(t.locale))}
      </p>
      <button type="button" disabled={pending || total !== 1000} onClick={save}
        className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-bold text-zinc-950 hover:bg-amber-300 disabled:opacity-50">
        {pending ? a.saving : a.save}
      </button>
      {msg && <p role="status" className={`text-sm ${msg.ok ? "text-emerald-400" : "text-red-400"}`}>{msg.text}</p>}
    </div>
  );
}
