"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { AnimatePresence, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useSpring, type MotionValue } from "motion/react";
import { RARITY_RANK, type Rarity, type Slot } from "@/lib/types";
import { useT } from "../I18nProvider";
import { sfxCharge, sfxReveal, sfxSwish } from "@/lib/sfx";
import InteractiveCard from "../InteractiveCard";
import CardBack from "./CardBack";

/** Révélation spéciale : uniquement pour la dernière carte, et seulement si elle est légendaire, prismatique ou unique. */
const isSpecial = (r: Rarity) => RARITY_RANK[r] >= RARITY_RANK.legendaire;

const FX: Partial<Record<Rarity, { glow: string; rays: string; text: string; confetti: string[]; charge: number }>> = {
  legendaire: {
    glow: "#f5c451", rays: "rgba(245,196,81,0.28)", text: "text-amber-300",
    confetti: ["#f5c451", "#fde68a", "#ffffff"], charge: 1500,
  },
  prismatique: {
    glow: "#c4b5fd", rays: "rgba(196,181,253,0.3)",
    text: "bg-gradient-to-r from-sky-300 via-fuchsia-300 to-amber-200 bg-clip-text text-transparent",
    confetti: ["#7dd3fc", "#f0abfc", "#fde68a", "#86efac", "#ffffff"], charge: 1900,
  },
  unique: {
    glow: "#ef4444", rays: "rgba(255,255,255,0.3)", text: "text-white",
    confetti: ["#ffffff", "#f5c451", "#ef4444"], charge: 2600,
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

  const advance = useCallback((d: number) => {
    if (onFinal && phase !== "revealed") return flip();
    setDir(d);
    sfxSwish();
    setIndex((i) => i + 1);
  }, [onFinal, phase, flip]);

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
      const shoot = (x: number, angle: number) =>
        confetti({ particleCount: 140, angle, spread: 70, startVelocity: 60, origin: { x, y: 0.7 }, colors: fx.confetti, disableForReducedMotion: true });
      confetti({ particleCount: 200, spread: 140, startVelocity: 50, origin: { y: 0.45 }, colors: fx.confetti, disableForReducedMotion: true });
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
      confetti({ particleCount: 120, spread: 80, origin: { y: 0.55 }, colors: ["#7dd3fc", "#f0abfc", "#fde68a", "#ffffff"] });
    }
  }, [emerging, index, slots, last, special]);

  useEffect(() => {
    if (emerging) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); advance(1); }
      if (e.key === "ArrowLeft") advance(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [emerging, advance]);

  const visible = slots.map((s, i) => ({ s, i })).filter(({ i }) => i >= index).reverse();
  const current = slots[index];
  const finalScene = onFinal && fx;
  const showInfo = current && !(onFinal && phase !== "revealed");

  // Rotation 3D de toute la pile d'un seul bloc (les cartes restent collées ensemble)
  const deckStageRef = useRef<HTMLDivElement>(null);
  const deckRef = useRef<HTMLDivElement>(null);
  const holdRef = useRef<{ id: number; startX: number; startY: number; baseX: number; baseY: number; w: number; h: number; t0: number; moved: boolean } | null>(null);
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const sx = useSpring(mx, { stiffness: 220, damping: 22 });
  const sy = useSpring(my, { stiffness: 220, damping: 22 });
  const deckTilt = useMemo(() => ({ sx, sy }), [sx, sy]);
  const deckActive = !reduce && !emerging && !(onFinal && phase !== "revealed");
  const MAX_DECK_TILT_DEG = 22;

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
    if (emerging) return;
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
      if (Math.hypot(dx, dy) > 10) hold.moved = true;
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
      {/* Assombrissement + rayons pendant la révélation finale */}
      <AnimatePresence>
        {finalScene && (
          <motion.div key="final-bg" aria-hidden className="pointer-events-none fixed inset-0 z-30 overflow-hidden bg-black/85"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
            <motion.div className="absolute left-1/2 top-1/2 h-[220vmax] w-[220vmax] -translate-x-1/2 -translate-y-1/2"
              style={{
                background: `repeating-conic-gradient(from 0deg, ${fx.rays} 0deg 6deg, transparent 6deg 18deg)`,
                maskImage: "radial-gradient(circle, black 0, transparent 38%)", WebkitMaskImage: "radial-gradient(circle, black 0, transparent 38%)",
              }}
              animate={{ rotate: 360, opacity: phase === "revealed" || phase === "flip" ? 1 : 0.25, scale: phase === "charge" ? 0.8 : 1 }}
              transition={{ rotate: { duration: 26, repeat: Infinity, ease: "linear" }, opacity: { duration: 0.6 }, scale: { duration: 0.6 } }} />
            {phase === "flip" && (
              <motion.div className="absolute inset-0 bg-white" initial={{ opacity: 0 }} animate={{ opacity: [0, 0.95, 0] }} transition={{ duration: 0.7, times: [0, 0.45, 1] }} />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <p className={`relative h-5 text-sm text-zinc-400 transition-opacity duration-300 ${emerging ? "opacity-0" : "opacity-100"} ${finalScene ? "z-40" : ""}`}>
        {t.open.cardOf(Math.min(index + 1, slots.length), slots.length)} · {finalScene && phase !== "revealed" ? t.open.lastCard : t.open.tapToNext}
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
                hideBehind={current?.card.rarity === "prismatique"}
                final={i === last && special ? { phase, fx: fx!, reduce } : undefined} />
            ))}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* Hauteur fixe : l'annonce de rareté ne pousse pas le bouton */}
      <div className={`relative flex h-[4.25rem] flex-col items-center justify-start text-center transition-opacity duration-300 ${emerging ? "opacity-0" : "opacity-100"} ${finalScene ? "z-40" : ""}`}>
        {finalScene && phase === "revealed" && current ? (
          <motion.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 12 }}>
            <p className={`font-serif text-3xl font-black uppercase tracking-widest sm:text-4xl ${fx.text}`}>{t.rarity[current.card.rarity]} !</p>
            <p className="mt-1 text-sm text-zinc-300">
              {current.card.name}
              {current.is_holo && <span className="font-semibold text-sky-300"> · ✦ Holo</span>}
            </p>
          </motion.div>
        ) : showInfo ? (
          <p className="text-sm">
            <span className="font-semibold text-amber-300">{t.rarity[current.card.rarity]}</span>
            {current.is_holo && <span className="font-semibold text-sky-300"> · ✦ Holo</span>}
            <span className="text-zinc-400"> — {current.card.name}</span>
          </p>
        ) : null}
      </div>

      <button type="button" onClick={() => advance(1)} disabled={emerging}
        className={`relative rounded-lg border border-zinc-700 px-5 py-2 text-sm transition-opacity duration-300 hover:bg-zinc-900 ${emerging ? "pointer-events-none opacity-0" : "opacity-100"} ${finalScene ? "z-40 bg-zinc-950" : ""}`}>
        {onFinal && phase !== "revealed" ? t.open.flip : index >= last ? t.open.seeRecap : t.open.next}
      </button>
    </div>
  );
}

type Final = { phase: Phase; fx: NonNullable<(typeof FX)[Rarity]>; reduce: boolean };

function StackCard({ slot, depth, dir, deckTilt, hideBehind, final }: {
  slot: Slot; depth: number; dir: number; deckTilt: { sx: MotionValue<number>; sy: MotionValue<number> }; hideBehind?: boolean; final?: Final;
}) {
  const t = useT();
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
          <>
            <InteractiveCard card={slot.card} holo={slot.is_holo} tilt={isTop} externalTilt={isTop ? deckTilt : undefined} />
            <div className="pointer-events-none absolute -right-2 -top-2 z-20 flex flex-col items-end gap-1">
              {slot.is_new && (
                <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-bold text-zinc-950 shadow">{t.open.isNew}</span>
              )}
              {slot.is_holo && (
                <span className="rounded-full bg-gradient-to-r from-sky-300 via-fuchsia-300 to-amber-200 px-2.5 py-0.5 text-xs font-bold text-zinc-950 shadow">
                  ✦ HOLO
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </motion.div>
  );
}

/** Dernière carte : de dos, elle tremble et se charge de lumière, puis se retourne. */
function FlipCard({ slot, final }: { slot: Slot; final: Final }) {
  const { phase, fx, reduce } = final;
  const charging = phase === "charge" || phase === "hidden";

  return (
    <div className="relative h-full w-full" style={{ perspective: 1200 }}>
      {/* Halo de rareté derrière la carte */}
      <motion.div aria-hidden className="absolute -inset-6 rounded-[10%] blur-2xl"
        style={{ background: fx.glow }}
        animate={charging
          ? { opacity: reduce ? 0.5 : [0.15, 0.7, 0.3, 0.9], scale: reduce ? 1 : [0.95, 1.05, 1, 1.1] }
          : { opacity: [0.9, 1, 0.7], scale: [1.1, 1.35, 1.15] }}
        transition={charging ? { duration: 1.2, repeat: Infinity, repeatType: "mirror" } : { duration: 0.9 }} />

      <motion.div className="relative h-full w-full" style={{ transformStyle: "preserve-3d" }}
        initial={{ rotateY: 0 }}
        animate={charging
          ? { rotateY: 0, x: reduce ? 0 : [0, -3, 3, -4, 4, -2, 0], rotate: reduce ? 0 : [0, -0.8, 0.8, 0] }
          : { rotateY: 180, scale: [1, 1.18, 1], x: 0, rotate: 0 }}
        transition={charging
          ? { duration: 0.45, repeat: Infinity }
          : { duration: reduce ? 0.01 : 0.85, ease: [0.2, 0.8, 0.2, 1] }}>
        <div className="absolute inset-0 [backface-visibility:hidden]">
          <CardBack />
        </div>
        <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)]">
          <InteractiveCard card={slot.card} holo={slot.is_holo} tilt={false} />
        </div>
      </motion.div>
    </div>
  );
}
