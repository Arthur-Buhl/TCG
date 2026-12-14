"use client";

import { motion } from "motion/react";
import { cardNo, RARITY_LABEL, type Slot } from "@/lib/types";
import { TornPack } from "./BoosterPack";
import InteractiveCard from "../InteractiveCard";

/** Étape 3 — toutes les cartes tirées côte à côte. */
export default function Recap({ slots, onAgain }: { slots: Slot[]; onAgain: () => void }) {
  return (
    <div className="flex flex-col items-center gap-8">
      <div className="flex items-center gap-4">
        <TornPack />
        <h2 className="text-xl font-bold">Ton tirage</h2>
      </div>
      <div className="grid w-full grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {slots.map((s, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}>
            <div className="relative">
              <InteractiveCard card={s.card} holo={s.is_holo} />
              <div className="absolute -right-1.5 -top-1.5 flex flex-col items-end gap-1">
                {s.is_new && (
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[0.65rem] font-bold text-zinc-950">NOUVEAU</span>
                )}
                {s.is_holo && (
                  <span className="rounded-full bg-gradient-to-r from-sky-300 via-fuchsia-300 to-amber-200 px-2 py-0.5 text-[0.65rem] font-bold text-zinc-950">
                    ✦ HOLO
                  </span>
                )}
              </div>
            </div>
            <p className="mt-2 text-center text-xs text-zinc-400">
              <span className="font-mono">{cardNo(s.card.card_number)}</span> · {RARITY_LABEL[s.card.rarity]}
            </p>
          </motion.div>
        ))}
      </div>
      <button type="button" onClick={onAgain} className="rounded-lg bg-amber-400 px-6 py-2 font-semibold text-zinc-950">
        Ouvrir un autre booster
      </button>
    </div>
  );
}
