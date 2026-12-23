import { redirect } from "next/navigation";
import Leaderboard, { type LeaderboardData } from "@/components/Leaderboard";
import PageHeader from "@/components/PageHeader";
import { getSessionUserId, requireProfile } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n-server";

export default async function LeaderboardPage() {
  const { supabase, userId } = await getSessionUserId();
  if (!userId) redirect("/login");

  const [{ profile }, t, { data, error }] = await Promise.all([
    requireProfile(),
    getT(),
    supabase.rpc("get_leaderboard"),
  ]);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <PageHeader title={t.nav.leaderboard} />
      {error || !data ? (
        <p className="rounded-xl border border-amber-900/60 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">
          {error?.code === "PGRST202" ? t.leaderboard.sql : t.trades.err.unknown(error?.message ?? "?")}
        </p>
      ) : (
        <Leaderboard data={data as LeaderboardData} currentUserId={profile.id} isAdmin={!!profile.is_admin} />
      )}
    </main>
  );
}
