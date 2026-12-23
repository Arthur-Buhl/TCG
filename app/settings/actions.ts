"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, requireProfile } from "@/lib/supabase/server";

export type UsernameState = { ok?: true; username?: string; error?: "length" | "taken" | "sql" | "unknown"; raw?: string };
export type PasswordState = { ok?: true; error?: "current" | "short" | "mismatch" | "same" | "unknown"; raw?: string };
export type MessageState = { ok?: true; sentAt?: number; error?: "length" | "cooldown" | "sql" | "unknown"; raw?: string };
export type DeleteState = { error?: "username" | "password" | "last_admin" | "sql" | "unknown"; raw?: string };

const str = (f: FormData, k: string) => String(f.get(k) ?? "");
const isMissingRpc = (err: { code?: string; message?: string }) => err.code === "PGRST202" || err.code === "42883";

export async function changeUsername(_: UsernameState, formData: FormData): Promise<UsernameState> {
  const clean = str(formData, "username").trim();
  if (clean.length < 2 || clean.length > 24) return { error: "length" };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("change_username", { p_username: clean });
  if (error) {
    if (error.message.includes("USERNAME_LENGTH")) return { error: "length" };
    if (error.message.includes("USERNAME_TAKEN")) return { error: "taken" };
    if (isMissingRpc(error)) return { error: "sql" };
    return { error: "unknown", raw: error.message };
  }

  const nextName = typeof data === "string" ? data : clean;
  // Synchronise les métadonnées Auth sans bloquer si l'appel échoue
  await supabase.auth.updateUser({ data: { username: nextName } }).catch(() => {});
  updateTag("profile");
  return { ok: true, username: nextName };
}

export async function changePassword(_: PasswordState, formData: FormData): Promise<PasswordState> {
  const currentPassword = str(formData, "current_password");
  const newPassword = str(formData, "new_password");
  const confirmPassword = str(formData, "confirm_password");

  if (newPassword.length < 6) return { error: "short" };
  if (newPassword !== confirmPassword) return { error: "mismatch" };
  if (!currentPassword) return { error: "current" };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return { error: "unknown", raw: "User email unavailable" };

  const { error: signErr } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  });
  if (signErr) return { error: "current" };

  const { error: updErr } = await supabase.auth.updateUser({ password: newPassword });
  if (updErr) {
    if (updErr.code === "same_password" || updErr.message.toLowerCase().includes("different from the old")) {
      return { error: "same" };
    }
    return { error: "unknown", raw: updErr.message };
  }
  // Un mot de passe volé ne doit pas laisser d'autres appareils connectés.
  await supabase.auth.signOut({ scope: "others" });

  return { ok: true };
}

export async function sendAdminMessage(_: MessageState, formData: FormData): Promise<MessageState> {
  const content = str(formData, "content").trim();
  if (content.length < 3 || content.length > 1000) return { error: "length" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("send_admin_message", { p_content: content });
  if (error) {
    if (error.message.includes("MESSAGE_LENGTH")) return { error: "length" };
    if (error.message.includes("MESSAGE_COOLDOWN")) return { error: "cooldown" };
    if (isMissingRpc(error)) return { error: "sql" };
    return { error: "unknown", raw: error.message };
  }

  updateTag("admin-messages");
  return { ok: true, sentAt: Date.now() };
}

export async function deleteAccount(_: DeleteState, formData: FormData): Promise<DeleteState> {
  const { supabase, profile } = await requireProfile();
  const confirmUsername = str(formData, "confirm_username").trim();
  const password = str(formData, "password");

  if (confirmUsername !== profile.username.trim()) return { error: "username" };
  if (!password) return { error: "password" };

  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return { error: "unknown", raw: "User email unavailable" };

  const { error: signErr } = await supabase.auth.signInWithPassword({
    email: user.email,
    password,
  });
  if (signErr) return { error: "password" };

  const { error: delErr } = await supabase.rpc("delete_my_account");
  if (delErr) {
    if (delErr.message.includes("LAST_ADMIN")) return { error: "last_admin" };
    if (isMissingRpc(delErr)) return { error: "sql" };
    return { error: "unknown", raw: delErr.message };
  }

  await supabase.auth.signOut();
  redirect("/login?deleted=1");
}
