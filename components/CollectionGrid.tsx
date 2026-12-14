"use client";

import { useEffect, useState } from "react";
import { cardNo, RARITY_LABEL, RARITY_RANK, type Card as CardT } from "@/lib/types";
import Card from "./Card";
import InteractiveCard from "./InteractiveCard";

export type CollectionEntry = {
  card: CardT;
  discoverer: string | null;
  quantity: number;
  holoQuantity: number;
};

/** Grille de la collection + fenêtre d'inspection (carte inclinable, bascule « version holo »). */
export default function CollectionGrid({ entries }: { entries: CollectionEntry[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [showHolo, setShowHolo] = useState(false);
  const [sort, setSort] = useState<"number" | "rarity">("number");
  const sorted = sort === "number" ? entries
    : [...entries].sort((a, b) => RARITY_RANK[a.card.rarity] - RARITY_RANK[b.card.rarity] || a.card.card_number - b.card.card_number);
  const selected = entries.find((e) => e.card.id === openId && e.quantity > 0);

  function inspect(id: string) {
    setOpenId(id);
    setShowHolo(false);
  }

  useEffect(() => {
    if (!openId) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpenId(null); };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [openId]);

  return (
    <>
      <label className="mb-4 flex items-center gap-2 text-sm text-zinc-400">
        Trier par
        <select value={sort} onChange={(e) => setSort(e.target.value as "number" | "rarity")}
          className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-200">
          <option value="number">Numéro</option>
          <option value="rarity">Rareté</option>
        </select>
      </label>
      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
        {sorted.map(({ card: c, quantity, holoQuantity }) =>
          quantity > 0 ? (
            <button key={c.id} type="button" onClick={() => inspect(c.id)} aria-label={`Inspecter ${c.name}`}
              className="group text-left">
              <div className="transition-transform group-hover:-translate-y-1">
                <Card title={c.name} imageUrl={c.image_url} rarity={c.rarity} isHolo={holoQuantity > 0} />
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 text-sm text-zinc-400">
                <span className="font-mono">{cardNo(c.card_number)} · {RARITY_LABEL[c.rarity]}</span>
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
              <span className="text-xs">{RARITY_LABEL[c.rarity]}</span>
            </div>
          ),
        )}
      </div>

      {selected && (
        <div role="dialog" aria-modal="true" aria-label={`Inspection de ${selected.card.name}`}
          onClick={() => setOpenId(null)}
          className="fixed inset-0 z-50 grid place-items-center overflow-hidden bg-black/85 p-4 backdrop-blur-sm">
          <div onClick={(e) => e.stopPropagation()} className="relative w-72 sm:w-80">
            <button type="button" onClick={() => setOpenId(null)} aria-label="Fermer"
              className="absolute -top-2 right-0 z-10 -translate-y-full rounded-full px-3 py-1 text-sm text-zinc-300 hover:text-white">
              ✕ Fermer
            </button>

            {/* Encoche « version holo » : active si débloquée, vide sinon */}
            <div className="mb-[-1px] flex justify-end pr-4">
              {selected.holoQuantity > 0 ? (
                <button type="button" onClick={() => setShowHolo((v) => !v)} aria-pressed={showHolo}
                  className={`rounded-t-lg border border-b-0 px-3 py-1.5 text-xs font-bold transition ${
                    showHolo
                      ? "border-transparent bg-gradient-to-r from-sky-300 via-fuchsia-300 to-amber-200 text-zinc-950"
                      : "border-sky-300/60 bg-zinc-900 text-sky-200 hover:bg-zinc-800"
                  }`}>
                  ✦ Version holo{selected.holoQuantity > 1 ? ` (x${selected.holoQuantity})` : ""}
                </button>
              ) : (
                <span aria-disabled="true" title="Pas encore débloquée : tire cette carte en version holo dans un booster"
                  className="cursor-not-allowed rounded-t-lg border border-b-0 border-dashed border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-600">
                  🔒 Version holo
                </span>
              )}
            </div>

            <InteractiveCard card={selected.card} holo={showHolo} />

            <div className="mt-4 space-y-1 text-center text-sm">
              <p className="font-semibold">{selected.card.name}</p>
              <p className="font-mono text-xs text-zinc-400">
                {cardNo(selected.card.card_number)} · {RARITY_LABEL[selected.card.rarity]} · x{selected.quantity}
              </p>
              {selected.discoverer && <p className="text-xs text-zinc-500">First Drop : {selected.discoverer}</p>}
              {selected.holoQuantity === 0 && (
                <p className="pt-1 text-xs text-zinc-600">Version holo non débloquée.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
