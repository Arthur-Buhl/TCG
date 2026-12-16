"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMotionValue, useMotionValueEvent, useReducedMotion, useSpring, type MotionValue } from "motion/react";
import type { Card as CardT } from "@/lib/types";
import { getCardVideo } from "@/lib/cardVideos";
import Card from "./Card";
import { CardTiltContext, type TiltState } from "./card/CardTiltContext";
import ImmersiveVideoModal, { measurePhotoOrigin, type DiveOrigin } from "./card/ImmersiveVideoModal";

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
  /** Effet de plongée vers la vidéo contrôlé par un parent (ex. CardStack). */
  externalDiving?: boolean;
  className?: string;
};

const MAX_TILT_DEG = 20;
const DIVE_HOLD_MS = 350;

/**
 * Carte interactive : pilote l'inclinaison 3D uniquement sur `.card-3d-body` via des
 * variables CSS (`--rx`, `--ry`, `--mx`, `--my`, `--holo-angle`) pour laisser `.card-vfx-back`
 * fixe derrière, et partage le tilt lissé avec `HoloReliefPhoto`.
 * Pour les Secrètes avec vidéo, rester appuyé 350 ms déclenche la plongée immersive plein écran.
 */
export default function InteractiveCard({
  card,
  holo,
  tilt = true,
  externalTilt,
  externalHolding,
  externalDiving = false,
  className = "",
}: Props) {
  const reduce = useReducedMotion();
  const active = tilt && !reduce;
  const selfControlled = active && !externalTilt;
  const videoUrl = getCardVideo(card.name);
  const [dragging, setDragging] = useState(false);
  const [immersiveOpen, setImmersiveOpen] = useState(false);
  const [diveOrigin, setDiveOrigin] = useState<DiveOrigin | null>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const tiltRef = useRef<TiltState>({ x: 0.5, y: 0.5 });
  const holdRef = useRef<{ id: number; startX: number; startY: number; baseX: number; baseY: number; w: number; h: number } | null>(null);
  const diveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearDiveTimer = useCallback(() => {
    if (diveTimerRef.current !== null) {
      clearTimeout(diveTimerRef.current);
      diveTimerRef.current = null;
    }
  }, []);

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

  useEffect(() => clearDiveTimer, [clearDiveTimer]);

  useMotionValueEvent(sx, "change", (x) => syncVars(x, sy.get()));
  useMotionValueEvent(sy, "change", (y) => syncVars(sx.get(), y));

  const resetTilt = useCallback(() => {
    clearDiveTimer();
    holdRef.current = null;
    setDragging(false);
    mx.set(0.5);
    my.set(0.5);
  }, [clearDiveTimer, mx, my]);

  function onDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!selfControlled || immersiveOpen || (e.pointerType === "mouse" && e.button !== 0)) return;
    const r = hostRef.current?.getBoundingClientRect();
    if (!r) return;
    clearDiveTimer();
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
    setDragging(true);
    if (videoUrl) {
      diveTimerRef.current = setTimeout(() => {
        diveTimerRef.current = null;
        holdRef.current = null;
        setDragging(false);
        mx.set(0.5);
        my.set(0.5);
        setDiveOrigin(measurePhotoOrigin(hostRef.current));
        setImmersiveOpen(true);
      }, DIVE_HOLD_MS);
    }
  }

  function onMove(e: React.PointerEvent) {
    if (!selfControlled || holdRef.current || e.pointerType !== "mouse") return;
    const r = hostRef.current?.getBoundingClientRect();
    if (!r) return;
    mx.set(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
    my.set(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
  }

  useEffect(() => {
    if (!dragging) return;
    const onWinMove = (e: PointerEvent) => {
      const hold = holdRef.current;
      if (!hold || hold.id !== e.pointerId) return;
      const dx = e.clientX - hold.startX;
      const dy = e.clientY - hold.startY;
      if (Math.hypot(dx, dy) > 12) clearDiveTimer();
      const nx = hold.baseX + dx / (hold.w * 0.65);
      const ny = hold.baseY + dy / (hold.h * 0.65);
      mx.set(Math.min(1, Math.max(0, nx)));
      my.set(Math.min(1, Math.max(0, ny)));
    };
    const onWinEnd = (e: PointerEvent) => {
      const hold = holdRef.current;
      if (!hold || hold.id !== e.pointerId) return;
      clearDiveTimer();
      holdRef.current = null;
      setDragging(false);
      if (e.type === "pointercancel" || e.pointerType !== "mouse") {
        mx.set(0.5);
        my.set(0.5);
      }
    };
    const onWinBlur = () => resetTilt();
    window.addEventListener("pointermove", onWinMove);
    window.addEventListener("pointerup", onWinEnd);
    window.addEventListener("pointercancel", onWinEnd);
    window.addEventListener("blur", onWinBlur);
    return () => {
      window.removeEventListener("pointermove", onWinMove);
      window.removeEventListener("pointerup", onWinEnd);
      window.removeEventListener("pointercancel", onWinEnd);
      window.removeEventListener("blur", onWinBlur);
    };
  }, [clearDiveTimer, dragging, mx, my, resetTilt]);

  const diving = immersiveOpen || externalDiving;
  const anticipation = !diving && Boolean(videoUrl) && (externalHolding ?? dragging);

  return (
    <CardTiltContext.Provider value={tiltRef}>
      <div
        ref={hostRef}
        style={externalTilt ? { transformStyle: "preserve-3d" } : undefined}
        onPointerDown={selfControlled ? onDown : undefined}
        onPointerMove={selfControlled ? onMove : undefined}
        onPointerLeave={selfControlled ? () => { if (!holdRef.current) resetTilt(); } : undefined}
        onContextMenu={(e) => { if (active) e.preventDefault(); }}
        onDragStart={(e) => e.preventDefault()}
        className={`relative transition-[transform,opacity,filter] ${
          diving
            ? "opacity-0 duration-150 ease-out"
            : anticipation
              ? "scale-[1.05] drop-shadow-[0_0_24px_rgba(243,213,134,0.45)] duration-300 ease-out"
              : "scale-100 opacity-100 duration-300 ease-out"
        } ${selfControlled ? "select-none touch-none" : ""} ${className}`}
      >
        <Card
          title={card.name}
          imageUrl={card.image_url}
          rarity={card.rarity}
          isHolo={holo}
          interactive={tilt}
          videoUrl={videoUrl}
          playingVideo={anticipation}
        />
      </div>
      {selfControlled && videoUrl && (
        <ImmersiveVideoModal
          src={videoUrl}
          open={immersiveOpen}
          origin={diveOrigin}
          cardTitle={card.name}
          cardRarity={card.rarity}
          onClose={() => setImmersiveOpen(false)}
        />
      )}
    </CardTiltContext.Provider>
  );
}
