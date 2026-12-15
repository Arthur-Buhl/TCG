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
      // Cadre du paquet : 1,753 × la zone de carte (37,65 % de chaque côté), quelle que soit la taille du canvas
      const frame = () => {
        const z = host.current?.parentElement?.parentElement?.getBoundingClientRect();
        if (!z) return new DOMRect();
        return new DOMRect(z.left - z.width * 0.3765, z.top - z.height * 0.3765, z.width * 1.753, z.height * 1.753);
      };
      scene = createBoosterScene(host.current, { reduce, label, onCommit: (p) => { commit(p); }, onScrub: sfxScrub, frame });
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
    // Le paquet est dessiné dans un cadre de 1,753 × la zone de carte (la carte fait ~92 % de sa largeur).
    // Le canvas monte haut au-dessus du paquet (-top-[110%]) pour laisser la colonne de lumière verticale
    // s'effacer naturellement sans coupure ; le bas reste à 37,65 % pour ne pas allonger la page.
    <div className="absolute -inset-x-[75%] -top-[110%] -bottom-[37.65%]">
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
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !disabled && !busy) { e.preventDefault(); unlockAudio(); sceneRef.current?.open(); }
        }}
        className={`relative h-full w-full select-none outline-none transition-[filter,opacity] duration-500 focus-visible:ring-2 focus-visible:ring-amber-300/60 ${
          disabled && !busy ? "opacity-50 grayscale" : ""
        }`}
      >
        {!loaded && <div className="absolute left-[28.3%] right-[28.3%] top-[38.4%] bottom-[9.2%] animate-pulse rounded-xl bg-zinc-800/60" />}
      </div>
    </div>
  );
}
