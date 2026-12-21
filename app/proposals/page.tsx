import CardProposals from "@/components/CardProposals";
import { requireProfile } from "@/lib/supabase/server";
import type { CardProposal, CardProposalStatus, Rarity } from "@/lib/types";

export default async function ProposalsPage() {
  const { supabase, profile } = await requireProfile();

  const { data, error } = await supabase
    .from("card_proposals")
    .select(
      "id, user_id, proposer_username, name, rarity, note, image_path, status, review_note, reviewed_by_username, reviewed_at, created_card_id, created_card_number, created_card_image_url, created_at",
    )
    .eq("user_id", profile.id)
    .order("created_at", { ascending: false })
    .limit(50);

  let proposals: CardProposal[] | null = null;
  if (!error && data) {
    const pendingPaths = data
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

    proposals = data.map((r) => {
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

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <CardProposals
        proposals={proposals}
        userId={profile.id}
        isAdmin={!!profile.is_admin}
      />
    </main>
  );
}
