"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useMotionValue, useMotionValueEvent, useReducedMotion, useSpring, type MotionValue } from "motion/react";
import type { Card as CardT } from "@/lib/types";
import { getCardVideo } from "@/lib/cardVideos";
import {
  getVolume,
  isMuted,
  preloadSecretSfx,
  sfxSecretBoot,
  sfxSecretImpact,
  sfxSecretPortalIn,
  sfxSecretPortalOut,
  sfxSecretStop,
  unlockAudio,
} from "@/lib/sfx";
import Card from "./Card";
import { CardTiltContext, type TiltState } from "./card/CardTiltContext";
import { useT } from "./I18nProvider";
import SecretVideoPortal, { type PortalPhase } from "./card/SecretVideoPortal";

type Props = {
  card: Pick<CardT, "name" | "image_url" | "rarity">;
  /** Affiche la variante Holo (bordure dorée métallique + micro-relief Displate). */
  holo: boolean;
  /** Inclinaison 3D au survol / toucher. */
  tilt?: boolean;
  /** Tilt piloté par un parent (ex. pile entière de cartes qui tourne d'un bloc). */
  externalTilt?: { sx: MotionValue<number>; sy: MotionValue<number> };
  /** Active le portail vidéo au clic sur une carte Secrète possédant une vidéo. */
  enableVideoPortal?: boolean;
  /** Déclencheur externe (ex. ouverture automatique dans le booster) : incrémenter pour lancer le portail. */
  portalTrigger?: number;
  /** Notifie le parent quand la séquence portail (zoom / lecteur vidéo / dézoom) est active. */
  onPortalActiveChange?: (active: boolean) => void;
  className?: string;
};

const MAX_TILT_DEG = 20;
const IMPACT_DELAY_MS = 170;
const ZOOM_DURATION_MS = 1300;
const BOOT_ERROR_MS = 1850;

/**
 * Carte interactive : pilote l'inclinaison 3D uniquement sur `.card-3d-body` via des
 * variables CSS (`--rx`, `--ry`, `--mx`, `--my`, `--holo-angle`) pour laisser `.card-vfx-back`
 * fixe derrière, et partage le tilt lissé avec `HoloReliefPhoto`.
 * Sur les cartes Secrètes avec vidéo (dans l'inspecteur), un clic/tap déclenche la séquence
 * Impact Glitch -> Zoom Portail (1,3 s) -> Lecteur vidéo plein écran -> Dézoom inverse.
 */
export default function InteractiveCard({
  card,
  holo,
  tilt = true,
  externalTilt,
  enableVideoPortal = false,
  portalTrigger = 0,
  onPortalActiveChange,
  className = "",
}: Props) {
  const reduce = useReducedMotion();
  const t = useT();
  const active = tilt && !reduce;
  const selfControlled = active && !externalTilt;
  const videoUrl = enableVideoPortal && card.rarity === "unique" ? getCardVideo(card.name) : null;

  const [dragging, setDragging] = useState(false);
  const [phase, setPhase] = useState<PortalPhase>("idle");
  const [zoomed, setZoomed] = useState(false);
  const [fadedOut, setFadedOut] = useState(false);
  const [flashActive, setFlashActive] = useState(false);

  const hostRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const tiltRef = useRef<TiltState>({ x: 0.5, y: 0.5 });
  const holdRef = useRef<{
    id: number;
    startX: number;
    startY: number;
    baseX: number;
    baseY: number;
    w: number;
    h: number;
    startTime: number;
    moved: boolean;
  } | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) clearTimeout(id);
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(fn, ms);
    timersRef.current.push(id);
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

  useEffect(() => {
    if (videoUrl) preloadSecretSfx();
  }, [videoUrl]);

  useEffect(() => {
    return () => {
      clearTimers();
      sfxSecretStop();
      const v = videoRef.current;
      if (v) {
        v.pause();
        v.removeAttribute("src");
        v.load();
      }
    };
  }, [clearTimers]);

  useMotionValueEvent(sx, "change", (x) => syncVars(x, sy.get()));
  useMotionValueEvent(sy, "change", (y) => syncVars(sx.get(), y));

  const resetTilt = useCallback(() => {
    holdRef.current = null;
    setDragging(false);
    mx.set(0.5);
    my.set(0.5);
  }, [mx, my]);

  const openPortal = useCallback((fromUserGesture = true) => {
    if (!videoUrl || phase !== "idle") return;
    unlockAudio();
    clearTimers();
    holdRef.current = null;
    setDragging(false);
    mx.set(0.5);
    my.set(0.5);
    onPortalActiveChange?.(true);

    const impactMs = reduce ? 0 : IMPACT_DELAY_MS;
    const zoomMs = reduce ? 120 : ZOOM_DURATION_MS;

    // Monte le portail vidéo de façon synchrone sur geste utilisateur pour déverrouiller l'audio
    if (fromUserGesture) {
      flushSync(() => {
        setPhase("impact");
      });
    } else {
      setPhase("impact");
    }

    if (!reduce) {
      sfxSecretImpact(impactMs + zoomMs);
    }

    const v = videoRef.current;
    if (v) {
      v.muted = isMuted();
      v.volume = 0;
      v.currentTime = 0;
      v.play().catch(() => {
        v.muted = true;
        v.play().catch(() => {});
      });
    }

    schedule(() => {
      setZoomed(true);
      setPhase("zoom-in");
      if (!reduce) {
        sfxSecretPortalIn(zoomMs);
      }

      schedule(() => {
        setFlashActive(true);
      }, Math.round(zoomMs * 0.76));

      schedule(() => {
        setFadedOut(true);
        setPhase("boot");

        schedule(() => {
          setFlashActive(false);
        }, 160);

        const bootMs = reduce ? 120 : BOOT_ERROR_MS;
        if (!reduce) {
          sfxSecretBoot(bootMs);
        }
        schedule(() => {
          sfxSecretStop();
          setPhase("open");
          const vid = videoRef.current;
          if (vid) {
            vid.currentTime = 0;
            vid.volume = getVolume();
            if (vid.paused) {
              vid.play().catch(() => {});
            }
          }
        }, bootMs);
      }, Math.round(zoomMs * 0.92));
    }, impactMs);
  }, [videoUrl, phase, clearTimers, mx, my, onPortalActiveChange, reduce, schedule]);

  const closePortal = useCallback(() => {
    if (phase !== "open" && phase !== "boot") return;
    clearTimers();
    sfxSecretStop();
    if (!reduce) {
      sfxSecretPortalOut();
    }
    const zoomMs = reduce ? 120 : ZOOM_DURATION_MS;

    if (phase === "boot") {
      const v = videoRef.current;
      if (v) {
        v.pause();
        v.removeAttribute("src");
        v.load();
      }
      setFlashActive(true);
      setPhase("zoom-out");
      schedule(() => {
        setFadedOut(false);
        setFlashActive(false);
        setZoomed(false);
        schedule(() => {
          setPhase("idle");
          onPortalActiveChange?.(false);
        }, Math.round(zoomMs * 0.92));
      }, 140);
      return;
    }

    // Phase « open » : fige sur la dernière image, rétracte la vidéo vers la faille, puis dézoome
    const v = videoRef.current;
    if (v) v.pause();

    const exitMs = reduce ? 90 : 380;
    setPhase("exit-video");

    schedule(() => {
      setFlashActive(true);
    }, Math.round(exitMs * 0.72));

    schedule(() => {
      const vid = videoRef.current;
      if (vid) {
        vid.removeAttribute("src");
        vid.load();
      }
      setPhase("zoom-out");
      setFadedOut(false);
      setFlashActive(false);
      setZoomed(false);

      schedule(() => {
        setPhase("idle");
        onPortalActiveChange?.(false);
      }, Math.round(zoomMs * 0.92));
    }, exitMs);
  }, [phase, clearTimers, reduce, schedule, onPortalActiveChange]);

  const lastTriggerRef = useRef(portalTrigger);
  useEffect(() => {
    if (portalTrigger > 0 && portalTrigger !== lastTriggerRef.current) {
      lastTriggerRef.current = portalTrigger;
      openPortal(false);
    }
  }, [portalTrigger, openPortal]);

  function onDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!selfControlled || phase !== "idle" || (e.pointerType === "mouse" && e.button !== 0)) return;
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
      startTime: performance.now(),
      moved: false,
    };
    setDragging(true);
  }

  function onMove(e: React.PointerEvent) {
    if (!selfControlled || phase !== "idle" || holdRef.current || e.pointerType !== "mouse") return;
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
      if (Math.hypot(dx, dy) >= 10) hold.moved = true;
      const nx = hold.baseX + dx / (hold.w * 0.65);
      const ny = hold.baseY + dy / (hold.h * 0.65);
      mx.set(Math.min(1, Math.max(0, nx)));
      my.set(Math.min(1, Math.max(0, ny)));
    };
    const onWinEnd = (e: PointerEvent) => {
      const hold = holdRef.current;
      if (!hold || hold.id !== e.pointerId) return;
      const isTap = e.type === "pointerup" && !hold.moved && performance.now() - hold.startTime < 450;
      holdRef.current = null;
      setDragging(false);
      if (e.type === "pointercancel" || e.pointerType !== "mouse") {
        mx.set(0.5);
        my.set(0.5);
      }
      if (isTap && videoUrl && phase === "idle") {
        openPortal();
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
  }, [dragging, mx, my, resetTilt, videoUrl, phase, openPortal]);

  const portalProps = videoUrl && selfControlled
    ? {
        role: "button" as const,
        tabIndex: 0,
        "aria-label": t.collection.openVideo(card.name),
        onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openPortal();
          }
        },
      }
    : {};

  const isZoomProxy = phase !== "idle";
  const corruptionMode: "in" | "out" | null =
    phase === "impact" || phase === "zoom-in"
      ? "in"
      : phase === "zoom-out" && !fadedOut
        ? "out"
        : null;

  const preserveExternal3d = externalTilt && phase === "idle" ? { transformStyle: "preserve-3d" as const } : undefined;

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
        {...portalProps}
        className={`relative ${videoUrl && selfControlled ? "cursor-pointer" : ""} ${selfControlled ? "select-none touch-none" : ""} ${className}`}
      >
        <div
          style={preserveExternal3d}
          className={
            phase !== "idle"
              ? `card-secret-zoom-rig ${zoomed ? "is-zooming-in" : ""} ${fadedOut ? "is-faded-out" : ""}`
              : ""
          }
        >
          <div style={preserveExternal3d} className={phase === "impact" ? "secret-impact-glitch" : ""}>
            <Card
              key={isZoomProxy ? "portal-proxy" : "interactive-live"}
              title={card.name}
              imageUrl={card.image_url}
              rarity={card.rarity}
              isHolo={holo}
              interactive={isZoomProxy ? false : tilt}
              corruptionMode={corruptionMode}
            />
          </div>
        </div>
      </div>

      {videoUrl && phase !== "idle" && (
        <SecretVideoPortal
          src={videoUrl}
          phase={phase}
          flashActive={flashActive}
          videoRef={videoRef}
          onClose={closePortal}
        />
      )}
    </CardTiltContext.Provider>
  );
}
