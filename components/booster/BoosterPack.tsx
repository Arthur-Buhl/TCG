"use client";

import { useRef, useState } from "react";
import {
  animate, motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform,
} from "motion/react";

type Props = {
  disabled: boolean;
  /** Lance l'ouverture côté serveur ; renvoie false si elle a échoué (le paquet se « recolle »). */
  onTear: () => Promise<boolean>;
};

const TEAR_DISTANCE = 90;

/** Étape 1 — le booster scellé : inclinaison 3D, reflet métallique, déchirure par glissement ou clic. */
export default function BoosterPack({ disabled, onTear }: Props) {
  const reduce = useReducedMotion();
  const [tearing, setTearing] = useState(false);
  const [flash, setFlash] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  // Position de la souris (0→1) lissée par un ressort
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const sx = useSpring(mx, { stiffness: 180, damping: 18 });
  const sy = useSpring(my, { stiffness: 180, damping: 18 });
  const rotateY = useTransform(sx, [0, 1], [-16, 16]);
  const rotateX = useTransform(sy, [0, 1], [14, -14]);
  const shine = useTransform(sx, [0, 1], [-10, 110]);
  const shineBg = useMotionTemplate`linear-gradient(105deg, transparent calc(${shine}% - 22%), rgba(255,255,255,0.55) ${shine}%, transparent calc(${shine}% + 22%))`;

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
  function onLeave() {
    mx.set(0.5);
    my.set(0.5);
  }

  async function tear() {
    if (disabled || tearing) return;
    setTearing(true);
    const opening = onTear();
    animate(stripX, 420, { duration: 0.45, ease: "easeIn" });
    setFlash((n) => n + 1);
    if (!reduce) animate(shakeX, [0, -9, 9, -7, 7, -3, 0], { duration: 0.5 });
    const ok = await opening;
    if (!ok) {
      animate(stripX, 0, { duration: 0.3 });
      setTearing(false);
    }
  }

  return (
    <div className="relative">
      {flash > 0 && (
        <motion.div key={flash} className="pointer-events-none fixed inset-0 z-40 bg-white"
          initial={{ opacity: 0.85 }} animate={{ opacity: 0 }} transition={{ duration: 0.7, ease: "easeOut" }} />
      )}

      <motion.div style={{ x: shakeX, perspective: 900 }}>
        <motion.div
          ref={ref}
          onPointerMove={onMove}
          onPointerLeave={onLeave}
          style={{ rotateX: reduce ? 0 : rotateX, rotateY: reduce ? 0 : rotateY, transformStyle: "preserve-3d" }}
          className={`relative mx-auto aspect-[3/5] w-56 select-none overflow-hidden rounded-2xl border border-amber-400/50 bg-gradient-to-br from-zinc-800 via-zinc-950 to-black shadow-[0_20px_60px_-10px_rgba(184,153,90,0.35)] sm:w-64 ${
            disabled ? "opacity-50 grayscale" : ""
          }`}
        >
          {/* Motifs + titre */}
          <div className="absolute inset-0 bg-[repeating-linear-gradient(135deg,rgba(184,153,90,0.07)_0_6px,transparent_6px_14px)]" />
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 pt-10 text-amber-300">
            <span className="font-serif text-xl font-black tracking-[0.25em]">CODE OMERTA</span>
            <span className="rounded-full border border-amber-400/60 px-3 py-0.5 text-xs font-semibold tracking-widest text-amber-300">
              BOOSTER · 5 CARTES
            </span>
          </div>

          {/* Reflet métallique qui suit la souris */}
          <motion.div className="pointer-events-none absolute inset-0 mix-blend-overlay" style={{ backgroundImage: shineBg }} />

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
        </motion.div>
      </motion.div>
    </div>
  );
}
