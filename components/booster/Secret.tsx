"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import confetti from "canvas-confetti";
import { RARITY_LABEL, type Card as CardT } from "@/lib/types";
import InteractiveCard from "../InteractiveCard";

/**
 * Animation secrète (légendaire / unique) : écran noir, coffre qui vibre, faisceau, flash, la carte monte.
 * Cliquer n'importe où passe l'animation. L'unique a un silence plus long avant le flash.
 */
export default function Secret({ card, onDone }: { card: CardT; onDone: () => void }) {
  const reduce = useReducedMotion();
  const unique = card.rarity === "unique";
  const [phase, setPhase] = useState<"shake" | "flash" | "reveal">("shake");

  useEffect(() => {
    const t1 = setTimeout(() => setPhase("flash"), reduce ? 200 : unique ? 3600 : 2400);
    const t2 = setTimeout(() => {
      setPhase("reveal");
      confetti({ particleCount: unique ? 260 : 160, spread: 120, startVelocity: 48, origin: { y: 0.5 }, colors: unique ? ["#fff", "#f5c451", "#ef4444"] : ["#f5c451", "#fde68a", "#fff"], disableForReducedMotion: true });
    }, reduce ? 400 : unique ? 4000 : 2800);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [reduce, unique]);

  return (
    <motion.div role="dialog" aria-modal="true" aria-label="Carte exceptionnelle" onClick={onDone}
      className="fixed inset-0 z-50 grid cursor-pointer place-items-center overflow-hidden bg-black"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
      <button type="button" onClick={onDone} className="absolute right-4 top-4 z-10 text-sm text-zinc-500 hover:text-zinc-200">Passer ›</button>

      {/* Rayons qui tournent */}
      <motion.div aria-hidden className="absolute left-1/2 top-1/2 h-[220vmax] w-[220vmax] -translate-x-1/2 -translate-y-1/2"
        style={{ background: "repeating-conic-gradient(from 0deg, rgba(245,196,81,0.22) 0deg 6deg, transparent 6deg 18deg)",
          maskImage: "radial-gradient(circle, black 0, transparent 40%)", WebkitMaskImage: "radial-gradient(circle, black 0, transparent 40%)" }}
        animate={{ rotate: 360, opacity: phase === "shake" ? 0.3 : 1 }} transition={{ rotate: { duration: 24, repeat: Infinity, ease: "linear" }, opacity: { duration: 1.5 } }} />

      <AnimatePresence mode="wait">
        {phase !== "reveal" ? (
          <motion.div key="vault" className="relative grid h-56 w-56 place-items-center rounded-full border-4 border-amber-400 bg-gradient-to-br from-zinc-800 to-zinc-950"
            animate={phase === "shake"
              ? { x: reduce ? 0 : [0, -6, 6, -8, 8, -4, 4, 0], rotate: reduce ? 0 : [0, -1.5, 1.5, 0], boxShadow: ["0 0 20px #f5c45155", "0 0 80px #f5c451", "0 0 30px #f5c45177"] }
              : { scale: 1.6, opacity: 0, boxShadow: "0 0 200px #fff" }}
            transition={phase === "shake" ? { duration: 0.5, repeat: Infinity } : { duration: 0.4 }}
            exit={{ opacity: 0 }}>
            <div className="absolute inset-4 rounded-full border border-amber-400/40" />
            <span className="font-serif text-lg font-black tracking-[0.25em] text-amber-300">OMERTA</span>
            <span className="absolute -bottom-10 text-xs uppercase tracking-[0.3em] text-amber-300/70">{unique ? "Quelque chose d'unique…" : "Quelque chose approche…"}</span>
          </motion.div>
        ) : (
          <motion.div key="card" className="relative w-64 sm:w-72" initial={{ y: 120, scale: 0.6, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 120, damping: 14 }}
            onClick={(e) => e.stopPropagation()}>
            <InteractiveCard card={card} holo />
            <motion.p className="mt-5 text-center font-serif text-xl font-bold text-amber-300" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}>
              {RARITY_LABEL[card.rarity]} · {card.name}
            </motion.p>
            <button type="button" onClick={onDone} className="mx-auto mt-4 block rounded-lg bg-amber-400 px-6 py-2 font-semibold text-zinc-950">Continuer</button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Flash plein écran */}
      {phase === "flash" && <motion.div className="pointer-events-none absolute inset-0 bg-white" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0.8] }} transition={{ duration: 0.4 }} />}
    </motion.div>
  );
}
