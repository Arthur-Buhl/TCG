import { notFound, redirect } from "next/navigation";
import AdminCards from "@/components/AdminCards";
import InviteManager, { type Invite } from "@/components/InviteManager";
import PageHeader from "@/components/PageHeader";
import { getSessionUserId, requireProfile } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n-server";
import type { AdminImage, AdminMessage, AdminPlayer, BoosterGrant, Card, CardProposal, CardProposalStatus, Rarity, SecretMode } from "@/lib/types";

export default async function AdminPage() {
  const { supabase, userId } = await getSessionUserId();
  if (!userId) redirect("/login");

  const [
    { profile },
    t,
    { data },
    { data: mine },
    { data: w, error: wErr },
    { data: sRow, error: sErr },
    { data: imgRows },
    { data: inv },
    playersRes,
    grantsRes,
    messagesRes,
    proposalsRes,
  ] = await Promise.all([
    requireProfile(),
    getT(),
    supabase.from("cards").select("id, card_number, name, rarity, image_url, source_image_id").order("card_number"),
    supabase.from("user_cards").select("card_id, quantity"),
    // Poids de drop (null si drop_rates.sql n'a pas encore été exécuté)
    supabase.from("rarity_weights").select("rarity, weight"),
    supabase.from("app_settings").select("value").eq("key", "secret_mode").maybeSingle(),
    supabase.from("admin_images").select("id, path, done").order("created_at", { ascending: false }),
    supabase
      .from("invitations")
      .select("code, used_by, used_at, created_at, user:profiles!invitations_used_by_fkey(username)")
      .order("created_at", { ascending: false }),
    supabase.from("profiles").select("id, username, bonus_packs").eq("is_admin", false).order("username"),
    supabase.from("booster_grants").select("id, to_username, granted_by_username, amount, created_at")
      .order("created_at", { ascending: false }).limit(30),
    supabase.from("admin_messages").select("id, sender_id, sender_username, content, is_read, created_at")
      .order("created_at", { ascending: false }).limit(100),
    supabase.from("card_proposals")
      .select("id, user_id, proposer_username, name, rarity, note, image_path, status, review_note, reviewed_by_username, reviewed_at, created_card_id, created_card_number, created_card_image_url, created_at")
      .order("created_at", { ascending: false }).limit(100),
  ]);
  if (!profile.is_admin) notFound();

  let players: AdminPlayer[] = [];
  if (!playersRes.error && playersRes.data) {
    players = playersRes.data as AdminPlayer[];
  } else {
    const { data: fallbackPlayers } = await supabase
      .from("profiles")
      .select("id, username")
      .eq("is_admin", false)
      .order("username");
    players = (fallbackPlayers ?? []).map((p) => ({ id: p.id, username: p.username, bonus_packs: 0 }));
  }
  const grants = grantsRes.error ? null : ((grantsRes.data ?? []) as BoosterGrant[]);
  const messages = messagesRes.error ? null : ((messagesRes.data ?? []) as AdminMessage[]);

  let proposals: CardProposal[] | null = null;
  if (!proposalsRes.error && proposalsRes.data) {
    const pendingPaths = proposalsRes.data
      .filter((r) => r.status === "pending" && typeof r.image_path === "string" && r.image_path.length > 0)
      .map((r) => r.image_path as string);
    const signedMap = new Map<string, string>();
    if (pendingPaths.length > 0) {
      const { data: signed } = await supabase.storage
        .from("card-proposals")
        .createSignedUrls(pendingPaths, 3600);
      pendingPaths.forEach((p, i) => {
        const url = signed?.[i]?.signedUrl;
        if (url) signedMap.set(p, url);
      });
    }
    proposals = proposalsRes.data.map((r) => {
      const status = r.status as CardProposalStatus;
      const imagePath = (r.image_path as string | null) ?? null;
      const createdImageUrl = (r.created_card_image_url as string | null) ?? null;
      const image_url =
        status === "pending"
          ? (imagePath ? (signedMap.get(imagePath) ?? null) : null)
          : status === "approved"
            ? createdImageUrl
            : null;
      return {
        id: r.id as string,
        user_id: (r.user_id as string | null) ?? null,
        proposer_username: r.proposer_username as string,
        name: r.name as string,
        rarity: r.rarity as Rarity,
        note: (r.note as string) ?? "",
        image_path: imagePath,
        image_url,
        status,
        review_note: (r.review_note as string) ?? "",
        reviewed_by_username: (r.reviewed_by_username as string | null) ?? null,
        reviewed_at: (r.reviewed_at as string | null) ?? null,
        created_card_id: (r.created_card_id as string | null) ?? null,
        created_card_number: (r.created_card_number as number | null) ?? null,
        created_card_image_url: createdImageUrl,
        created_at: r.created_at as string,
      };
    });
  }

  const weights = wErr ? null : (Object.fromEntries((w ?? []).map((x) => [x.rarity, x.weight])) as Record<Rarity, number>);
  const secretMode: SecretMode | null = sErr ? null : ((sRow?.value as SecretMode | undefined) ?? "global_unique");
  // Exemplaires possédés par l'admin (pour le tri par doublons)
  const owned: Record<string, number> = Object.fromEntries((mine ?? []).map((m) => [m.card_id as string, m.quantity as number]));
  const cards = (data ?? []) as Card[];
  const nextNumber = Math.max(0, ...cards.map((c) => c.card_number)) + 1;

  // Bibliothèque privée : les URL signées sont résolues à la demande côté client (et évitées si l'image est en cache).
  const images: AdminImage[] = (imgRows ?? []).map((r) => ({ id: r.id, path: r.path, done: r.done }));

  const invites: Invite[] = (inv ?? []).map((i) => {
    const u = i.user as { username: string } | { username: string }[] | null;
    return { code: i.code, used_by: i.used_by, used_at: i.used_at, created_at: i.created_at,
      username: Array.isArray(u) ? (u[0]?.username ?? null) : (u?.username ?? null) };
  });

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <PageHeader title={t.nav.admin} />
      <InviteManager invites={invites} />
      <h2 className="mb-4 text-lg font-semibold">{t.admin.cards}</h2>
      <AdminCards
        cards={cards}
        nextNumber={nextNumber}
        images={images}
        owned={owned}
        weights={weights}
        secretMode={secretMode}
        players={players}
        grants={grants}
        messages={messages}
        proposals={proposals}
      />
    </main>
  );
}
