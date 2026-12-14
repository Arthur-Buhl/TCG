"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import type { Rarity } from "@/lib/types";
import type { BoosterScene } from "@/lib/boosterScene";
import { sfxPop, sfxScrub, sfxTear, unlockAudio } from "@/lib/sfx";
import { useT } from "../I18nProvider";

type Props = {
  disabled: boolean;
  /** Lance l'ouverture côté serveur ; renvoie la meilleure rareté du tirage, ou null si elle a échoué (le paquet se recolle). */
  onTear: () => Promise<Rarity | null>;
  /** Appelé une fois la bande envolée et la lumière sortie. */
  onTorn: (best: Rarity) => void;
};

/**
 * Étape 1 : booster 3D en aluminium (three.js, chargé à la demande, voir lib/boosterScene.ts).
 * Clic ou glissé horizontal sur le paquet : la bande du haut se décolle, s'envole, la lumière sort.
 */
export default function BoosterPack({ disabled, onTear, onTorn }: Props) {
  const reduce = useReducedMotion() ?? false;
  const t = useT();
  const label = t.open.packLabel;
  const host = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<BoosterScene | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [flash, setFlash] = useState(0);
  const [busy, setBusy] = useState(false);

  // Appelé par la scène (créée une seule fois) : toujours avec les props à jour
  const commit = useEffectEvent(async (progress: number) => {
    const scene = sceneRef.current;
    if (!scene) return;
    sfxTear(1 - progress);
    setBusy(true);
    const rarity = await onTear();
    if (!rarity) {
      scene.reseal();
      setBusy(false);
      return;
    }
    sfxPop();
    await scene.finish();
    setFlash((n) => n + 1);
    await new Promise((r) => setTimeout(r, reduce ? 50 : 220));
    onTorn(rarity);
  });

  useEffect(() => {
    let cancelled = false;
    let scene: BoosterScene | null = null;
    import("@/lib/boosterScene").then(({ createBoosterScene }) => {
      if (cancelled || !host.current) return;
      scene = createBoosterScene(host.current, { reduce, label, onCommit: (p) => { commit(p); }, onScrub: sfxScrub });
      sceneRef.current = scene;
      setLoaded(true);
    });
    return () => {
      cancelled = true;
      scene?.dispose();
      sceneRef.current = null;
    };
  }, [reduce, label]);

  useEffect(() => {
    sceneRef.current?.setEnabled(!disabled && !busy);
  }, [disabled, busy, loaded]);

  return (
    // Déborde un peu de la zone de carte (3:4) pour laisser de l'air à la bande qui s'envole.
    // Sur PC, le canvas (donc le paquet) est 25 % plus grand : 1,125 × 1,25 = 1,40625 → 20,3 % de chaque côté.
    <div className="absolute -inset-[6.25%] sm:-inset-[20.3125%]">
      {flash > 0 && (
        <motion.div key={flash} className="pointer-events-none fixed inset-0 z-40 bg-white"
          initial={{ opacity: 0.85 }} animate={{ opacity: 0 }} transition={{ duration: 0.7, ease: "easeOut" }} />
      )}
      {/* Ombre au sol */}
      <div aria-hidden className="absolute bottom-2 left-1/2 h-6 w-40 -translate-x-1/2 rounded-full bg-black/60 blur-xl" />
      <div
        ref={host}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label={t.open.openPack}
        aria-disabled={disabled}
        onPointerDown={unlockAudio}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !disabled && !busy) { e.preventDefault(); unlockAudio(); sceneRef.current?.open(); }
        }}
        className={`relative h-full w-full select-none outline-none transition-[filter,opacity] duration-500 focus-visible:ring-2 focus-visible:ring-amber-300/60 ${
          disabled && !busy ? "opacity-50 grayscale" : ""
        }`}
      >
        {!loaded && <div className="absolute inset-[18%_22%] animate-pulse rounded-xl bg-zinc-800/60" />}
      </div>
    </div>
  );
}
