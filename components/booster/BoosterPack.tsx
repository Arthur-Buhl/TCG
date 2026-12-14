"use client";

import { useRef, useState } from "react";
import {
  animate, motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform,
} from "motion/react";
import confetti from "canvas-confetti";
import { RARITY_RANK, type Rarity } from "@/lib/types";

type Props = {
  disabled: boolean;
  /** Lance l'ouverture côté serveur ; renvoie la meilleure rareté du tirage, ou null si elle a échoué (le paquet se « recolle »). */
  onTear: () => Promise<Rarity | null>;
  /** Appelé une fois la lumière de déchirure jouée. */
  onTorn: (best: Rarity) => void;
};

const TEAR_DISTANCE = 90;
const DEPTH = 22; // épaisseur du paquet en px

/** Bord déchiré : le haut (13 %) est dentelé. */
export const JAGGED = "polygon(0 12%, 6% 15%, 12% 11%, 19% 16%, 26% 12%, 33% 16%, 41% 11%, 48% 15%, 56% 12%, 63% 16%, 71% 11%, 79% 15%, 86% 12%, 93% 16%, 100% 12%, 100% 100%, 0 100%)";

const GLOW: Partial<Record<Rarity, { css: string; confetti: string[] }>> = {
  epique: { css: "#c084fc", confetti: ["#c084fc", "#e9d5ff", "#ffffff"] },
  legendaire: { css: "#f5c451", confetti: ["#f5c451", "#fde68a", "#ffffff"] },
  prismatique: { css: "conic-gradient(from 0deg,#7dd3fc,#f0abfc,#fde68a,#86efac,#7dd3fc)", confetti: ["#7dd3fc", "#f0abfc", "#fde68a", "#86efac"] },
  unique: { css: "conic-gradient(from 0deg,#fff,#f5c451,#ef4444,#fff)", confetti: ["#ffffff", "#f5c451", "#ef4444"] },
};

const face = "absolute backface-hidden";

/** Étape 1 — booster scellé en vrai volume 3D (6 faces), reflet métallique, déchirure par glissement, lumière de rareté (épique et +). */
export default function BoosterPack({ disabled, onTear, onTorn }: Props) {
  const reduce = useReducedMotion();
  const [tearing, setTearing] = useState(false);
  const [flash, setFlash] = useState(0);
  const [best, setBest] = useState<Rarity | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const sx = useSpring(mx, { stiffness: 140, damping: 16 });
  const sy = useSpring(my, { stiffness: 140, damping: 16 });
  const rotateY = useTransform(sx, [0, 1], [-38, 38]);
  const rotateX = useTransform(sy, [0, 1], [16, -16]);
  const shine = useTransform(sx, [0, 1], [-10, 110]);
  const shineBg = useMotionTemplate`linear-gradient(105deg, transparent calc(${shine}% - 22%), rgba(255,255,255,0.5) ${shine}%, transparent calc(${shine}% + 22%))`;

  const shakeX = useMotionValue(0);
  const stripX = useMotionValue(0);
  const stripRotate = useTransform(stripX, [0, 420], [0, 28]);
  const stripOpacity = useTransform(stripX, [0, 300, 420], [1, 1, 0]);

  function onMove(e: React.PointerEvent) {
    if (reduce || tearing) return;
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    mx.set((e.clientX - r.left) / r.width);
    my.set((e.clientY - r.top) / r.height);
  }
  function onLeave() { mx.set(0.5); my.set(0.5); }

  async function tear() {
    if (disabled || tearing) return;
    setTearing(true);
    const opening = onTear();
    animate(stripX, 420, { duration: 0.45, ease: "easeIn" });
    setFlash((n) => n + 1);
    if (!reduce) animate(shakeX, [0, -9, 9, -7, 7, -3, 0], { duration: 0.5 });
    const rarity = await opening;
    if (!rarity) {
      animate(stripX, 0, { duration: 0.3 });
      setTearing(false);
      return;
    }
    const glow = GLOW[rarity];
    if (glow && RARITY_RANK[rarity] >= RARITY_RANK.epique) {
      setBest(rarity);
      confetti({ particleCount: 90, spread: 70, startVelocity: 38, origin: { x: 0.5, y: 0.3 }, colors: glow.confetti, disableForReducedMotion: true });
      await new Promise((r) => setTimeout(r, reduce ? 300 : 1300));
    } else await new Promise((r) => setTimeout(r, 250));
    onTorn(rarity);
  }

  const glow = best ? GLOW[best] : null;
  const edge = glow ? (glow.css.startsWith("#") ? glow.css : "#f5c451") : null;
  const body = "bg-gradient-to-br from-zinc-800 via-zinc-950 to-black";

  return (
    <div className="relative">
      {flash > 0 && (
        <motion.div key={flash} className="pointer-events-none fixed inset-0 z-40 bg-white"
          initial={{ opacity: 0.6 }} animate={{ opacity: 0 }} transition={{ duration: 0.6, ease: "easeOut" }} />
      )}

      {/* Jet de lumière qui sort de la déchirure : épique et au-dessus */}
      {glow && (
        <motion.div aria-hidden className="pointer-events-none absolute left-1/2 top-[6%] z-30 h-80 w-48 -translate-x-1/2 -translate-y-full blur-xl"
          style={{ background: glow.css.startsWith("#") ? `linear-gradient(to top, ${glow.css}, transparent)` : glow.css, transformOrigin: "bottom" }}
          initial={{ opacity: 0, scaleY: 0.2 }} animate={{ opacity: [0, 1, 0.8], scaleY: [0.2, 1.2, 1] }} transition={{ duration: 0.9 }} />
      )}

      <motion.div style={{ x: shakeX, perspective: 1100 }}>
        <motion.div
          ref={ref}
          onPointerMove={onMove}
          onPointerLeave={onLeave}
          style={{ rotateX: reduce ? 0 : rotateX, rotateY: reduce ? 0 : rotateY, transformStyle: "preserve-3d",
            filter: edge ? `drop-shadow(0 0 28px ${edge})` : undefined }}
          className={`relative mx-auto aspect-[3/5] w-56 select-none sm:w-64 ${disabled && !tearing ? "opacity-50 grayscale" : ""}`}
        >
          {/* Dos */}
          <div className={`${face} inset-0 rounded-2xl border border-amber-400/30 ${body}`} style={{ transform: `translateZ(${-DEPTH / 2}px) rotateY(180deg)` }} />
          {/* Tranches */}
          <div className={`${face} bottom-0 top-0 rounded-sm bg-gradient-to-b from-amber-700 to-amber-950`} style={{ width: DEPTH, left: -DEPTH / 2, transform: "rotateY(-90deg)" }} />
          <div className={`${face} bottom-0 top-0 rounded-sm bg-gradient-to-b from-amber-700 to-amber-950`} style={{ width: DEPTH, right: -DEPTH / 2, transform: "rotateY(90deg)" }} />
          <div className={`${face} inset-x-0 bg-amber-500`} style={{ height: DEPTH, top: -DEPTH / 2, transform: "rotateX(90deg)" }} />
          <div className={`${face} inset-x-0 bg-amber-900`} style={{ height: DEPTH, bottom: -DEPTH / 2, transform: "rotateX(-90deg)" }} />

          {/* Face avant */}
          <div className={`${face} inset-0 overflow-hidden rounded-2xl border border-amber-400/50 shadow-[0_20px_60px_-10px_rgba(184,153,90,0.35)]`}
            style={{ transform: `translateZ(${DEPTH / 2}px)` }}>
            <div className={`absolute inset-0 ${body}`} style={{ clipPath: tearing ? JAGGED : undefined }}>
              <div className="absolute inset-0 bg-[repeating-linear-gradient(135deg,rgba(184,153,90,0.07)_0_6px,transparent_6px_14px)]" />
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 pt-10 text-amber-300">
                <span className="font-serif text-xl font-black tracking-[0.25em]">CODE OMERTA</span>
                <span className="border border-amber-400/60 px-3 py-0.5 text-xs font-semibold tracking-widest text-amber-300">
                  BOOSTER · 5 CARTES
                </span>
              </div>
              <motion.div className="pointer-events-none absolute inset-0 mix-blend-overlay" style={{ backgroundImage: shineBg }} />
            </div>

            {/* Bande à déchirer */}
            <motion.div
              drag={disabled || tearing ? false : "x"}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={{ left: 0, right: 0.9 }}
              dragSnapToOrigin
              onDragEnd={(_, info) => { if (info.offset.x > TEAR_DISTANCE) tear(); }}
              onTap={tear}
              style={{ x: stripX, rotate: stripRotate, opacity: stripOpacity, transformOrigin: "0% 100%" }}
              whileHover={disabled ? undefined : { filter: "brightness(1.12)" }}
              role="button"
              tabIndex={disabled ? -1 : 0}
              aria-label="Déchirer le booster"
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tear(); } }}
              className={`absolute inset-x-0 top-0 flex h-[13%] touch-none items-center justify-center border-b-2 border-dashed border-amber-950/60 bg-gradient-to-b from-amber-100 to-amber-300 text-[0.7rem] font-semibold tracking-wide text-amber-950 ${
                disabled ? "cursor-not-allowed" : "cursor-grab active:cursor-grabbing"
              }`}
            >
              {tearing ? "…" : "← glisse ou clique pour déchirer →"}
            </motion.div>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}

/** Le paquet ouvert, laissé de côté : haut déchiré + bande arrachée tombée. */
export function TornPack() {
  return (
    <div aria-hidden className="relative mx-auto h-28 w-20 shrink-0">
      <div className="absolute inset-0 border border-amber-400/40 bg-gradient-to-br from-zinc-800 via-zinc-950 to-black" style={{ clipPath: JAGGED }}>
        <span className="absolute inset-x-0 bottom-3 text-center font-serif text-[0.5rem] font-black tracking-[0.2em] text-amber-300/80">CODE OMERTA</span>
      </div>
      <div className="absolute -right-6 top-2 h-3.5 w-14 rotate-[24deg] border-b border-dashed border-amber-950/60 bg-gradient-to-b from-amber-100 to-amber-300" />
    </div>
  );
}
