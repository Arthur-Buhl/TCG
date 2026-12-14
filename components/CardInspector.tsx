"use client";

import { useEffect, useState } from "react";
import { cardNo, type Card as CardT } from "@/lib/types";
import InteractiveCard from "./InteractiveCard";
import { useT } from "./I18nProvider";

type Props = {
  card: CardT;
  /** Nombre d'exemplaires holo possédés (0 = version holo verrouillée, absent = encoche masquée). */
  holoQuantity?: number;
  /** Nombre d'exemplaires possédés (masqué si absent). */
  quantity?: number;
  discoverer?: string | null;
  /** Ouvrir directement sur la version holo. */
  startHolo?: boolean;
  onClose: () => void;
};

/** Fenêtre d'inspection d'une carte (collection, récapitulatif du booster) : carte inclinable, bascule « version holo ». */
export default function CardInspector({ card, holoQuantity: holoProp, quantity, discoverer, startHolo = false, onClose }: Props) {
  const showTab = holoProp !== undefined;
  const holoQuantity = holoProp ?? 0;
  const t = useT();
  const [showHolo, setShowHolo] = useState(startHolo && holoQuantity > 0);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div role="dialog" aria-modal="true" aria-label={t.collection.inspecting(card.name)}
      onClick={onClose}
      className="fixed inset-0 z-50 grid place-items-center overflow-hidden bg-black/85 p-4 backdrop-blur-sm">
      <div onClick={(e) => e.stopPropagation()} className="relative w-[min(18rem,calc((100dvh-12rem)*0.75))] sm:w-80">
        <button type="button" onClick={onClose} aria-label={t.collection.close}
          className="absolute -top-2 right-0 z-10 -translate-y-full rounded-full px-3 py-1 text-sm text-zinc-300 hover:text-white">
          ✕ {t.collection.close}
        </button>

        {/* Encoche « version holo » : active si débloquée, vide sinon */}
        <div className="mb-[-1px] flex min-h-[29px] justify-end pr-4">
          {!showTab ? null : holoQuantity > 0 ? (
            <button type="button" onClick={() => setShowHolo((v) => !v)} aria-pressed={showHolo}
              className={`rounded-t-lg border border-b-0 px-3 py-1.5 text-xs font-bold transition ${
                showHolo
                  ? "border-transparent bg-gradient-to-r from-sky-300 via-fuchsia-300 to-amber-200 text-zinc-950"
                  : "border-sky-300/60 bg-zinc-900 text-sky-200 hover:bg-zinc-800"
              }`}>
              ✦ {t.collection.holoVersion}{holoQuantity > 1 ? ` (x${holoQuantity})` : ""}
            </button>
          ) : (
            <span aria-disabled="true" title={t.collection.holoLocked}
              className="cursor-not-allowed rounded-t-lg border border-b-0 border-dashed border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-600">
              🔒 {t.collection.holoVersion}
            </span>
          )}
        </div>

        <InteractiveCard card={card} holo={showHolo} />

        <div className="mt-4 space-y-1 text-center text-sm">
          <p className="font-semibold">{card.name}</p>
          <p className="font-mono text-xs text-zinc-400">
            {cardNo(card.card_number)} · {t.rarity[card.rarity]}{quantity !== undefined && quantity > 1 && ` · +${quantity - 1}`}
          </p>
          {discoverer && <p className="text-xs text-zinc-500">{t.collection.firstDrop} : {discoverer}</p>}
          {showTab && holoQuantity === 0 && <p className="pt-1 text-xs text-zinc-600">{t.collection.holoNotUnlocked}</p>}
        </div>
      </div>
    </div>
  );
}
