"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { Rarity } from "@/lib/types";
import { useT } from "../I18nProvider";

const subscribeNoop = () => () => {};
const useIsClient = () => useSyncExternalStore(subscribeNoop, () => true, () => false);

export type DiveOrigin = {
  dx: number;
  dy: number;
  scale: number;
  cardW: number;
  cardH: number;
};

const CORRIDOR_DEPTH = 920;
const FRAME_DEPTHS = [-300, -600] as const;

/** Mesure la position, la taille de la carte et de sa fenêtre photo par rapport au centre de l'écran. */
export function measurePhotoOrigin(el: HTMLElement | null): DiveOrigin | null {
  if (!el || typeof window === "undefined") return null;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const cx = r.left + r.width * 0.5;
  const cy = r.top + r.height * 0.5425; // centre de .card-photo-layer (top 19.7%, height 69.1%)
  const pw = r.width * 0.762;
  const ph = r.height * 0.691;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  return {
    dx: cx - vw / 2,
    dy: cy - vh / 2,
    scale: Math.max(0.18, Math.min(0.85, Math.min(pw / vw, ph / vh))),
    cardW: r.width,
    cardH: r.height,
  };
}

/**
 * Overlay vidéo immersif pour les cartes secrètes :
 * plongée 3D réelle à travers la fenêtre de la carte dont les bordures deviennent des murs,
 * utilisable pour toute carte secrète possédant une vidéo.
 */
export default function ImmersiveVideoModal({
  src,
  open,
  origin,
  cardTitle,
  cardRarity = "unique",
  onClose,
}: {
  src: string;
  open: boolean;
  origin?: DiveOrigin | null;
  cardTitle?: string;
  cardRarity?: Rarity;
  onClose: () => void;
}) {
  const t = useT();
  const reduce = useReducedMotion() ?? false;
  const isClient = useIsClient();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    if (!open) return;
    const v = videoRef.current;
    if (v) {
      v.currentTime = 0;
      v.play().catch(() => {});
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, onClose]);

  if (!isClient) return null;

  const dx = origin?.dx ?? 0;
  const dy = origin?.dy ?? 0;
  const s0 = origin?.scale ?? 0.34;
  const cardW = origin?.cardW ?? 288;
  const cardH = origin?.cardH ?? 384;
  const winW = cardW * 0.762;
  const winH = cardH * 0.691;
  const halfW = winW / 2;
  const halfH = winH / 2;
  const diveEase = [0.16, 1, 0.3, 1] as const;

  const titleCls =
    cardRarity === "unique"
      ? "font-serif tracking-wide text-amber-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
      : "font-bold tracking-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]";

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          onClick={(e) => { e.stopPropagation(); onClose(); }}
          onPointerDown={(e) => e.stopPropagation()}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0.05 : 0.72, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-black"
        >
          {/* Scène vidéo qui plonge de la fenêtre photo de la carte jusqu'au plein écran */}
          <motion.div
            initial={reduce ? { opacity: 0 } : { x: dx, y: dy, scale: s0, opacity: 0.75, borderRadius: 14 }}
            animate={reduce ? { opacity: 1 } : { x: 0, y: 0, scale: 1, opacity: 1, borderRadius: 0 }}
            exit={reduce ? { opacity: 0 } : { x: dx, y: dy, scale: s0, opacity: 0, borderRadius: 14 }}
            transition={reduce ? { duration: 0.05 } : { duration: 0.9, ease: diveEase }}
            className="relative flex h-full w-full items-center justify-center overflow-hidden bg-black"
          >
            {/* Léger travelling avant dans la vidéo elle-même pour accentuer l'effet d'aspiration */}
            <motion.div
              initial={reduce ? false : { scale: 1.2 }}
              animate={{ scale: 1 }}
              transition={{ duration: reduce ? 0.05 : 1.05, ease: diveEase }}
              className="flex h-full w-full items-center justify-center"
            >
              <video
                ref={videoRef}
                src={src}
                autoPlay
                muted={muted}
                playsInline
                loop
                controls={false}
                disablePictureInPicture
                disableRemotePlayback
                className="pointer-events-none h-full w-full select-none object-contain"
              />
            </motion.div>
          </motion.div>

          {/* Couloir 3D : les bordures de la carte deviennent des murs autour du spectateur */}
          {!reduce && (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 flex items-center justify-center overflow-hidden"
              style={{ perspective: "720px", perspectiveOrigin: "50% 50%" }}
            >
              <motion.div
                initial={{ x: dx, y: dy, z: 0, opacity: 1 }}
                animate={{ x: 0, y: 0, z: 1100, opacity: [1, 1, 0] }}
                exit={{ x: dx, y: dy, z: 0, opacity: 1 }}
                transition={{
                  duration: 0.92,
                  ease: diveEase,
                  opacity: { duration: 0.92, times: [0, 0.72, 1], ease: "easeOut" },
                }}
                style={{ transformStyle: "preserve-3d" }}
                className="relative h-0 w-0"
              >
                {/* Façade avant : le vrai cadre de la carte aligné sur sa fenêtre photo */}
                <div
                  style={{
                    left: -cardW * 0.5,
                    top: -cardH * 0.5425,
                    width: cardW,
                    height: cardH,
                    transform: "translateZ(0px)",
                    backfaceVisibility: "hidden",
                  }}
                  className="absolute"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/frames/${cardRarity}.webp`}
                    alt=""
                    draggable={false}
                    className="h-full w-full select-none object-fill"
                  />
                  {cardTitle && (
                    <div
                      style={{ left: "12%", top: "8.6%", width: "76%", height: "9.6%" }}
                      className="absolute flex items-center justify-center overflow-hidden px-2"
                    >
                      <span className={`truncate leading-none text-sm ${titleCls}`}>
                        {cardTitle}
                      </span>
                    </div>
                  )}
                </div>

                {/* Mur gauche */}
                <div
                  style={{
                    left: -halfW,
                    top: -halfH,
                    width: CORRIDOR_DEPTH,
                    height: winH,
                    transformOrigin: "left center",
                    transform: "rotateY(90deg)",
                    background:
                      "linear-gradient(90deg, rgba(16,13,10,0.98) 0%, rgba(10,9,8,0.92) 45%, rgba(4,4,4,0) 100%)",
                  }}
                  className="absolute border-y border-amber-200/55 shadow-[inset_0_12px_28px_rgba(243,213,134,0.14),inset_0_-12px_28px_rgba(243,213,134,0.14)]"
                >
                  <div className="absolute inset-x-0 top-[8px] h-px bg-amber-300/35" />
                  <div className="absolute inset-x-0 bottom-[8px] h-px bg-amber-300/35" />
                </div>

                {/* Mur droit */}
                <div
                  style={{
                    left: halfW - CORRIDOR_DEPTH,
                    top: -halfH,
                    width: CORRIDOR_DEPTH,
                    height: winH,
                    transformOrigin: "right center",
                    transform: "rotateY(-90deg)",
                    background:
                      "linear-gradient(270deg, rgba(16,13,10,0.98) 0%, rgba(10,9,8,0.92) 45%, rgba(4,4,4,0) 100%)",
                  }}
                  className="absolute border-y border-amber-200/55 shadow-[inset_0_12px_28px_rgba(243,213,134,0.14),inset_0_-12px_28px_rgba(243,213,134,0.14)]"
                >
                  <div className="absolute inset-x-0 top-[8px] h-px bg-amber-300/35" />
                  <div className="absolute inset-x-0 bottom-[8px] h-px bg-amber-300/35" />
                </div>

                {/* Mur haut */}
                <div
                  style={{
                    left: -halfW,
                    top: -halfH,
                    width: winW,
                    height: CORRIDOR_DEPTH,
                    transformOrigin: "center top",
                    transform: "rotateX(-90deg)",
                    background:
                      "linear-gradient(180deg, rgba(16,13,10,0.98) 0%, rgba(10,9,8,0.92) 45%, rgba(4,4,4,0) 100%)",
                  }}
                  className="absolute border-x border-amber-200/55 shadow-[inset_12px_0_28px_rgba(243,213,134,0.14),inset_-12px_0_28px_rgba(243,213,134,0.14)]"
                >
                  <div className="absolute inset-y-0 left-[8px] w-px bg-amber-300/35" />
                  <div className="absolute inset-y-0 right-[8px] w-px bg-amber-300/35" />
                </div>

                {/* Mur bas */}
                <div
                  style={{
                    left: -halfW,
                    top: halfH - CORRIDOR_DEPTH,
                    width: winW,
                    height: CORRIDOR_DEPTH,
                    transformOrigin: "center bottom",
                    transform: "rotateX(90deg)",
                    background:
                      "linear-gradient(0deg, rgba(16,13,10,0.98) 0%, rgba(10,9,8,0.92) 45%, rgba(4,4,4,0) 100%)",
                  }}
                  className="absolute border-x border-amber-200/55 shadow-[inset_12px_0_28px_rgba(243,213,134,0.14),inset_-12px_0_28px_rgba(243,213,134,0.14)]"
                >
                  <div className="absolute inset-y-0 left-[8px] w-px bg-amber-300/35" />
                  <div className="absolute inset-y-0 right-[8px] w-px bg-amber-300/35" />
                </div>

                {/* Cadres architecturaux or champagne échelonnés dans la profondeur du tunnel */}
                {FRAME_DEPTHS.map((zPos) => (
                  <div
                    key={zPos}
                    style={{
                      left: -halfW,
                      top: -halfH,
                      width: winW,
                      height: winH,
                      transform: `translateZ(${zPos}px)`,
                      backfaceVisibility: "hidden",
                    }}
                    className="absolute border border-amber-200/65 shadow-[0_0_28px_rgba(243,213,134,0.22),inset_0_0_20px_rgba(243,213,134,0.15)]"
                  >
                    <div className="absolute inset-[7px] border border-amber-300/35" />
                    <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-amber-200/80 shadow-[0_0_8px_rgba(243,213,134,0.8)]" />
                    <span className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-amber-200/80 shadow-[0_0_8px_rgba(243,213,134,0.8)]" />
                    <span className="absolute -left-1 top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 bg-amber-200/80 shadow-[0_0_8px_rgba(243,213,134,0.8)]" />
                    <span className="absolute -right-1 top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 bg-amber-200/80 shadow-[0_0_8px_rgba(243,213,134,0.8)]" />
                  </div>
                ))}
              </motion.div>
            </div>
          )}

          <motion.button
            type="button"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: reduce ? 0 : 0.38, duration: 0.3 }}
            onClick={(e) => { e.stopPropagation(); onClose(); }}
            aria-label={t.collection.close}
            className="fixed right-4 top-4 z-[110] rounded-full border border-white/20 bg-black/70 px-3.5 py-2 text-sm font-medium text-zinc-100 shadow-lg backdrop-blur transition hover:border-white/40 hover:text-white"
          >
            ✕ {t.collection.close}
          </motion.button>

          <motion.button
            type="button"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: reduce ? 0 : 0.38, duration: 0.3 }}
            onClick={(e) => { e.stopPropagation(); setMuted((m) => !m); }}
            aria-label={muted ? t.settings.soundOn : t.settings.soundOff}
            className="fixed bottom-5 right-5 z-[110] grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-black/70 text-base text-zinc-100 shadow-lg backdrop-blur transition hover:border-white/40 hover:text-white"
          >
            {muted ? "🔇" : "🔊"}
          </motion.button>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
