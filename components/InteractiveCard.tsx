"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMotionValue, useMotionValueEvent, useReducedMotion, useSpring, type MotionValue } from "motion/react";
import type { Card as CardT } from "@/lib/types";
import { getCardVideo } from "@/lib/cardVideos";
import Card from "./Card";
import { CardTiltContext, type TiltState } from "./card/CardTiltContext";

type Props = {
  card: Pick<CardT, "name" | "image_url" | "rarity">;
  /** Affiche la variante Holo (bordure dorée métallique + micro-relief Displate). */
  holo: boolean;
  /** Inclinaison 3D au survol / toucher. */
  tilt?: boolean;
  /** Tilt piloté par un parent (ex. pile entière de cartes qui tourne d'un bloc). */
  externalTilt?: { sx: MotionValue<number>; sy: MotionValue<number> };
  /** État d'appui maintenu fourni par un parent (ex. CardStack). */
  externalHolding?: boolean;
  className?: string;
};

const MAX_TILT_DEG = 20;

/**
 * Carte interactive : pilote l'inclinaison 3D uniquement sur `.card-3d-body` via des
 * variables CSS (`--rx`, `--ry`, `--mx`, `--my`, `--holo-angle`) pour laisser `.card-vfx-back`
 * fixe derrière, et partage le tilt lissé avec `HoloReliefPhoto`.
 */
export default function InteractiveCard({ card, holo, tilt = true, externalTilt, externalHolding, className = "" }: Props) {
  const reduce = useReducedMotion();
  const active = tilt && !reduce;
  const selfControlled = active && !externalTilt;
  const videoUrl = getCardVideo(card.name);
  const [holding, setHolding] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const tiltRef = useRef<TiltState>({ x: 0.5, y: 0.5 });
  const holdRef = useRef<{ id: number; startX: number; startY: number; baseX: number; baseY: number; w: number; h: number } | null>(null);

  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const localSx = useSpring(mx, { stiffness: 220, damping: 22 });
  const localSy = useSpring(my, { stiffness: 220, damping: 22 });
  const sx = externalTilt ? externalTilt.sx : localSx;
  const sy = externalTilt ? externalTilt.sy : localSy;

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

  function onDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!selfControlled || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (videoUrl) setHolding(true);
    const r = hostRef.current?.getBoundingClientRect();
    if (!r) return;
    const baseX = e.pointerType === "mouse" ? mx.get() : 0.5;
    const baseY = e.pointerType === "mouse" ? my.get() : 0.5;
    holdRef.current = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseX,
      baseY,
      w: Math.max(80, r.width),
      h: Math.max(80, r.height),
    };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ }
  }

  function onMove(e: React.PointerEvent) {
    if (!selfControlled) return;
    const hold = holdRef.current;
    if (hold && hold.id === e.pointerId) {
      // Appui maintenu : on tourne/incline la carte fluidement selon le mouvement du doigt ou de la souris
      const nx = hold.baseX + (e.clientX - hold.startX) / (hold.w * 0.65);
      const ny = hold.baseY + (e.clientY - hold.startY) / (hold.h * 0.65);
      mx.set(Math.min(1, Math.max(0, nx)));
      my.set(Math.min(1, Math.max(0, ny)));
      return;
    }
    if (e.pointerType !== "mouse") return;
    const r = hostRef.current?.getBoundingClientRect();
    if (!r) return;
    mx.set(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
    my.set(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
  }

  const resetTilt = useCallback(() => {
    holdRef.current = null;
    setHolding(false);
    mx.set(0.5);
    my.set(0.5);
  }, [mx, my]);

  useEffect(() => {
    if (!holding) return;
    const onWinEnd = () => resetTilt();
    window.addEventListener("pointerup", onWinEnd);
    window.addEventListener("pointercancel", onWinEnd);
    window.addEventListener("blur", onWinEnd);
    return () => {
      window.removeEventListener("pointerup", onWinEnd);
      window.removeEventListener("pointercancel", onWinEnd);
      window.removeEventListener("blur", onWinEnd);
    };
  }, [holding, resetTilt]);

  function onUp(e: React.PointerEvent<HTMLDivElement>) {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch { /* capture déjà relâchée */ }
    if (holdRef.current?.id === e.pointerId) {
      holdRef.current = null;
      setHolding(false);
      if (e.pointerType !== "mouse") resetTilt();
    }
  }

  return (
    <CardTiltContext.Provider value={tiltRef}>
      <div
        ref={hostRef}
        style={externalTilt ? { transformStyle: "preserve-3d" } : undefined}
        onPointerDown={selfControlled ? onDown : undefined}
        onPointerMove={selfControlled ? onMove : undefined}
        onPointerLeave={selfControlled ? () => { if (!holdRef.current) resetTilt(); } : undefined}
        onPointerCancel={selfControlled ? resetTilt : undefined}
        onPointerUp={selfControlled ? onUp : undefined}
        onContextMenu={(e) => { if (active) e.preventDefault(); }}
        onDragStart={(e) => e.preventDefault()}
        className={`relative ${selfControlled ? "select-none touch-none" : ""} ${className}`}
      >
        <Card
          title={card.name}
          imageUrl={card.image_url}
          rarity={card.rarity}
          isHolo={holo}
          interactive={tilt}
          videoUrl={videoUrl}
          playingVideo={externalHolding ?? holding}
        />
      </div>
    </CardTiltContext.Provider>
  );
}
