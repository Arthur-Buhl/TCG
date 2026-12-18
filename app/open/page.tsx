import PackOpener from "@/components/PackOpener";
import { requireProfile } from "@/lib/supabase/server";

export default async function OpenPage() {
  const { profile } = await requireProfile();
  const lastAt = profile.is_admin ? null : profile.last_free_crate_at ? new Date(profile.last_free_crate_at).getTime() : null;
  const bonusPacks = profile.is_admin ? 0 : (profile.bonus_packs ?? 0);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <PackOpener initialLastAt={lastAt} initialBonusPacks={bonusPacks} unlimited={profile.is_admin} />
    </main>
  );
}
