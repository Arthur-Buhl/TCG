"use client";

import { useCallback, useState } from "react";
import { cardNo, RARITY_RANK, type Card as CardT } from "@/lib/types";
import Card from "./Card";
import CardInspector from "./CardInspector";
import { useT } from "./I18nProvider";

export type CollectionEntry = {
  card: CardT;
  discoverer: string | null;
  quantity: number;
  holoQuantity: number;
};

/** Grille de la collection ; clic sur une carte possédée = fenêtre d'inspection. */
export default function CollectionGrid({ entries }: { entries: CollectionEntry[] }) {
  const t = useT();
  const [openId, setOpenId] = useState<string | null>(null);
  const [sort, setSort] = useState<"number" | "rarity">("number");
  const sorted = sort === "number" ? entries
    : [...entries].sort((a, b) => RARITY_RANK[a.card.rarity] - RARITY_RANK[b.card.rarity] || a.card.card_number - b.card.card_number);
  const selected = entries.find((e) => e.card.id === openId && e.quantity > 0);
  const close = useCallback(() => setOpenId(null), []);

  return (
    <>
      <label className="mb-4 flex items-center gap-2 text-sm text-zinc-400">
        {t.collection.sortBy}
        <select value={sort} onChange={(e) => setSort(e.target.value as "number" | "rarity")}
          className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-200">
          <option value="number">{t.collection.sortNumber}</option>
          <option value="rarity">{t.collection.sortRarity}</option>
        </select>
      </label>
      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
        {sorted.map(({ card: c, quantity, holoQuantity }) =>
          quantity > 0 ? (
            <button key={c.id} type="button" onClick={() => setOpenId(c.id)} aria-label={t.collection.inspect(c.name)}
              className="group text-left">
              <div className="transition-transform group-hover:-translate-y-1">
                <Card title={c.name} imageUrl={c.image_url} rarity={c.rarity} isHolo={holoQuantity > 0} />
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 text-sm text-zinc-400">
                <span className="font-mono">{cardNo(c.card_number)} · {t.rarity[c.rarity]}</span>
                <span className="flex items-center gap-1.5">
                  {holoQuantity > 0 && (
                    <span className="rounded-full bg-gradient-to-r from-sky-300 via-fuchsia-300 to-amber-200 px-2 py-0.5 text-[0.65rem] font-bold text-zinc-950">
                      ✦ HOLO
                    </span>
                  )}
                  {quantity > 1 && <span className="font-bold text-amber-400">x{quantity}</span>}
                </span>
              </div>
            </button>
          ) : (
            <div key={c.id} className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 bg-zinc-900/40 text-zinc-500">
              <span className="text-6xl font-bold">?</span>
              <span className="font-mono">{cardNo(c.card_number)}</span>
              <span className="text-xs">{t.rarity[c.rarity]}</span>
            </div>
          ),
        )}
      </div>

      {selected && (
        <CardInspector key={selected.card.id} card={selected.card} holoQuantity={selected.holoQuantity}
          quantity={selected.quantity} discoverer={selected.discoverer} onClose={close} />
      )}
    </>
  );
}
