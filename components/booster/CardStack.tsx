"use client";

import { useCallback, useEffect, useState } from "react";
import confetti from "canvas-confetti";
import { AnimatePresence, motion } from "motion/react";
import { RARITY_LABEL, type Slot } from "@/lib/types";
import InteractiveCard from "../InteractiveCard";

const SWIPE_DISTANCE = 110;
const SWIPE_VELOCITY = 500;

/** Étape 2 — pile de cartes : on éjecte la carte du dessus (swipe ou boutons) pour révéler la suivante. */
export default function CardStack({ slots, onDone }: { slots: Slot[]; onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);

  const advance = useCallback((d: number) => {
    setDir(d);
    setIndex((i) => i + 1);
  }, []);

  useEffect(() => {
    if (index >= slots.length) onDone();
  }, [index, slots.length, onDone]);

  // Confettis uniquement quand une carte holo apparaît sur le dessus de la pile
  useEffect(() => {
    const s = slots[index];
    if (s?.is_holo) {
      confetti({ particleCount: 120, spread: 80, origin: { y: 0.55 }, colors: ["#7dd3fc", "#f0abfc", "#fde68a", "#ffffff"] });
    }
  }, [index, slots]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); advance(1); }
      if (e.key === "ArrowLeft") advance(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [advance]);

  const visible = slots.map((s, i) => ({ s, i })).filter(({ i }) => i >= index && i < index + 4).reverse();
  const current = slots[index];

  return (
    <div className="flex flex-col items-center gap-6">
      <p className="text-sm text-zinc-400">
        Carte {Math.min(index + 1, slots.length)} / {slots.length} · fais glisser la carte pour la révéler
      </p>

      <div className="relative aspect-[3/4] w-64 sm:w-72">
        <AnimatePresence custom={dir}>
          {visible.map(({ s, i }) => (
            <StackCard key={i} slot={s} depth={i - index} dir={dir} onSwipe={advance} />
          ))}
        </AnimatePresence>
      </div>

      <div className="h-10 text-center">
        {current && (
          <p className="text-sm">
            <span className="font-semibold text-amber-300">{RARITY_LABEL[current.card.rarity]}</span>
            {current.is_holo && <span className="font-semibold text-sky-300"> · ✦ Holo</span>}
            <span className="text-zinc-400"> — {current.card.name}</span>
          </p>
        )}
      </div>

      <button type="button" onClick={() => advance(1)}
        className="rounded-lg border border-zinc-700 px-5 py-2 text-sm hover:bg-zinc-900">
        {index >= slots.length - 1 ? "Voir le récapitulatif" : "Carte suivante →"}
      </button>
    </div>
  );
}

function StackCard({ slot, depth, dir, onSwipe }: {
  slot: Slot; depth: number; dir: number; onSwipe: (d: number) => void;
}) {
  const isTop = depth === 0;

  return (
    <motion.div
      className="absolute inset-0"
      style={{ zIndex: 10 - depth, touchAction: "pan-y" }}
      initial={{ opacity: 0, y: 40, scale: 0.9 }}
      animate={{ opacity: depth > 2 ? 0 : 1, y: depth * 14, scale: 1 - depth * 0.05 }}
      variants={{ exit: (d: number) => ({ x: d * 520, rotate: d * 18, opacity: 0, transition: { duration: 0.35 } }) }}
      exit="exit"
      custom={dir}
      transition={{ type: "spring", stiffness: 260, damping: 26 }}
      drag={isTop ? "x" : false}
      dragSnapToOrigin
      dragElastic={0.9}
      whileDrag={{ cursor: "grabbing", rotate: 0 }}
      onDragEnd={(_, info) => {
        if (Math.abs(info.offset.x) > SWIPE_DISTANCE || Math.abs(info.velocity.x) > SWIPE_VELOCITY) {
          onSwipe(info.offset.x >= 0 ? 1 : -1);
        }
      }}
    >
      <div className={`relative h-full w-full ${isTop ? "cursor-grab" : ""}`}>
        <InteractiveCard card={slot.card} holo={slot.is_holo} tilt={isTop} />

        <div className="absolute -right-2 -top-2 z-20 flex flex-col items-end gap-1">
          {slot.is_new && (
            <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-bold text-zinc-950 shadow">NOUVEAU</span>
          )}
          {slot.is_holo && (
            <span className="rounded-full bg-gradient-to-r from-sky-300 via-fuchsia-300 to-amber-200 px-2.5 py-0.5 text-xs font-bold text-zinc-950 shadow">
              ✦ HOLO
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
}
