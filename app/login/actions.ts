"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** Codes traduits par la page (lib/i18n.ts) ; `errorRaw` = message brut de Supabase. */
export type AuthState = { error?: "credentials" | "username" | "taken" | "invite" | "unconfirmed" | "rate" | "network"; errorRaw?: string; info?: "confirm"; values?: Record<string, string> };

type AuthFailure = { message: string; code?: string; status?: number; name: string };

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Champs rendus au formulaire après une erreur (React le vide), jamais le mot de passe. */
const kept = (f: FormData) => ({ email: str(f, "email"), username: str(f, "username"), invite_code: str(f, "invite_code") });

function authError(e: AuthFailure): AuthState {
  if (e.code === "invalid_credentials") return { error: "credentials" };
  if (e.code === "email_not_confirmed") return { error: "unconfirmed" };
  if (e.status === 429) return { error: "rate" };
  if (e.name === "AuthRetryableFetchError") return { error: "network" };
  return { errorRaw: e.message };
}

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: str(form, "email"),
    password: String(form.get("password") ?? ""),
  });
  if (error) return { ...authError(error), values: kept(form) };
  redirect("/open");
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const username = str(form, "username");
  if (username.length < 2 || username.length > 24) return { error: "username", values: kept(form) };

  const supabase = await createClient();
  // Pseudo déjà pris (majuscules ignorées) ; si usernames_unique.sql n'est pas exécuté, on laisse passer
  const { data: free } = await supabase.rpc("username_available", { p_username: username });
  if (free === false) return { error: "taken", values: kept(form) };
  const { data, error } = await supabase.auth.signUp({
    email: str(form, "email"),
    password: String(form.get("password") ?? ""),
    // Le trigger handle_new_user vérifie invite_code côté DB et refuse l'inscription sinon.
    options: { data: { username, invite_code: str(form, "invite_code") } },
  });
  if (error) {
    const failure: AuthState = error.message.includes("Database error") ? { error: "invite" } : authError(error);
    return { ...failure, values: kept(form) };
  }
  if (!data.session) return { info: "confirm" };
  redirect("/open");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
