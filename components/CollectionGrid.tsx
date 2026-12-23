"use client";

import { useCallback, useState } from "react";
import { cardNo, PUBLIC_RARITIES, RARITIES, type Card as CardT, type Rarity } from "@/lib/types";
import { sortCards, type SortKey } from "@/lib/sortCards";
import SortSelect from "./SortSelect";
import Card from "./Card";
import CardInspector from "./CardInspector";
import SellCard from "./SellCard";
import { useT } from "./I18nProvider";

export type CollectionEntry = {
  card: CardT;
  discoverer: string | null;
  quantity: number;
  holoQuantity: number;
};

/** Grille de la collection ; clic sur une carte possédée = fenêtre d'inspection (avec vente à l'unité si `canSell`). */
export default function CollectionGrid({ entries, canSell = false }: { entries: CollectionEntry[]; canSell?: boolean }) {
  const t = useT();
  const [openId, setOpenId] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>("number");
  const [reversed, setReversed] = useState(false);
  const [rarity, setRarity] = useState<Rarity | "">("");
  const hasSecret = entries.some((e) => e.card.rarity === "unique");
  const activeRarity = rarity === "unique" && !hasSecret ? "" : rarity;
  const sorted = sortCards(
    entries.filter((e) => !activeRarity || e.card.rarity === activeRarity),
    sort,
    (e) => e.card,
    (e) => e.quantity - 1,
    reversed,
  );
  const selected = entries.find((e) => e.card.id === openId && e.quantity > 0);
  const close = useCallback(() => setOpenId(null), []);

  return (
    <>
      <SortSelect
        value={sort}
        onChange={(k) => { setSort(k); setReversed(false); }}
        reversed={reversed}
        onToggleDir={() => setReversed((r) => !r)}
        rarity={activeRarity}
        onRarity={setRarity}
        rarities={hasSecret ? RARITIES : PUBLIC_RARITIES}
        count={sorted.length}
        className="mb-4"
      />
      <div className="grid grid-cols-2 items-start gap-6 sm:grid-cols-3 lg:grid-cols-4">
        {sorted.map(({ card: c, quantity, holoQuantity }) =>
          quantity > 0 ? (
            <button key={c.id} type="button" onClick={() => setOpenId(c.id)} aria-label={t.collection.inspect(c.name)}
              className="group flex w-full flex-col text-left">
              <div className="w-full transition-transform duration-200 group-hover:-translate-y-1">
                <Card title={c.name} imageUrl={c.image_url} rarity={c.rarity} isHolo={holoQuantity > 0} staticVfx />
              </div>
              <div className="mt-2 flex h-5 w-full items-center justify-between gap-1.5 text-xs text-zinc-400 sm:text-[13px]">
                <span className="min-w-0 truncate font-mono">{cardNo(c.card_number)} · {t.rarity[c.rarity]}</span>
                <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
                  {holoQuantity > 0 && (
                    <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-gradient-to-r from-sky-300 via-fuchsia-300 to-amber-200 px-2 py-0.5 text-[0.65rem] font-bold leading-none text-zinc-950">
                      ✦ HOLO
                    </span>
                  )}
                  {quantity > 1 && <span className="font-bold tabular-nums text-amber-400">+{quantity - 1}</span>}
                </span>
              </div>
            </button>
          ) : (
            <div key={c.id} className="flex w-full flex-col">
              <div className="slot-empty flex aspect-[3/4] w-full flex-col items-center justify-center gap-1.5 text-zinc-500">
                <span className="font-serif text-3xl font-semibold tabular-nums">{cardNo(c.card_number)}</span>
                <span className="text-sm">{t.rarity[c.rarity]}</span>
              </div>
              <div aria-hidden className="mt-2 h-5" />
            </div>
          ),
        )}
      </div>

      {selected && (
        <CardInspector key={selected.card.id} card={selected.card} holoQuantity={selected.holoQuantity}
          quantity={selected.quantity} discoverer={selected.discoverer} onClose={close}>
          {canSell && <SellCard card={selected.card} quantity={selected.quantity} holoQuantity={selected.holoQuantity} />}
        </CardInspector>
      )}
    </>
  );
}
