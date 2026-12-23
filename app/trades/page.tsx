import { redirect } from "next/navigation";
import TradeCenter, { type TradeOverview } from "@/components/TradeCenter";
import PageHeader from "@/components/PageHeader";
import { getSessionUserId, requireProfile } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n-server";

export default async function TradesPage() {
  const { supabase, userId } = await getSessionUserId();
  if (!userId) redirect("/login");

  const [{ profile }, t, { data, error }] = await Promise.all([
    requireProfile(),
    getT(),
    supabase.rpc("trade_overview"),
  ]);

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <PageHeader title={t.nav.trades} />
      {error || !data ? (
        <p className="rounded-xl border border-red-900 bg-red-950/40 px-4 py-3 text-sm text-red-300">
          {error?.code === "PGRST202" ? t.trades.err.sql : t.trades.err.unknown(error?.message ?? "?")}
        </p>
      ) : (
        <TradeCenter
          data={data as TradeOverview}
          coins={profile.coins}
          bonusPacks={profile.bonus_packs ?? 0}
          coinsEnabled={profile.coinsEnabled}
        />
      )}
    </main>
  );
}
