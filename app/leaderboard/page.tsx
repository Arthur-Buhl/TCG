import Leaderboard, { type LeaderboardData } from "@/components/Leaderboard";
import { requireProfile } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n-server";

export default async function LeaderboardPage() {
  const [{ supabase, profile }, t] = await Promise.all([requireProfile(), getT()]);
  const { data, error } = await supabase.rpc("get_leaderboard");

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      {error || !data ? (
        <p className="rounded-xl border border-amber-900/60 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">
          {error?.code === "PGRST202" ? t.leaderboard.sql : t.trades.err.unknown(error?.message ?? "?")}
        </p>
      ) : (
        <Leaderboard data={data as LeaderboardData} currentUserId={profile.id} />
      )}
    </main>
  );
}
