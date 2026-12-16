"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useT } from "../I18nProvider";

const subscribeNoop = () => () => {};
const useIsClient = () => useSyncExternalStore(subscribeNoop, () => true, () => false);

/**
 * Mode immersif plein écran façon Pokémon TCG Pocket :
 * l'utilisateur « plonge » à travers la carte dans la vidéo cadrée en entier,
 * avec fermeture au toucher n'importe où ou via le bouton Fermer.
 */
export default function ImmersiveVideoModal({
  src,
  open,
  onClose,
}: {
  src: string;
  open: boolean;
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
          transition={{ duration: reduce ? 0.05 : 0.38, ease: "easeOut" }}
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-black"
        >
          {/* Halo doré discret pendant la plongée */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0.7, scale: 0.45 }}
            animate={{ opacity: 0, scale: 1.8 }}
            transition={{ duration: reduce ? 0.05 : 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute h-[70vmin] w-[70vmin] rounded-full bg-amber-300/20 blur-3xl"
          />

          <motion.div
            initial={reduce ? { opacity: 0 } : { scale: 0.38, opacity: 0, borderRadius: 24 }}
            animate={reduce ? { opacity: 1 } : { scale: 1, opacity: 1, borderRadius: 0 }}
            exit={reduce ? { opacity: 0 } : { scale: 0.42, opacity: 0, borderRadius: 24 }}
            transition={{ duration: reduce ? 0.05 : 0.52, ease: [0.16, 1, 0.3, 1] }}
            className="relative flex h-full w-full items-center justify-center overflow-hidden bg-black"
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

          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onClose(); }}
            aria-label={t.collection.close}
            className="fixed right-4 top-4 z-[110] rounded-full border border-white/20 bg-black/70 px-3.5 py-2 text-sm font-medium text-zinc-100 shadow-lg backdrop-blur transition hover:border-white/40 hover:text-white"
          >
            ✕ {t.collection.close}
          </button>

          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setMuted((m) => !m); }}
            aria-label={muted ? t.settings.soundOn : t.settings.soundOff}
            className="fixed bottom-5 right-5 z-[110] grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-black/70 text-base text-zinc-100 shadow-lg backdrop-blur transition hover:border-white/40 hover:text-white"
          >
            {muted ? "🔇" : "🔊"}
          </button>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
