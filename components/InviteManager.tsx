"use client";

import { useState } from "react";
import { invalidateClientRoutes } from "@/app/cache-actions";
import { createClient } from "@/lib/supabase/client";
import { useT } from "./I18nProvider";

export type Invite = { code: string; used_by: string | null; used_at: string | null; created_at: string; username: string | null };

export default function InviteManager({ invites }: { invites: Invite[] }) {
  const a = useT().admin;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  async function generate() {
    setBusy(true);
    setError(null);
    const { error } = await createClient().rpc("create_invite");
    setBusy(false);
    if (error) return setError(error.message);
    await invalidateClientRoutes("admin-only");
  }

  async function copy(code: string) {
    await navigator.clipboard.writeText(code);
    setCopied(code);
    setTimeout(() => setCopied(null), 1500);
  }

  return (
    <section className="mb-10 rounded-xl border border-zinc-800 p-4">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold">{a.invitations}</h2>
        <button onClick={generate} disabled={busy}
          className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 disabled:opacity-50">
          {busy ? "…" : a.generate}
        </button>
      </div>
      {error && <p role="alert" className="mb-3 text-sm text-red-400">{error}</p>}
      {invites.length === 0 ? (
        <p className="text-sm text-zinc-500">{a.noInvite}</p>
      ) : (
        <ul className="divide-y divide-zinc-800 text-sm">
          {invites.map((i) => (
            <li key={i.code} className="flex items-center justify-between py-2">
              <code className={`font-mono text-base tracking-widest ${i.used_by ? "text-zinc-600 line-through" : "text-amber-300"}`}>{i.code}</code>
              {i.used_by ? (
                <span className="text-zinc-500">{a.usedBy(i.username ?? "?")}</span>
              ) : (
                <button onClick={() => copy(i.code)} className="rounded-md bg-zinc-800 px-3 py-1 text-zinc-200">
                  {copied === i.code ? a.copied : a.copy}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
