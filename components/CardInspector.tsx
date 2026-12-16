"use client";

import { useEffect, useRef, useState } from "react";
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

/** Fenêtre d'inspection d'une carte (collection, récapitulatif du booster) : carte inclinable, bascule « Normal / Holo ». */
export default function CardInspector({ card, holoQuantity: holoProp, quantity, discoverer, startHolo = false, onClose }: Props) {
  const showTab = holoProp !== undefined;
  const holoQuantity = holoProp ?? 0;
  const isSecret = card.rarity === "unique";
  const t = useT();
  const [showHolo, setShowHolo] = useState((startHolo && holoQuantity > 0) || isSecret);
  const backdropDown = useRef(false);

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

  const effectiveHolo = showHolo || isSecret;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.collection.inspecting(card.name)}
      onPointerDown={(e) => {
        e.stopPropagation();
        backdropDown.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        e.stopPropagation();
        const shouldClose = e.target === e.currentTarget && backdropDown.current;
        backdropDown.current = false;
        if (shouldClose) {
          e.preventDefault();
          onClose();
        }
      }}
      className="fixed inset-0 z-50 grid place-items-center overflow-hidden bg-black/85 p-4 backdrop-blur-sm"
    >
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          onClose();
        }}
        aria-label={t.collection.close}
        className="fixed right-4 top-4 z-[60] rounded-full border border-zinc-700/80 bg-zinc-900/90 px-3.5 py-2 text-sm font-medium text-zinc-200 shadow-lg backdrop-blur transition hover:border-zinc-500 hover:text-white"
      >
        ✕ {t.collection.close}
      </button>

      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-6"
      >
        <div className="relative w-[min(18rem,calc((100dvh-12rem)*0.75))] sm:w-80">
          <div className="relative z-0">
            <InteractiveCard card={card} holo={effectiveHolo} />
          </div>

          <div className="mt-4 space-y-1 text-center text-sm">
            <p className="font-semibold">{card.name}</p>
            <p className="font-mono text-xs text-zinc-400">
              {cardNo(card.card_number)} · {t.rarity[card.rarity]}
              {quantity !== undefined && quantity > 1 && ` · +${quantity - 1}`}
            </p>
            {discoverer && <p className="text-xs text-zinc-500">{t.collection.firstDrop} : {discoverer}</p>}
          </div>
        </div>

        {showTab && (
          <div className="flex flex-row gap-1.5 rounded-2xl border border-white/15 bg-zinc-900/80 p-1.5 shadow-2xl backdrop-blur-md sm:flex-col">
            {isSecret ? (
              <span className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-br from-amber-200 via-yellow-100 to-amber-300 px-3.5 py-2 text-xs font-bold text-zinc-950 shadow-[0_0_20px_rgba(253,224,71,0.4)]">
                ✦ Holo
              </span>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setShowHolo(false)}
                  aria-pressed={!showHolo}
                  className={`rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                    !showHolo
                      ? "bg-white/15 text-white shadow-inner"
                      : "text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
                  }`}
                >
                  Normal
                </button>

                {holoQuantity > 0 ? (
                  <button
                    type="button"
                    onClick={() => setShowHolo(true)}
                    aria-pressed={showHolo}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                      showHolo
                        ? "bg-gradient-to-br from-cyan-300 via-fuchsia-300 to-amber-200 text-zinc-950 shadow-[0_0_22px_rgba(217,70,239,0.45)]"
                        : "border border-fuchsia-300/25 text-fuchsia-200 hover:bg-white/10"
                    }`}
                  >
                    <span>✦ Holo</span>
                    {holoQuantity > 1 && (
                      <span className={`rounded-md px-1.5 py-0.5 text-[10px] leading-none ${showHolo ? "bg-black/20 text-zinc-950" : "bg-white/10 text-fuchsia-100"}`}>
                        ×{holoQuantity}
                      </span>
                    )}
                  </button>
                ) : (
                  <span
                    aria-disabled="true"
                    title={t.collection.holoLocked}
                    className="inline-flex cursor-not-allowed items-center justify-center gap-1.5 rounded-xl border border-dashed border-zinc-700/80 bg-zinc-950/60 px-3.5 py-2 text-xs text-zinc-500"
                  >
                    🔒 Holo
                  </span>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
