"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useT } from "../I18nProvider";

const subscribeNoop = () => () => {};
const useIsClient = () => useSyncExternalStore(subscribeNoop, () => true, () => false);

export type DiveOrigin = { dx: number; dy: number; scale: number };

/** Mesure la position et la taille de la fenêtre photo de la carte par rapport au centre de l'écran. */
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
  };
}

/**
 * Mode immersif plein écran façon Pokémon TCG Pocket :
 * plongée cinématique depuis la fenêtre photo de la carte jusqu'au plein écran,
 * le cadre doré passant autour de la caméra pendant le zoom dans la vidéo.
 */
export default function ImmersiveVideoModal({
  src,
  open,
  origin,
  onClose,
}: {
  src: string;
  open: boolean;
  origin?: DiveOrigin | null;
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
  const diveEase = [0.16, 1, 0.3, 1] as const;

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
          transition={{ duration: reduce ? 0.05 : 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-black"
        >
          {/* Tunnel lumineux or champagne qui file autour de la caméra pendant l'entrée */}
          {!reduce && (
            <>
              <motion.div
                aria-hidden="true"
                initial={{ x: dx, y: dy, scale: s0, opacity: 0.9 }}
                animate={{ x: 0, y: 0, scale: 2.8, opacity: 0 }}
                transition={{ duration: 0.85, ease: diveEase }}
                className="pointer-events-none absolute h-[85vh] w-[85vw] rounded-3xl bg-[radial-gradient(circle,rgba(254,243,199,0.22)_0%,rgba(243,213,134,0.12)_45%,transparent_72%)] blur-2xl"
              />
              <motion.div
                aria-hidden="true"
                initial={{ x: dx, y: dy, scale: s0 * 1.15, opacity: 0.95 }}
                animate={{ x: 0, y: 0, scale: 2.9, opacity: 0 }}
                transition={{ duration: 0.8, ease: diveEase }}
                className="pointer-events-none absolute aspect-[3/4] h-[82vh] rounded-[4.5%] border-2 border-amber-200/80 shadow-[0_0_60px_rgba(243,213,134,0.6)]"
              />
            </>
          )}

          {/* Scène vidéo qui plonge de la fenêtre photo de la carte jusqu'au plein écran */}
          <motion.div
            initial={reduce ? { opacity: 0 } : { x: dx, y: dy, scale: s0, opacity: 0.6, borderRadius: 18 }}
            animate={reduce ? { opacity: 1 } : { x: 0, y: 0, scale: 1, opacity: 1, borderRadius: 0 }}
            exit={reduce ? { opacity: 0 } : { x: dx, y: dy, scale: s0, opacity: 0, borderRadius: 18 }}
            transition={reduce ? { duration: 0.05 } : { duration: 0.82, ease: diveEase }}
            className="relative flex h-full w-full items-center justify-center overflow-hidden bg-black"
          >
            {/* Léger travelling avant dans la vidéo elle-même pour accentuer l'effet d'aspiration */}
            <motion.div
              initial={reduce ? false : { scale: 1.24 }}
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

          <motion.button
            type="button"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: reduce ? 0 : 0.35, duration: 0.3 }}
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
            transition={{ delay: reduce ? 0 : 0.35, duration: 0.3 }}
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
