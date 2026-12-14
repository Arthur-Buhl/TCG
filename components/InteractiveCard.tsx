"use client";

import { useCallback, useEffect, useRef } from "react";
import { useMotionValue, useMotionValueEvent, useReducedMotion, useSpring } from "motion/react";
import type { Card as CardT } from "@/lib/types";
import Card from "./Card";
import { CardTiltContext, type TiltState } from "./card/CardTiltContext";

type Props = {
  card: Pick<CardT, "name" | "image_url" | "rarity">;
  /** Affiche la variante Holo (bordure dorée métallique + micro-relief Displate). */
  holo: boolean;
  /** Inclinaison 3D au survol / toucher. */
  tilt?: boolean;
  className?: string;
};

const MAX_TILT_DEG = 20;

/**
 * Carte interactive : pilote l'inclinaison 3D uniquement sur `.card-3d-body` via des
 * variables CSS (`--rx`, `--ry`, `--mx`, `--my`, `--holo-angle`) pour laisser `.card-vfx-back`
 * fixe derrière, et partage le tilt lissé avec `HoloReliefPhoto`.
 */
export default function InteractiveCard({ card, holo, tilt = true, className = "" }: Props) {
  const reduce = useReducedMotion();
  const active = tilt && !reduce;
  const hostRef = useRef<HTMLDivElement>(null);
  const tiltRef = useRef<TiltState>({ x: 0.5, y: 0.5 });

  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const sx = useSpring(mx, { stiffness: 220, damping: 22 });
  const sy = useSpring(my, { stiffness: 220, damping: 22 });

  const syncVars = useCallback(
    (nx: number, ny: number) => {
      tiltRef.current.x = nx;
      tiltRef.current.y = ny;
      const el = hostRef.current;
      if (!el) return;

      const tx = active ? (nx - 0.5) * 2 : 0;
      const ty = active ? (ny - 0.5) * 2 : 0;
      const rx = active ? (0.5 - ny) * (MAX_TILT_DEG * 2) : 0;
      const ry = active ? (nx - 0.5) * (MAX_TILT_DEG * 2) : 0;
      const angle = 115 + (nx - 0.5) * 90 + (ny - 0.5) * 45;

      el.style.setProperty("--tx", tx.toFixed(3));
      el.style.setProperty("--ty", ty.toFixed(3));
      el.style.setProperty("--mx", `${(nx * 100).toFixed(2)}%`);
      el.style.setProperty("--my", `${(ny * 100).toFixed(2)}%`);
      el.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
      el.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
      el.style.setProperty("--holo-angle", `${angle.toFixed(1)}deg`);
    },
    [active],
  );

  useEffect(() => {
    syncVars(sx.get(), sy.get());
  }, [syncVars, sx, sy]);

  useMotionValueEvent(sx, "change", (x) => syncVars(x, sy.get()));
  useMotionValueEvent(sy, "change", (y) => syncVars(sx.get(), y));

  function onMove(e: React.PointerEvent) {
    if (!active) return;
    const r = hostRef.current?.getBoundingClientRect();
    if (!r) return;
    mx.set(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
    my.set(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
  }

  function resetTilt() {
    mx.set(0.5);
    my.set(0.5);
  }

  return (
    <CardTiltContext.Provider value={tiltRef}>
      <div
        ref={hostRef}
        onPointerMove={onMove}
        onPointerLeave={resetTilt}
        onPointerCancel={resetTilt}
        onPointerUp={(e) => { if (e.pointerType !== "mouse") resetTilt(); }}
        onDragStart={(e) => e.preventDefault()}
        className={`relative ${active ? "select-none touch-none" : ""} ${className}`}
      >
        <Card title={card.name} imageUrl={card.image_url} rarity={card.rarity} isHolo={holo} interactive={tilt} />
      </div>
    </CardTiltContext.Provider>
  );
}
