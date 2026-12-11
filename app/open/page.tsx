import PackOpener from "@/components/PackOpener";
import { requireProfile } from "@/lib/supabase/server";
import { COOLDOWN_MS } from "@/lib/types";

export default async function OpenPage() {
  const { profile } = await requireProfile();
  const nextAt = profile.last_free_crate_at ? new Date(profile.last_free_crate_at).getTime() + COOLDOWN_MS : 0;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="mb-1 text-2xl font-bold">Ouvrir un booster</h1>
      <p className="mb-8 text-sm text-zinc-400">5 cartes toutes les 1h30. 0,1 % par Légendaire et par carte.</p>
      <PackOpener initialNextAt={nextAt} />
    </main>
  );
}
