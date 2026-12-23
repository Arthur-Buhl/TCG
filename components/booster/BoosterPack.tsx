"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import type { Rarity } from "@/lib/types";
import type { BoosterScene } from "@/lib/boosterScene";
import { sfxPop, sfxScrub, sfxSwish, sfxTear, unlockAudio } from "@/lib/sfx";
import { useT } from "../I18nProvider";

type Props = {
  disabled: boolean;
  /** Lance l'ouverture côté serveur ; renvoie la meilleure rareté du tirage, ou null si elle a échoué (le paquet se recolle). */
  onTear: () => Promise<Rarity | null>;
  /** Appelé dès que la bande s'est envolée et que les cartes commencent à sortir du paquet. */
  onEmerge?: () => void;
  /** Appelé une fois le paquet vide descendu et les cartes sorties. */
  onTorn: (best: Rarity) => void;
};

let cachedCreateScene: typeof import("@/lib/boosterScene").createBoosterScene | null = null;
let preloadPromise: Promise<typeof import("@/lib/boosterScene").createBoosterScene> | null = null;

/** Précharge le module Three.js du booster en arrière-plan pour un affichage synchrone au retour sur /open. */
export function preloadBoosterScene() {
  if (cachedCreateScene) return Promise.resolve(cachedCreateScene);
  preloadPromise ??= import("@/lib/boosterScene").then((m) => {
    cachedCreateScene = m.createBoosterScene;
    return m.createBoosterScene;
  }).catch((err) => {
    preloadPromise = null; // réseau coupé : on retentera au prochain affichage
    throw err;
  });
  return preloadPromise;
}

/**
 * Étape 1 : booster 3D en aluminium (three.js, chargé à la demande, voir lib/boosterScene.ts).
 * Glissé gauche → droite : la bande du haut se décolle, s'envole, la lumière sort puis les cartes glissent hors du paquet.
 */
export default function BoosterPack({ disabled, onTear, onEmerge, onTorn }: Props) {
  const reduce = useReducedMotion() ?? false;
  const t = useT();
  const label = t.open.packLabel;
  const host = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<BoosterScene | null>(null);
  const [loaded, setLoaded] = useState(() => cachedCreateScene !== null);
  /** 3D indisponible (WebGL désactivé, module non chargé) : le paquet dessiné en CSS s'ouvre au clic. */
  const [flat, setFlat] = useState(false);
  const [emerging, setEmerging] = useState(false);
  const [busy, setBusy] = useState(false);

  async function commit(progress: number) {
    const scene = sceneRef.current;
    if (!scene && !flat) return;
    sfxTear(1 - progress);
    setBusy(true);
    const rarity = await onTear();
    if (!rarity) {
      scene?.reseal();
      setBusy(false);
      return;
    }
    sfxPop();
    await scene?.finish();
    setEmerging(true);
    onEmerge?.();
    sfxSwish();
    await scene?.dropWrapper();
    onTorn(rarity);
  }
  // Appelé par la scène (créée une seule fois) : toujours avec les props à jour
  const commitFromScene = useEffectEvent((progress: number) => { void commit(progress); });

  useEffect(() => {
    let cancelled = false;
    let scene: BoosterScene | null = null;
    const mount = (create: typeof import("@/lib/boosterScene").createBoosterScene) => {
      if (!host.current) return;
      // Cadre du paquet : 1,753 × la zone de carte (37,65 % de chaque côté), quelle que soit la taille du canvas
      const frame = () => {
        const z = host.current?.parentElement?.parentElement?.getBoundingClientRect();
        if (!z) return new DOMRect();
        return new DOMRect(z.left - z.width * 0.3765, z.top - z.height * 0.3765, z.width * 1.753, z.height * 1.753);
      };
      scene = create(host.current, { reduce, label, onCommit: (p) => { commitFromScene(p); }, onScrub: sfxScrub, frame });
      sceneRef.current = scene;
    };

    const fail = () => {
      if (cancelled) return;
      setLoaded(false);
      setFlat(true);
    };

    if (cachedCreateScene && host.current) {
      let ok = true;
      try { mount(cachedCreateScene); } catch { ok = false; }
      Promise.resolve().then(() => {
        if (cancelled) return;
        if (ok) setLoaded(true);
        else fail();
      });
    } else {
      preloadBoosterScene().then((create) => {
        if (cancelled || !host.current) return;
        mount(create);
        setLoaded(true);
      }).catch(fail);
    }
    return () => {
      cancelled = true;
      scene?.dispose();
      sceneRef.current = null;
    };
  }, [reduce, label]);

  useEffect(() => {
    sceneRef.current?.setEnabled(!disabled && !busy);
  }, [disabled, busy, loaded]);

  const openFlat = () => { if (flat && !disabled && !busy) void commit(0); };

  return (
    // Le paquet est dessiné dans un cadre de 1,753 × la zone de carte (la carte fait ~92 % de sa largeur).
    // Le canvas monte haut au-dessus du paquet (-top-[110%]) pour laisser la colonne de lumière verticale
    // s'effacer naturellement sans coupure ; le bas reste à 37,65 % pour ne pas allonger la page.
    <div className="absolute -inset-x-[75%] -top-[110%] -bottom-[37.65%]">
      {/* Ombre au sol */}
      <div aria-hidden className={`absolute bottom-2 left-1/2 h-6 w-40 -translate-x-1/2 rounded-full bg-black/60 blur-xl transition-opacity duration-500 ${emerging ? "opacity-0" : ""}`} />
      <div
        ref={host}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label={t.open.openPack}
        aria-disabled={disabled}
        onPointerDown={unlockAudio}
        onClick={openFlat}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !disabled && !busy) { e.preventDefault(); unlockAudio(); if (flat) openFlat(); else sceneRef.current?.open(); }
        }}
        className={`relative h-full w-full select-none outline-none transition-[filter,opacity] duration-500 focus-visible:ring-2 focus-visible:ring-amber-300/60 ${
          disabled && !busy ? "opacity-50 grayscale" : ""
        }`}
      >
        {!loaded && !emerging && (
          <div
            aria-hidden
            className={`booster-css ${flat && !busy ? "" : "animate-pulse"} pointer-events-none absolute left-[28.3%] right-[28.3%] top-[38.4%] bottom-[9.2%] overflow-hidden rounded-xl border border-amber-400/25 bg-gradient-to-b from-amber-500/15 via-zinc-900/90 to-amber-500/15 shadow-2xl shadow-amber-500/10`}
          >
            <div className="h-[9.5%] border-b border-amber-300/20 bg-amber-400/15" />
            <div className="flex h-[82%] items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element -- logo statique WebP local */}
              <img src="/logo.webp" alt="" draggable={false} className="h-20 w-20 select-none object-contain opacity-85" />
            </div>
            <div className="h-[8.5%] border-t border-amber-300/20 bg-amber-400/15" />
          </div>
        )}
      </div>
    </div>
  );
}
