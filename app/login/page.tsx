"use client";

import { useActionState, useState } from "react";
import { signIn, signUp, type AuthState } from "./actions";

const input = "w-full rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2 text-sm outline-none focus:border-amber-400";

export default function LoginPage() {
  const [mode, setMode] = useState<"in" | "up">("in");

  return (
    <main className="mx-auto w-full max-w-sm px-4 py-16">
      <h1 className="text-center text-3xl font-bold tracking-tight">Code Omerta</h1>
      <p className="mb-8 text-center text-sm text-zinc-400">3 Légendaires. 0,1 %. Bonne chance.</p>

      <div className="mb-6 grid grid-cols-2 rounded-lg bg-zinc-900 p-1 text-sm">
        {(["in", "up"] as const).map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)}
            className={`rounded-md py-2 ${mode === m ? "bg-zinc-700 text-white" : "text-zinc-400"}`}>
            {m === "in" ? "Connexion" : "Inscription"}
          </button>
        ))}
      </div>

      <AuthForm key={mode} mode={mode} />
    </main>
  );
}

function AuthForm({ mode }: { mode: "in" | "up" }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(mode === "in" ? signIn : signUp, {});
  return (
      <form action={action} className="space-y-3">
        {mode === "up" && (
          <>
            <input name="username" placeholder="Pseudo" required minLength={2} maxLength={24} className={input} />
            <input name="invite_code" placeholder="Code d'invitation" required className={input} />
          </>
        )}
        <input name="email" type="email" placeholder="Email" required autoComplete="email" className={input} />
        <input name="password" type="password" placeholder="Mot de passe" required minLength={6}
          autoComplete={mode === "in" ? "current-password" : "new-password"} className={input} />
        {state.error && <p role="alert" className="text-sm text-red-400">{state.error}</p>}
        {state.info && <p className="text-sm text-emerald-400">{state.info}</p>}
        <button disabled={pending} className="w-full rounded-lg bg-amber-400 py-2 font-semibold text-zinc-950 disabled:opacity-50">
          {pending ? "…" : mode === "in" ? "Se connecter" : "Créer mon compte"}
        </button>
      </form>
  );
}
