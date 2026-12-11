"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; info?: string };

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: str(form, "email"),
    password: String(form.get("password") ?? ""),
  });
  if (error) return { error: "Email ou mot de passe incorrect." };
  redirect("/open");
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const username = str(form, "username");
  if (username.length < 2 || username.length > 24) return { error: "Pseudo : 2 à 24 caractères." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: str(form, "email"),
    password: String(form.get("password") ?? ""),
    // Le trigger handle_new_user vérifie invite_code côté DB et refuse l'inscription sinon.
    options: { data: { username, invite_code: str(form, "invite_code") } },
  });
  if (error) {
    return { error: error.message.includes("Database error")
      ? "Code d'invitation invalide ou pseudo déjà pris."
      : error.message };
  }
  if (!data.session) return { info: "Compte créé ! Confirme ton email puis connecte-toi." };
  redirect("/open");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
