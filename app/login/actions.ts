"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** Codes traduits par la page (lib/i18n.ts) ; `errorRaw` = message brut de Supabase. */
export type AuthState = { error?: "credentials" | "username" | "taken" | "invite"; errorRaw?: string; info?: "confirm" };

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: str(form, "email"),
    password: String(form.get("password") ?? ""),
  });
  if (error) return { error: "credentials" };
  redirect("/open");
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const username = str(form, "username");
  if (username.length < 2 || username.length > 24) return { error: "username" };

  const supabase = await createClient();
  // Pseudo déjà pris (majuscules ignorées) ; si usernames_unique.sql n'est pas exécuté, on laisse passer
  const { data: free } = await supabase.rpc("username_available", { p_username: username });
  if (free === false) return { error: "taken" };
  const { data, error } = await supabase.auth.signUp({
    email: str(form, "email"),
    password: String(form.get("password") ?? ""),
    // Le trigger handle_new_user vérifie invite_code côté DB et refuse l'inscription sinon.
    options: { data: { username, invite_code: str(form, "invite_code") } },
  });
  if (error) {
    return error.message.includes("Database error") ? { error: "invite" } : { errorRaw: error.message };
  }
  if (!data.session) return { info: "confirm" };
  redirect("/open");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
