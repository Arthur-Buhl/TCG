"use client";

import { useState, useTransition } from "react";
import { invalidateClientRoutes } from "@/app/cache-actions";
import { createClient } from "@/lib/supabase/client";
import { RARITIES, SECRET_MODES, type Rarity, type SecretMode } from "@/lib/types";
import { useT } from "./I18nProvider";

/** Réglage des chances de drop par rareté et de la règle des cartes Secrètes. */
export default function DropRates({
  weights,
  secretMode = null,
}: {
  weights: Record<Rarity, number> | null;
  secretMode?: SecretMode | null;
}) {
  const t = useT();
  const a = t.admin;
  const [pct, setPct] = useState<Record<Rarity, string>>(() =>
    Object.fromEntries(RARITIES.map((r) => [r, String((weights?.[r] ?? 0) / 100)])) as Record<Rarity, string>);
  const [mode, setMode] = useState<SecretMode>(secretMode ?? "global_unique");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  if (!weights) return <p className="text-sm text-red-400">{a.dropSql}</p>;

  const perTenThousand = (r: Rarity) => Math.round((Number(pct[r].replace(",", ".")) || 0) * 100);
  const total = RARITIES.reduce((s, r) => s + perTenThousand(r), 0);

  const save = () => start(async () => {
    setMsg(null);
    const supabase = createClient();
    const { error } = await supabase.rpc("set_rarity_weights", {
      p_weights: Object.fromEntries(RARITIES.map((r) => [r, perTenThousand(r)])),
    });
    if (error) {
      setMsg({ ok: false, text: a.error(error.message) });
      return;
    }
    if (secretMode !== null) {
      const { error: mErr } = await supabase.rpc("set_secret_mode", { p_mode: mode });
      if (mErr) {
        setMsg({ ok: false, text: a.error(mErr.message) });
        return;
      }
    }
    setMsg({ ok: true, text: a.saved });
    await invalidateClientRoutes("admin-cards");
  });

  return (
    <div className="max-w-md space-y-4">
      <p className="text-sm text-zinc-400">{a.dropHint}</p>
      <div className="space-y-2">
        {RARITIES.map((r) => (
          <label key={r} className="flex items-center justify-between gap-4 rounded-lg bg-zinc-900 px-3 py-2 text-sm">
            <span className="text-zinc-200">{t.rarity[r]}</span>
            <span className="flex items-center gap-1">
              <input type="number" inputMode="decimal" min={0} max={100} step={0.01} value={pct[r]}
                onChange={(e) => setPct({ ...pct, [r]: e.target.value })}
                className="w-24 rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-right text-zinc-100" />
              <span className="text-zinc-500">%</span>
            </span>
          </label>
        ))}
      </div>
      <p className={`text-sm font-semibold ${total === 10000 ? "text-emerald-400" : "text-amber-300"}`}>
        {a.dropTotal((total / 100).toLocaleString(t.locale))}
      </p>

      <div className="space-y-2 border-t border-zinc-800 pt-4">
        <p className="text-sm font-medium text-zinc-200">{a.secretModeTitle}</p>
        {secretMode === null ? (
          <p className="rounded-lg border border-amber-900/60 bg-amber-950/20 px-3 py-2 text-xs text-amber-200">
            {a.secretModeSql}
          </p>
        ) : (
          <div role="radiogroup" aria-label={a.secretModeTitle} className="space-y-2">
            {SECRET_MODES.map((m) => {
              const active = mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setMode(m)}
                  className={`w-full rounded-lg border px-3 py-2.5 text-left transition ${
                    active
                      ? "border-amber-400/70 bg-amber-950/25"
                      : "border-zinc-800 bg-zinc-900/70 hover:border-zinc-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-sm font-semibold ${active ? "text-amber-300" : "text-zinc-200"}`}>
                      {a.secretModes[m].label}
                    </span>
                    <span className={`h-3.5 w-3.5 rounded-full border ${
                      active ? "border-amber-300 bg-amber-400" : "border-zinc-600"
                    }`} />
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">{a.secretModes[m].hint}</p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <button type="button" disabled={pending || total !== 10000} onClick={save}
        className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-bold text-zinc-950 hover:bg-amber-300 disabled:opacity-50">
        {pending ? a.saving : a.save}
      </button>
      {msg && <p role="status" className={`text-sm ${msg.ok ? "text-emerald-400" : "text-red-400"}`}>{msg.text}</p>}
    </div>
  );
}
