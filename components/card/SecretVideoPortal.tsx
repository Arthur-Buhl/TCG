"use client";

import { useEffect, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useT } from "../I18nProvider";
import { SecretBootCanvas } from "./SecretPortalCanvas";

export type PortalPhase = "idle" | "impact" | "zoom-in" | "boot" | "open" | "exit-video" | "zoom-out";

type Props = {
  src: string;
  phase: PortalPhase;
  flashActive: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  onClose: () => void;
};

/**
 * Lecteur vidéo plein écran sans HUD pour les cartes Secrètes :
 * - Flash tunnel chromatique pendant la transition portail
 * - Écran d'erreur procédural plein écran (`SecretBootCanvas`, ~1,85 s)
 * - Émergence lente de la vidéo depuis le noir total (`1,9 s`)
 * - Cadre cyber sobre (calme au repos avec bref sursaut RGB toutes les 3,4 s)
 * - Mini animation de sortie (« exit-video ») où la vidéo se rétracte dans la faille avant le dézoom
 */
export default function SecretVideoPortal({ src, phase, flashActive, videoRef, onClose }: Props) {
  const t = useT().collection;
  const isBoot = phase === "boot";
  const isOpen = phase === "open";
  const isExiting = phase === "exit-video";
  const isVideoShown = isOpen || isExiting;
  const isPortalVisible = isBoot || isVideoShown;

  useEffect(() => {
    if (!isBoot && !isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [isBoot, isOpen, onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <>
      <div
        aria-hidden="true"
        className={`secret-portal-flash pointer-events-none fixed inset-0 z-[75] ${flashActive ? "is-active" : ""}`}
      />

      <section
        role="dialog"
        aria-modal="true"
        aria-label={t.videoTitle}
        aria-hidden={!isPortalVisible}
        onClick={() => { if (isBoot || isOpen) onClose(); }}
        className={`fixed inset-0 z-[80] flex h-[100dvh] w-screen items-center justify-center overflow-hidden bg-[#040508] p-4 transition-opacity duration-[220ms] sm:p-8 ${
          isPortalVisible ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        {(isBoot || isOpen) && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label={t.quitVideo}
            className="fixed right-[max(1rem,env(safe-area-inset-right))] top-[max(1rem,env(safe-area-inset-top))] z-[95] inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-lg border border-cyan-400/45 bg-[#0b1018]/90 px-4 py-2 font-mono text-xs font-semibold tracking-wider text-cyan-100 shadow-[0_0_20px_rgba(0,0,0,0.85)] backdrop-blur-md transition hover:border-rose-400/70 hover:bg-rose-500/20 active:scale-95"
          >
            <span>✕</span>
            <span>{t.quitVideo}</span>
          </button>
        )}

        {isBoot && <SecretBootCanvas />}

        <div
          onClick={(e) => e.stopPropagation()}
          className={`secret-video-frame relative inline-flex max-h-[86dvh] max-w-[90vw] items-center justify-center ${
            isOpen ? "secret-video-frame-glitch opacity-100" : isExiting ? "secret-video-exit" : "pointer-events-none opacity-0"
          }`}
        >
          <video
            ref={videoRef}
            src={src}
            playsInline
            preload="auto"
            disablePictureInPicture
            disableRemotePlayback
            onEnded={() => { if (isOpen) onClose(); }}
            className={`secret-video-el block h-auto max-h-[86dvh] w-auto max-w-[90vw] select-none bg-black ${
              isVideoShown ? "secret-video-emerge" : ""
            }`}
          />

          {isVideoShown && (
            <>
              <div className="secret-video-scanlines pointer-events-none absolute inset-0" aria-hidden="true" />
              <div className="secret-video-vignette pointer-events-none absolute inset-0" aria-hidden="true" />
              {isOpen && (
                <>
                  <span className="secret-edge-hairline secret-edge-hairline-l pointer-events-none absolute" aria-hidden="true" />
                  <span className="secret-edge-hairline secret-edge-hairline-r pointer-events-none absolute" aria-hidden="true" />
                </>
              )}
            </>
          )}
        </div>
      </section>
    </>,
    document.body,
  );
}
