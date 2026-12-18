"use client";

import { Suspense, useActionState, useState } from "react";
import { useSearchParams } from "next/navigation";
import { signIn, signUp, type AuthState } from "./actions";
import { useLang, useT } from "@/components/I18nProvider";
import { LANGS } from "@/lib/i18n";

const input = "w-full rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2 text-sm outline-none focus:border-amber-400";

export default function LoginPage() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const t = useT().login;
  const { lang, setLang } = useLang();

  return (
    <main className="mx-auto w-full max-w-sm px-4 py-16">
      <div className="mb-6 flex justify-center gap-1 text-xs">
        {LANGS.map((l) => (
          <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l}
            className={`rounded px-2 py-0.5 uppercase tracking-widest ${lang === l ? "text-amber-300" : "text-zinc-500 hover:text-zinc-300"}`}>
            {l}
          </button>
        ))}
      </div>
      <div className="mb-8 flex flex-col items-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- logo statique WebP local */}
        <img
          src="/logo.webp"
          alt="Code Omerta"
          width={96}
          height={96}
          draggable={false}
          className="mb-2 h-24 w-24 select-none object-contain"
        />
        <h1 className="text-center font-serif text-3xl font-bold tracking-wide text-amber-200">Code Omerta</h1>
      </div>

      <div className="mb-6 grid grid-cols-2 rounded-lg bg-zinc-900 p-1 text-sm">
        {(["in", "up"] as const).map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)}
            className={`rounded-md py-2 ${mode === m ? "bg-zinc-700 text-white" : "text-zinc-400"}`}>
            {m === "in" ? t.signIn : t.signUp}
          </button>
        ))}
      </div>

      <Suspense fallback={null}>
        <DeletedNotice />
      </Suspense>

      <AuthForm key={mode} mode={mode} />
    </main>
  );
}

function DeletedNotice() {
  const params = useSearchParams();
  const t = useT().login;
  if (params.get("deleted") !== "1") return null;
  return (
    <p role="status" className="mb-4 rounded-xl border border-emerald-800/70 bg-emerald-950/30 px-3.5 py-2.5 text-center text-sm text-emerald-300">
      {t.accountDeleted}
    </p>
  );
}

function AuthForm({ mode }: { mode: "in" | "up" }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(mode === "in" ? signIn : signUp, {});
  const t = useT().login;
  const ERR = { credentials: t.errCredentials, username: t.errUsername, taken: t.errTaken, invite: t.errInvite } as const;
  const error = state.error ? ERR[state.error] : state.errorRaw;
  return (
      <form action={action} className="space-y-3">
        {mode === "up" && (
          <>
            <input name="username" placeholder={t.username} required minLength={2} maxLength={24} className={input} />
            <input name="invite_code" placeholder={t.invite} required className={input} />
          </>
        )}
        <input name="email" type="email" placeholder={t.email} required autoComplete="email" className={input} />
        <input name="password" type="password" placeholder={t.password} required minLength={6}
          autoComplete={mode === "in" ? "current-password" : "new-password"} className={input} />
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        {state.info && <p className="text-sm text-emerald-400">{t.confirm}</p>}
        <button disabled={pending} className="w-full rounded-lg bg-amber-400 py-2 font-semibold text-zinc-950 disabled:opacity-50">
          {pending ? "…" : mode === "in" ? t.submitIn : t.submitUp}
        </button>
      </form>
  );
}
