"use client";

import { useCallback, useState } from "react";
import { motion } from "motion/react";
import { cardNo, type Slot } from "@/lib/types";
import TornPack from "./TornPack";
import Card from "../Card";
import CardInspector from "../CardInspector";
import { useT } from "../I18nProvider";

/** Étape 3 — toutes les cartes tirées côte à côte ; clic sur une carte = inspection comme dans la collection. */
export default function Recap({ slots, onAgain }: { slots: Slot[]; onAgain: () => void }) {
  const t = useT();
  const [open, setOpen] = useState<number | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const selected = open === null ? null : slots[open];

  return (
    <div className="flex flex-col items-center gap-8">
      <div className="flex items-center gap-4">
        <TornPack />
        <div>
          <h2 className="text-xl font-bold">{t.open.yourPull}</h2>
          <p className="text-xs text-zinc-500">{t.open.inspectHint}</p>
        </div>
      </div>
      <div className="grid w-full grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {slots.map((s, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}>
            <button type="button" onClick={() => setOpen(i)} aria-label={t.collection.inspect(s.card.name)}
              className="group relative block w-full text-left">
              <div className="transition-transform group-hover:-translate-y-1">
                <Card title={s.card.name} imageUrl={s.card.image_url} rarity={s.card.rarity} isHolo={s.is_holo} />
              </div>
              <div className="pointer-events-none absolute -right-1.5 -top-1.5 flex flex-col items-end gap-1">
                {s.is_new && (
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[0.65rem] font-bold text-zinc-950">{t.open.isNew}</span>
                )}
                {s.is_holo && (
                  <span className="rounded-full bg-gradient-to-r from-sky-300 via-fuchsia-300 to-amber-200 px-2 py-0.5 text-[0.65rem] font-bold text-zinc-950">
                    ✦ HOLO
                  </span>
                )}
              </div>
              <p className="mt-2 text-center text-xs text-zinc-400">
                <span className="font-mono">{cardNo(s.card.card_number)}</span> · {t.rarity[s.card.rarity]}
              </p>
            </button>
          </motion.div>
        ))}
      </div>
      <button type="button" onClick={onAgain} className="rounded-lg bg-amber-400 px-6 py-2 font-semibold text-zinc-950">
        {t.open.again}
      </button>

      {selected && (
        <CardInspector key={open} card={selected.card} holoQuantity={selected.is_holo ? 1 : undefined} startHolo={selected.is_holo} onClose={close} />
      )}
    </div>
  );
}
