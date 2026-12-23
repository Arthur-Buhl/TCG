import { redirect } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import CollectionGrid, { type CollectionEntry } from "@/components/CollectionGrid";
import SellDuplicates from "@/components/SellDuplicates";
import { getSessionUserId, requireProfile } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n-server";
import { cardNo, type Card as CardT } from "@/lib/types";

type CardRow = CardT & { discoverer: { username: string } | null };
type FeedRow = { id: number; created_at: string; is_holo: boolean; profiles: { username: string } | null; cards: { card_number: number; name: string } | null };

export default async function CollectionPage() {
  const { supabase, userId } = await getSessionUserId();
  if (!userId) redirect("/login");

  const [{ profile }, t, { data: cards }, { data: owned }, { data: feed }] = await Promise.all([
    requireProfile(),
    getT(),
    supabase.from("cards").select("id, card_number, name, rarity, image_url, first_discovered_by, discoverer:profiles!cards_first_discovered_by_fkey(username)").order("card_number"),
    supabase.from("user_cards").select("card_id, quantity, holo_quantity"),
    supabase.from("pulls_log").select("id, created_at, is_holo, profiles(username), cards(card_number, name)")
      .order("created_at", { ascending: false }).limit(10),
  ]);

  const qty = new Map((owned ?? []).map((o) => [o.card_id as string, o.quantity as number]));
  const holo = new Map((owned ?? []).map((o) => [o.card_id as string, (o.holo_quantity ?? 0) as number]));
  const all = (cards ?? []) as unknown as CardRow[];
  // Les cartes Secrètes (`unique`) n'existent dans la collection normale qu'une fois débloquées dans un pack
  const visible = all.filter((c) => c.rarity !== "unique" || (qty.get(c.id) ?? 0) > 0);
  const total = visible.length;
  const count = visible.filter((c) => (qty.get(c.id) ?? 0) > 0).length;
  const entries: CollectionEntry[] = visible.map((c) => ({
    card: c,
    discoverer: c.discoverer?.username ?? null,
    quantity: qty.get(c.id) ?? 0,
    holoQuantity: holo.get(c.id) ?? 0,
  }));
  const pct = total ? Math.round((count / total) * 100) : 0;

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <PageHeader title={t.nav.collection}>
        <div className="text-right">
          <p className="font-serif text-4xl font-semibold leading-none tabular-nums text-amber-300">{pct}%</p>
          <p className="mt-1.5 text-sm tabular-nums text-zinc-400">
            {total > 0 && count === total ? t.collection.complete : `${count} / ${total}`}
          </p>
        </div>
      </PageHeader>
      {/* Remonte sur le filet de l'en-tête : la progression en tient lieu */}
      <div className="relative -mt-[calc(2rem+2px)] mb-6 h-1 overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-label={t.nav.collection}
        aria-valuenow={count} aria-valuemin={0} aria-valuemax={total}>
        <div className="h-full bg-amber-400 transition-all" style={{ width: `${pct}%` }} />
      </div>

      <SellDuplicates entries={entries} coins={profile.coins} coinsEnabled={profile.coinsEnabled} />

      <CollectionGrid entries={entries} canSell={profile.coinsEnabled} />

      {!!feed?.length && (
        <section className="mt-12">
          <h2 className="mb-2 text-xl font-semibold">{t.collection.feedTitle}</h2>
          <ul className="divide-y divide-zinc-800 border-y border-zinc-800">
            {(feed as unknown as FeedRow[]).map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <span>
                  <b>{f.profiles?.username ?? "?"}</b> {t.collection.pulled}{" "}
                  <span className="text-amber-400">{f.cards ? `${cardNo(f.cards.card_number)} ${f.cards.name}` : t.collection.aLegendary}</span>{f.is_holo && <span className="text-sky-300"> ✦ holo</span>}
                </span>
                <time className="text-xs text-zinc-500" dateTime={f.created_at}>
                  {new Date(f.created_at).toLocaleString(t.locale, { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" })}
                </time>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
