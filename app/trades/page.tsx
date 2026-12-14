import TradeCenter, { type TradeOverview } from "@/components/TradeCenter";
import { requireProfile } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n-server";

export default async function TradesPage() {
  const [{ supabase }, t] = await Promise.all([requireProfile(), getT()]);
  const { data, error } = await supabase.rpc("trade_overview");

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <h1 className="mb-2 text-2xl font-bold">{t.trades.title}</h1>
      <p className="mb-6 max-w-2xl text-sm text-zinc-400">{t.trades.subtitle}</p>
      {error || !data ? (
        <p className="rounded-xl border border-red-900 bg-red-950/40 px-4 py-3 text-sm text-red-300">
          {error?.code === "PGRST202" ? t.trades.err.sql : t.trades.err.unknown(error?.message ?? "?")}
        </p>
      ) : (
        <TradeCenter data={data as TradeOverview} />
      )}
    </main>
  );
}
