"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { AnimatePresence, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useSpring, type MotionValue } from "motion/react";
import { RARITY_RANK, type Rarity, type Slot } from "@/lib/types";
import { getCardVideo } from "@/lib/cardVideos";
import { useT } from "../I18nProvider";
import { sfxCharge, sfxReveal, sfxSwish } from "@/lib/sfx";
import InteractiveCard from "../InteractiveCard";
import CardBack from "./CardBack";
import RevealBackdrop from "./RevealBackdrop";

/** Révélation spéciale : uniquement pour la dernière carte, et seulement si elle est légendaire, prismatique ou unique. */
const isSpecial = (r: Rarity) => RARITY_RANK[r] >= RARITY_RANK.legendaire;

const FX: Partial<Record<Rarity, { glow: string; text: string; confetti: string[]; charge: number }>> = {
  legendaire: {
    glow: "#f5c451", text: "text-amber-300",
    confetti: ["#f5c451", "#fde68a", "#d49b35", "#ffffff"], charge: 1450,
  },
  prismatique: {
    glow: "#c4b5fd",
    text: "bg-gradient-to-r from-sky-300 via-fuchsia-300 to-amber-200 bg-clip-text text-transparent",
    confetti: ["#7dd3fc", "#f0abfc", "#fde68a", "#86efac", "#ffffff"], charge: 1750,
  },
  unique: {
    glow: "#00f0ff",
    text: "bg-gradient-to-r from-rose-400 via-cyan-200 to-cyan-400 bg-clip-text text-transparent drop-shadow-[0_0_16px_rgba(34,211,238,0.55)]",
    confetti: ["#00f0ff", "#ff2a4b", "#a5f3fc", "#ffffff", "#ff00d4"],
    charge: 2100,
  },
};

type Phase = "hidden" | "charge" | "flip" | "revealed";

/** Étape 2 — pile de cartes : chaque clic passe à la suivante ; la dernière, si L/P/U, arrive de dos et se retourne. */
export default function CardStack({ slots, emerging = false, onDone }: { slots: Slot[]; emerging?: boolean; onDone: () => void }) {
  const reduce = useReducedMotion() ?? false;
  const t = useT();
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const last = slots.length - 1;
  const special = last >= 0 && isSpecial(slots[last].card.rarity);
  const [rawPhase, setPhase] = useState<Phase>(special ? "hidden" : "revealed");
  const onFinal = special && index === last;
  // Dès que la dernière carte arrive sur le dessus, elle se charge
  const phase: Phase = rawPhase === "hidden" && onFinal ? "charge" : rawPhase;
  const fx = special ? FX[slots[last].card.rarity] : undefined;

  /** Retourne la dernière carte (fin de la charge, ou clic impatient). */
  const flip = useCallback(() => {
    setPhase((p) => (p === "hidden" || p === "charge" ? "flip" : p));
  }, []);

  // Rotation 3D de toute la pile d'un seul bloc
  const deckStageRef = useRef<HTMLDivElement>(null);
  const deckRef = useRef<HTMLDivElement>(null);
  const holdRef = useRef<{ id: number; startX: number; startY: number; baseX: number; baseY: number; w: number; h: number; t0: number; moved: boolean } | null>(null);
  const [portalActive, setPortalActive] = useState(false);
  const [portalCycle, setPortalCycle] = useState(0);
  const [portalTrigger, setPortalTrigger] = useState(0);
  const autoPlayedRef = useRef<Set<number>>(new Set());

  const handlePortalActiveChange = useCallback((active: boolean) => {
    setPortalActive(active);
    if (active) confettiRef.current?.reset();
    if (!active) setPortalCycle((c) => c + 1);
  }, []);

  const confettiCanvasRef = useRef<HTMLCanvasElement>(null);
  const confettiRef = useRef<ReturnType<typeof confetti.create> | null>(null);

  useEffect(() => {
    const canvas = confettiCanvasRef.current;
    if (!canvas) return;
    const launcher = confetti.create(canvas, { resize: true, useWorker: true });
    confettiRef.current = launcher;
    return () => {
      launcher.reset();
      confettiRef.current = null;
    };
  }, []);

  const advance = useCallback((d: number) => {
    if (portalActive) return;
    if (onFinal && phase !== "revealed") return flip();
    setDir(d);
    sfxSwish();
    setIndex((i) => i + 1);
  }, [portalActive, onFinal, phase, flip]);

  // Précharge les calques WebP du modèle Secret dès l'arrivée du paquet pour éviter tout flash au retournement
  useEffect(() => {
    if (!slots.some((s) => s.card.rarity === "unique")) return;
    for (const src of [
      "/frames/unique-base.webp",
      "/frames/unique-frame-bezel.webp",
      "/frames/unique-glitches-mid.webp",
      "/frames/unique-glitches-high.webp",
    ]) {
      const img = new Image();
      img.src = src;
    }
  }, [slots]);

  useEffect(() => {
    if (index >= slots.length) onDone();
  }, [index, slots.length, onDone]);

  // Fin de la charge : la carte se retourne toute seule
  useEffect(() => {
    if (phase !== "charge" || !fx) return;
    sfxCharge(reduce ? 300 : fx.charge);
    const t = setTimeout(flip, reduce ? 300 : fx.charge);
    return () => clearTimeout(t);
  }, [phase, fx, reduce, flip]);
  useEffect(() => {
    if (phase !== "flip" || !fx) return;
    sfxReveal(slots[last].card.rarity);
    const t1 = setTimeout(() => {
      const fire = confettiRef.current ?? confetti;
      const shoot = (x: number, angle: number) =>
        fire({ particleCount: 40, angle, spread: 68, startVelocity: 56, ticks: 140, gravity: 1.15, origin: { x, y: 0.7 }, colors: fx.confetti, disableForReducedMotion: true });
      fire({ particleCount: 65, spread: 130, startVelocity: 48, ticks: 140, gravity: 1.15, origin: { y: 0.45 }, colors: fx.confetti, disableForReducedMotion: true });
      shoot(0, 60);
      shoot(1, 120);
    }, reduce ? 0 : 380);
    const t2 = setTimeout(() => setPhase("revealed"), reduce ? 100 : 850);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [phase, fx, reduce, slots, last]);

  // Confettis quand une carte holo apparaît face visible sur le dessus de la pile
  useEffect(() => {
    if (emerging) return;
    const s = slots[index];
    if (s?.is_holo && !(index === last && special)) {
      const fire = confettiRef.current ?? confetti;
      fire({ particleCount: 65, spread: 80, ticks: 130, origin: { y: 0.55 }, colors: ["#7dd3fc", "#f0abfc", "#fde68a", "#ffffff"], disableForReducedMotion: true });
    }
  }, [emerging, index, slots, last, special]);

  useEffect(() => {
    if (emerging || portalActive) return;
    const onKey = (e: KeyboardEvent) => {
      // Laisse les touches au réglage du volume, et Espace au bouton ou lien qui a le focus
      const at = e.target instanceof Element ? e.target : null;
      if (at?.closest(e.key === " " ? "input, select, textarea, button, a" : "input, select, textarea")) return;
      if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); advance(1); }
      if (e.key === "ArrowLeft") advance(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [emerging, portalActive, advance]);

  const visible = slots.map((s, i) => ({ s, i })).filter(({ i }) => i >= index).reverse();
  const current = slots[index];
  const currentSecretVideo = current && current.card.rarity === "unique" ? getCardVideo(current.card.name) : null;
  const finalScene = onFinal && fx;
  const showInfo = current && !(onFinal && phase !== "revealed");

  // Rotation 3D de toute la pile d'un seul bloc (les cartes restent collées ensemble)
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const sx = useSpring(mx, { stiffness: 220, damping: 22 });
  const sy = useSpring(my, { stiffness: 220, damping: 22 });
  const deckTilt = useMemo(() => ({ sx, sy }), [sx, sy]);
  const deckActive = !reduce && !emerging && !portalActive && !(onFinal && phase !== "revealed");
  const MAX_DECK_TILT_DEG = 22;

  // Lance automatiquement l'animation vidéo 2 secondes après l'apparition d'une carte Secrète
  useEffect(() => {
    if (emerging || portalActive || (onFinal && phase !== "revealed") || !currentSecretVideo) return;
    if (autoPlayedRef.current.has(index)) return;
    const timer = setTimeout(() => {
      autoPlayedRef.current.add(index);
      mx.set(0.5);
      my.set(0.5);
      setPortalTrigger((n) => n + 1);
    }, 2000);
    return () => clearTimeout(timer);
  }, [emerging, portalActive, onFinal, phase, currentSecretVideo, index, mx, my]);

  const syncDeck = useCallback((nx: number, ny: number) => {
    const el = deckRef.current;
    if (!el) return;
    const rx = deckActive ? (0.5 - ny) * (MAX_DECK_TILT_DEG * 2) : 0;
    const ry = deckActive ? (nx - 0.5) * (MAX_DECK_TILT_DEG * 2) : 0;
    el.style.setProperty("--deck-rx", `${rx.toFixed(2)}deg`);
    el.style.setProperty("--deck-ry", `${ry.toFixed(2)}deg`);
  }, [deckActive]);

  useEffect(() => {
    if (!deckActive) {
      mx.set(0.5);
      my.set(0.5);
    }
    syncDeck(sx.get(), sy.get());
  }, [deckActive, mx, my, sx, sy, syncDeck]);

  useMotionValueEvent(sx, "change", (x) => syncDeck(x, sy.get()));
  useMotionValueEvent(sy, "change", (y) => syncDeck(sx.get(), y));

  const resetDeck = () => {
    holdRef.current = null;
    mx.set(0.5);
    my.set(0.5);
  };

  const onDeckDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (emerging || portalActive) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const r = deckStageRef.current?.getBoundingClientRect();
    if (!r) return;
    holdRef.current = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseX: e.pointerType === "mouse" ? mx.get() : 0.5,
      baseY: e.pointerType === "mouse" ? my.get() : 0.5,
      w: Math.max(80, r.width),
      h: Math.max(80, r.height),
      t0: performance.now(),
      moved: false,
    };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ }
  };

  const onDeckMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const hold = holdRef.current;
    if (hold && hold.id === e.pointerId) {
      const dx = e.clientX - hold.startX;
      const dy = e.clientY - hold.startY;
      if (Math.hypot(dx, dy) > 10) {
        hold.moved = true;
      }
      if (deckActive) {
        mx.set(Math.min(1, Math.max(0, hold.baseX + dx / (hold.w * 0.65))));
        my.set(Math.min(1, Math.max(0, hold.baseY + dy / (hold.h * 0.65))));
      }
      return;
    }
    if (!deckActive || e.pointerType !== "mouse") return;
    const r = deckStageRef.current?.getBoundingClientRect();
    if (!r) return;
    mx.set(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
    my.set(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
  };

  const onDeckUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const hold = holdRef.current;
    if (!hold || hold.id !== e.pointerId) return;
    holdRef.current = null;
    if (e.pointerType !== "mouse") {
      mx.set(0.5);
      my.set(0.5);
    }
    // Appui simple et bref → carte suivante ; appui maintenu / glissé → rotation 3D de toute la pile
    if (!hold.moved && performance.now() - hold.t0 < 260) advance(1);
  };

  return (
    <div className="booster-top flex w-full touch-manipulation flex-col items-center gap-4 sm:gap-6">
      <canvas ref={confettiCanvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 h-full w-full" />

      {/* Arrière-plan sur mesure (couleurs & formes de la carte révélée) */}
      <AnimatePresence>
        {finalScene && !portalActive && <RevealBackdrop rarity={slots[last].card.rarity} phase={phase} reduce={reduce} />}
      </AnimatePresence>

      <p className={`relative h-5 text-sm text-zinc-400 transition-opacity duration-300 ${emerging || portalActive ? "opacity-0" : "opacity-100"} ${finalScene ? "z-40" : ""}`}>
        {t.open.cardOf(Math.min(index + 1, slots.length), slots.length)}
      </p>

      <motion.div
        ref={deckStageRef}
        initial={emerging && !reduce ? { y: 42, scale: 0.88, opacity: 0 } : false}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        transition={reduce
          ? { duration: 0.01 }
          : {
              y: { duration: 0.68, ease: [0.22, 1, 0.36, 1] },
              scale: { duration: 0.68, ease: [0.22, 1, 0.36, 1] },
              opacity: { duration: 0.14 },
            }}
        onPointerDown={onDeckDown}
        onPointerMove={onDeckMove}
        onPointerUp={onDeckUp}
        onPointerCancel={resetDeck}
        onPointerLeave={() => { if (!holdRef.current) resetDeck(); }}
        onContextMenu={(e) => e.preventDefault()}
        onDragStart={(e) => e.preventDefault()}
        className={`deck-3d-stage relative aspect-[3/4] booster-w select-none touch-none ${emerging ? "pointer-events-none" : "cursor-pointer"} ${finalScene ? "z-40" : ""}`}
      >
        <div ref={deckRef} className="deck-3d relative h-full w-full">
          <AnimatePresence custom={dir}>
            {visible.map(({ s, i }) => (
              <StackCard key={i} slot={s} depth={i - index} dir={dir} deckTilt={deckTilt}
                portalCycle={i === index ? portalCycle : 0}
                portalTrigger={i === index ? portalTrigger : 0}
                onPortalActiveChange={i === index ? handlePortalActiveChange : undefined}
                hideBehind={current?.card.rarity === "prismatique"}
                final={i === last && special ? { phase, fx: fx!, reduce } : undefined} />
            ))}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* Hauteur fixe : l'annonce de rareté ne pousse pas le bouton */}
      <div className={`relative flex h-[4.25rem] flex-col items-center justify-start text-center transition-opacity duration-300 ${emerging || portalActive ? "pointer-events-none opacity-0" : "opacity-100"} ${finalScene ? "z-40" : ""}`}>
        {finalScene && phase === "revealed" && current ? (
          <motion.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 12 }}>
            <p className={`font-serif text-3xl font-black uppercase tracking-widest sm:text-4xl ${fx.text}`}>{t.rarity[current.card.rarity]} !</p>
            <p className="mt-1 text-sm text-zinc-300">{current.card.name}</p>
          </motion.div>
        ) : showInfo ? (
          <p className="text-sm">
            <span className="font-semibold text-amber-300">{t.rarity[current.card.rarity]}</span>
            <span className="text-zinc-400"> — {current.card.name}</span>
          </p>
        ) : null}
      </div>

      <button type="button" onClick={() => advance(1)} disabled={emerging || portalActive}
        className={`relative rounded-lg border border-zinc-700 px-5 py-2 text-sm transition-opacity duration-300 hover:bg-zinc-900 ${emerging || portalActive ? "pointer-events-none opacity-0" : "opacity-100"} ${finalScene ? "z-40 bg-zinc-950" : ""}`}>
        {onFinal && phase !== "revealed" ? t.open.flip : index >= last ? t.open.seeRecap : t.open.next}
      </button>
    </div>
  );
}

type Final = { phase: Phase; fx: NonNullable<(typeof FX)[Rarity]>; reduce: boolean };

function StackCard({ slot, depth, dir, deckTilt, portalCycle, portalTrigger, onPortalActiveChange, hideBehind, final }: {
  slot: Slot;
  depth: number;
  dir: number;
  deckTilt: { sx: MotionValue<number>; sy: MotionValue<number> };
  portalCycle: number;
  portalTrigger: number;
  onPortalActiveChange?: (active: boolean) => void;
  hideBehind?: boolean;
  final?: Final;
}) {
  const isTop = depth === 0;
  const faceDown = final && final.phase !== "revealed";

  return (
    <motion.div
      className="absolute inset-0"
      style={{ zIndex: 10 - depth, transformStyle: "preserve-3d" }}
      initial={false}
      animate={{ opacity: depth > 0 && hideBehind ? 0 : 1, y: 0, z: -depth * 7, scale: 1 }}
      variants={{ exit: (d: number) => ({ x: d * 520, rotate: d * 18, opacity: 0, transition: { duration: 0.35 } }) }}
      exit="exit"
      custom={dir}
      transition={{ type: "spring", stiffness: 260, damping: 26 }}
    >
      <div className="relative h-full w-full" style={{ transformStyle: "preserve-3d" }}>
        {faceDown && isTop ? (
          <FlipCard slot={slot} final={final} />
        ) : faceDown ? (
          <CardBack />
        ) : (
          <InteractiveCard
            key={isTop ? portalCycle : 0}
            card={slot.card}
            holo={slot.is_holo}
            tilt={isTop}
            externalTilt={isTop ? deckTilt : undefined}
            enableVideoPortal={isTop}
            portalTrigger={isTop ? portalTrigger : 0}
            onPortalActiveChange={isTop ? onPortalActiveChange : undefined}
          />
        )}
      </div>
    </motion.div>
  );
}

/** Dernière carte : charge élégante puis retournement 3D propre à chaque rareté (Légendaire, Prismatique, Secrète). */
function FlipCard({ slot, final }: { slot: Slot; final: Final }) {
  const { phase, fx, reduce } = final;
  const rarity = slot.card.rarity;
  const charging = phase === "charge" || phase === "hidden";

  const chargeAnim = reduce
    ? { rotateY: 0 }
    : rarity === "legendaire"
      ? { rotateY: 0, y: [0, -7, 0], scale: [1, 1.03, 1] }
      : rarity === "prismatique"
        ? { rotateY: [0, -6, 6, 0], y: [0, -5, 0], scale: [1, 1.04, 1] }
        : { rotateY: 0, y: [0, -9, 0], scale: [1, 1.04, 1] };

  const flipAnim =
    rarity === "legendaire"
      ? { rotateY: 180, rotateX: reduce ? 0 : [0, 8, 0], y: reduce ? 0 : [0, -14, 0], scale: reduce ? 1 : [1, 1.12, 1] }
      : rarity === "prismatique"
        ? { rotateY: 180, rotateZ: reduce ? 0 : [0, -3.5, 0], y: reduce ? 0 : [0, -10, 0], scale: reduce ? 1 : [1, 1.15, 1] }
        : { rotateY: 180, y: reduce ? 0 : [0, -12, 0], scale: reduce ? 1 : [1, 1.14, 1] };

  return (
    <div className="relative h-full w-full" style={{ transformStyle: "preserve-3d" }}>
      {/* Halo de rareté derrière la carte (conteneur Z fixe pour que Motion n'écrase pas translateZ) */}
      <div className="pointer-events-none absolute -inset-6" style={{ transform: "translateZ(-260px) scale(1.28)" }}>
        <motion.div
          aria-hidden
          className="h-full w-full rounded-[10%] blur-2xl"
          style={{ background: fx.glow }}
          animate={charging
            ? { opacity: reduce ? 0.45 : [0.18, 0.65, 0.25, 0.8], scale: reduce ? 1 : [0.95, 1.06, 0.98, 1.08] }
            : { opacity: [0.85, 0.95, 0.55], scale: [1.08, 1.28, 1.1] }}
          transition={charging ? { duration: 1.4, repeat: Infinity, repeatType: "mirror" } : { duration: 0.9 }}
        />
      </div>

      <motion.div
        className="relative h-full w-full"
        style={{ transformStyle: "preserve-3d" }}
        initial={{ rotateY: 0 }}
        animate={charging ? chargeAnim : flipAnim}
        transition={charging
          ? { duration: rarity === "unique" ? 1.5 : 1.1, repeat: Infinity, ease: "easeInOut" }
          : { duration: reduce ? 0.01 : rarity === "unique" ? 0.95 : 0.85, ease: [0.16, 1, 0.3, 1] }}
      >
        <div
          className="absolute inset-0"
          style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", transform: "translateZ(1px)" }}
        >
          <CardBack />
        </div>
        <div
          className="absolute inset-0"
          style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", transform: "rotateY(180deg) translateZ(1px)" }}
        >
          <InteractiveCard card={slot.card} holo={slot.is_holo} tilt={false} />
        </div>
      </motion.div>
    </div>
  );
}
