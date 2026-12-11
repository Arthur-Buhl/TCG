import TradingCard from "@/components/TradingCard";
import { requireProfile } from "@/lib/supabase/server";
import { cardNo, type Card } from "@/lib/types";

type CardRow = Card & { discoverer: { username: string } | null };
type FeedRow = { id: number; created_at: string; profiles: { username: string } | null; cards: { card_number: number; name: string } | null };

export default async function CollectionPage() {
  const { supabase } = await requireProfile();

  const [{ data: cards }, { data: owned }, { data: feed }] = await Promise.all([
    supabase.from("cards").select("*, discoverer:profiles!cards_first_discovered_by_fkey(username)").order("card_number"),
    supabase.from("user_cards").select("card_id, quantity"),
    supabase.from("pulls_log").select("id, created_at, profiles(username), cards(card_number, name)")
      .order("created_at", { ascending: false }).limit(10),
  ]);

  const qty = new Map((owned ?? []).map((o) => [o.card_id as string, o.quantity as number]));
  const byNumber = new Map(((cards ?? []) as CardRow[]).map((c) => [c.card_number, c]));
  const count = [1, 2, 3].filter((n) => qty.has(byNumber.get(n)?.id ?? "")).length;
  const pct = Math.round((count / 3) * 100);

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">Cartodex</h1>
        {count === 3 && (
          <span className="rounded-full bg-amber-400 px-3 py-1 text-sm font-bold text-zinc-950">Collection complète ★</span>
        )}
      </div>

      <div className="mb-8">
        <div className="mb-1 flex justify-between text-sm text-zinc-400">
          <span>{count} / 3</span><span>{pct}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-valuenow={count} aria-valuemin={0} aria-valuemax={3}>
          <div className="h-full bg-amber-400 transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
        {[1, 2, 3].map((n) => {
          const c = byNumber.get(n);
          const q = c ? qty.get(c.id) : undefined;
          return q && c ? (
            <TradingCard key={n} name={c.name} cardNumber={n} flavorText={c.flavor_text} imageUrl={c.image_url}
              frameStyle={c.frame_style} quantity={q} firstDropBy={c.discoverer?.username} />
          ) : (
            <div key={n} className="flex aspect-[2.5/3.5] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 bg-zinc-900/40 text-zinc-500">
              <span className="text-6xl font-bold">?</span>
              <span className="font-mono">{cardNo(n)}</span>
              <span className="text-xs">0.1%</span>
            </div>
          );
        })}
      </div>

      <section className="mt-12">
        <h2 className="mb-3 text-lg font-semibold">Derniers exploits</h2>
        {feed?.length ? (
          <ul className="divide-y divide-zinc-800 rounded-xl border border-zinc-800">
            {(feed as unknown as FeedRow[]).map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span>
                  <b>{f.profiles?.username ?? "?"}</b> a tiré{" "}
                  <span className="text-amber-400">{f.cards ? `${cardNo(f.cards.card_number)} ${f.cards.name}` : "une Légendaire"}</span>
                </span>
                <time className="text-xs text-zinc-500" dateTime={f.created_at}>
                  {new Date(f.created_at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" })}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-zinc-500">Personne n&apos;a encore réussi l&apos;exploit.</p>
        )}
      </section>
    </main>
  );
}
