"use client";

import { useState, useTransition } from "react";
import { invalidateClientRoutes } from "@/app/cache-actions";
import { createClient } from "@/lib/supabase/client";
import type { AdminPlayer, BoosterGrant } from "@/lib/types";
import { useT } from "./I18nProvider";

const PRESETS = [1, 5, 10, 25] as const;

export default function AdminBoosters({
  players,
  grants,
}: {
  players: AdminPlayer[];
  grants: BoosterGrant[] | null;
}) {
  const t = useT();
  const a = t.admin;
  const [username, setUsername] = useState("");
  const [amount, setAmount] = useState("5");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  if (grants === null) {
    return (
      <p className="rounded-xl border border-amber-900/60 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">
        {a.boostersSql}
      </p>
    );
  }

  const trimmed = username.trim().toLowerCase();
  const matched = trimmed ? players.find((p) => p.username.trim().toLowerCase() === trimmed) : undefined;
  const parsedAmount = Number.parseInt(amount, 10);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 1 || parsedAmount > 500) {
      setMsg({ ok: false, text: a.errBoosterAmount });
      return;
    }

    start(async () => {
      const { data, error } = await createClient().rpc("grant_boosters", {
        p_username: username.trim(),
        p_amount: parsedAmount,
      });
      if (error) {
        const text = error.message.includes("USER_NOT_FOUND")
          ? a.errBoosterNotFound
          : error.message.includes("TARGET_IS_ADMIN")
            ? a.errBoosterIsAdmin
            : error.message.includes("INVALID_AMOUNT")
              ? a.errBoosterAmount
              : a.error(error.message);
        setMsg({ ok: false, text });
        return;
      }

      const res = data as { username: string; added: number; bonus_packs: number };
      setMsg({ ok: true, text: a.boostersGranted(res.added, res.username, res.bonus_packs) });
      setUsername("");
      await invalidateClientRoutes("admin-boosters");
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-2xl border border-zinc-800 bg-zinc-950/75 p-5 shadow-lg shadow-black/30">
        <div className="mb-4 space-y-1">
          <h3 className="text-base font-semibold text-zinc-100">{a.boostersTitle}</h3>
          <p className="text-xs text-zinc-400">{a.boostersHint}</p>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-zinc-400">{a.boostersUsername}</span>
            <input
              list="admin-players-list"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={a.boostersUsernamePlaceholder}
              required
              autoComplete="off"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-amber-400"
            />
            <datalist id="admin-players-list">
              {players.map((p) => (
                <option key={p.id} value={p.username} />
              ))}
            </datalist>
            {matched && (
              <p className="text-xs text-amber-300/90">
                {a.boostersCurrentBonus(matched.bonus_packs)}
              </p>
            )}
          </label>

          <div className="space-y-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-400">{a.boostersAmount}</span>
              <input
                type="number"
                min={1}
                max={500}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-sm tabular-nums text-zinc-100 outline-none focus:border-amber-400"
              />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setAmount(String(n))}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors ${
                    parsedAmount === n
                      ? "border-amber-400/70 bg-amber-400/15 text-amber-300"
                      : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                  }`}
                >
                  +{n}
                </button>
              ))}
            </div>
          </div>

          {msg && (
            <p role="status" className={`text-sm ${msg.ok ? "text-emerald-400" : "text-red-400"}`}>
              {msg.text}
            </p>
          )}

          <button
            type="submit"
            disabled={pending || !username.trim()}
            className="w-full rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-zinc-950 transition-colors hover:bg-amber-300 disabled:opacity-50"
          >
            {pending ? a.boostersGranting : a.boostersGrant}
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-950/75 p-5 shadow-lg shadow-black/30">
        <h3 className="mb-4 text-base font-semibold text-zinc-100">{a.boostersHistory}</h3>
        {grants.length === 0 ? (
          <p className="text-sm text-zinc-500">{a.boostersNoHistory}</p>
        ) : (
          <ul className="divide-y divide-zinc-800/80 text-sm">
            {grants.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-center gap-2.5">
                  <span className="rounded-md bg-amber-400/15 px-2 py-0.5 text-xs font-bold tabular-nums text-amber-300">
                    +{g.amount}
                  </span>
                  <span className="font-medium text-zinc-100">{g.to_username}</span>
                  <span className="text-xs text-zinc-500">{a.boostersGrantedBy(g.granted_by_username)}</span>
                </div>
                <time className="text-xs text-zinc-500" dateTime={g.created_at}>
                  {new Date(g.created_at).toLocaleString(t.locale, {
                    dateStyle: "short",
                    timeStyle: "short",
                    timeZone: "Europe/Paris",
                  })}
                </time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
