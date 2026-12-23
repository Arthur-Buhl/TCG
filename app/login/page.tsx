"use client";

import { Suspense, useActionState, useState, type ComponentProps } from "react";
import { useSearchParams } from "next/navigation";
import { signIn, signUp, type AuthState } from "./actions";
import { useLang, useT } from "@/components/I18nProvider";
import { LANGS } from "@/lib/i18n";

export default function LoginPage() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const t = useT().login;
  const { lang, setLang } = useLang();

  return (
    <main className="mx-auto w-full max-w-md px-4 py-10 sm:py-16">
      <div className="mb-6 flex justify-center gap-1 text-xs">
        {LANGS.map((l) => (
          <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l}
            className={`min-h-11 min-w-11 rounded uppercase tracking-widest ${lang === l ? "text-amber-300" : "text-zinc-500 hover:text-zinc-300"}`}>
            {l}
          </button>
        ))}
      </div>
      <div className="mb-8 flex flex-col items-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- logo statique WebP local */}
        <img
          src="/logo.webp"
          alt="Code Omerta"
          width={128}
          height={128}
          draggable={false}
          className="mb-3 h-32 w-32 select-none object-contain"
        />
        <h1 className="text-center text-4xl font-semibold text-zinc-100">Code Omerta</h1>
      </div>

      <div className="panel p-5 shadow-2xl shadow-black/50 sm:p-7">
      <div className="tabs mb-6">
        {(["in", "up"] as const).map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m} className="tab">
            {m === "in" ? t.signIn : t.signUp}
          </button>
        ))}
      </div>

      <Suspense fallback={null}>
        <DeletedNotice />
      </Suspense>

      <AuthForm key={mode} mode={mode} />
      </div>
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

function Field({ label, ...props }: { label: string } & ComponentProps<"input">) {
  return (
    <label className="block space-y-1.5 text-sm text-zinc-300">
      <span>{label}</span>
      <input {...props} className="field" />
    </label>
  );
}

function AuthForm({ mode }: { mode: "in" | "up" }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(mode === "in" ? signIn : signUp, {});
  const t = useT().login;
  const ERR = { credentials: t.errCredentials, username: t.errUsername, taken: t.errTaken, invite: t.errInvite, unconfirmed: t.errUnconfirmed, rate: t.errRate, network: t.errNetwork } as const;
  const error = state.error ? ERR[state.error] : state.errorRaw;
  return (
      <form action={action} className="space-y-4">
        {mode === "up" && (
          <>
            <Field label={t.username} name="username" defaultValue={state.values?.username} required minLength={2} maxLength={24} autoComplete="username" />
            <Field label={t.invite} name="invite_code" defaultValue={state.values?.invite_code} required autoComplete="off" />
          </>
        )}
        <Field label={t.email} name="email" type="email" defaultValue={state.values?.email} required autoComplete="email" />
        <Field label={t.password} name="password" type="password" required minLength={6}
          autoComplete={mode === "in" ? "current-password" : "new-password"} />
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        {state.info && <p className="text-sm text-emerald-400">{t.confirm}</p>}
        <button disabled={pending} className="btn-main mt-2 w-full">
          {pending ? "…" : mode === "in" ? t.submitIn : t.submitUp}
        </button>
      </form>
  );
}
