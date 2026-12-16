import { notFound } from "next/navigation";
import AdminCards from "@/components/AdminCards";
import InviteManager, { type Invite } from "@/components/InviteManager";
import { requireProfile } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n-server";
import type { AdminImage, Card, Rarity, SecretMode } from "@/lib/types";

export default async function AdminPage() {
  const [{ supabase, profile }, t] = await Promise.all([requireProfile(), getT()]);
  if (!profile.is_admin) notFound();

  const [{ data }, { data: mine }] = await Promise.all([
    supabase.from("cards").select("id, card_number, name, rarity, image_url, source_image_id").order("card_number"),
    supabase.from("user_cards").select("card_id, quantity"),
  ]);
  // Poids de drop (null si drop_rates.sql n'a pas encore été exécuté)
  const { data: w, error: wErr } = await supabase.from("rarity_weights").select("rarity, weight");
  const weights = wErr ? null : (Object.fromEntries((w ?? []).map((x) => [x.rarity, x.weight])) as Record<Rarity, number>);
  const { data: sRow, error: sErr } = await supabase.from("app_settings").select("value").eq("key", "secret_mode").maybeSingle();
  const secretMode: SecretMode | null = sErr ? null : ((sRow?.value as SecretMode | undefined) ?? "global_unique");
  // Exemplaires possédés par l'admin (pour le tri par doublons)
  const owned: Record<string, number> = Object.fromEntries((mine ?? []).map((m) => [m.card_id as string, m.quantity as number]));
  const cards = (data ?? []) as Card[];
  const nextNumber = Math.max(0, ...cards.map((c) => c.card_number)) + 1;

  // Bibliothèque privée : URL signées (1 h), générées côté serveur pour l'admin uniquement.
  const { data: imgRows } = await supabase.from("admin_images").select("id, path, done").order("created_at", { ascending: false });
  const { data: signed } = imgRows?.length
    ? await supabase.storage.from("admin-images").createSignedUrls(imgRows.map((r) => r.path), 3600)
    : { data: [] };
  const images: AdminImage[] = (imgRows ?? []).flatMap((r, k) => {
    const url = signed?.[k]?.signedUrl;
    return url ? [{ id: r.id, path: r.path, url, done: r.done }] : [];
  });

  const { data: inv } = await supabase
    .from("invitations")
    .select("code, used_by, used_at, created_at, user:profiles!invitations_used_by_fkey(username)")
    .order("created_at", { ascending: false });
  const invites: Invite[] = (inv ?? []).map((i) => {
    const u = i.user as { username: string } | { username: string }[] | null;
    return { code: i.code, used_by: i.used_by, used_at: i.used_at, created_at: i.created_at,
      username: Array.isArray(u) ? (u[0]?.username ?? null) : (u?.username ?? null) };
  });

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold">Admin</h1>
      <InviteManager invites={invites} />
      <h2 className="mb-4 text-lg font-semibold">{t.admin.cards}</h2>
      <AdminCards cards={cards} nextNumber={nextNumber} images={images} owned={owned} weights={weights} secretMode={secretMode} />
    </main>
  );
}
