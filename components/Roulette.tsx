"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import confetti from "canvas-confetti";
import { animate, motion, useMotionTemplate, useMotionValue, useMotionValueEvent, useReducedMotion, type AnimationPlaybackControls } from "motion/react";
import { spinRoulette } from "@/app/trades/actions";
import { cardNo, RARITY_RANK, ROULETTE_OUTCOMES, type RouletteOutcome, type RouletteTier, type Slot } from "@/lib/types";
import { sfxCharge, sfxLose, sfxReveal, sfxSwish, sfxTick, unlockAudio } from "@/lib/sfx";
import Card from "./Card";
import CardInspector from "./CardInspector";
import CoinIcon from "./CoinIcon";
import { useT } from "./I18nProvider";

const SPIN_S = 5.5;
/** Cases visibles de chaque côté du repère : elles sont reprises au lancer suivant pour que la bande ne saute pas. */
const SIDE = 5;
const WIN = 50;
const IDLE: RouletteOutcome[] = ["rare", "perdu", "epique", "commun", "legendaire", "unique", "prismatique", "commun", "epique", "perdu", "rare"];

type Phase = "idle" | "waiting" | "rolling" | "landed" | "done";
type Result = { outcome: RouletteOutcome; slot: Slot | null };

function draw(weights: number[]): RouletteOutcome {
  let roll = Math.random() * 10000;
  return ROULETTE_OUTCOMES.find((_, i) => (roll -= weights[i]) < 0) ?? "perdu";
}

/** Roulette du Market. Le résultat vient de la base : la bande ne fait que s'arrêter dessus. */
export default function Roulette({ tiers, coins, onCoins }: { tiers: RouletteTier[]; coins: number; onCoins: (n: number) => void }) {
  const t = useT();
  const r = t.roulette;
  const reduce = useReducedMotion() ?? false;
  const [bet, setBet] = useState(tiers[0].bet);
  const [phase, setPhase] = useState<Phase>("idle");
  const [tiles, setTiles] = useState(IDLE);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inspect, setInspect] = useState(false);
  const closeInspect = useCallback(() => setInspect(false), []);
  // Chances figées pendant le lancer : une Secrète gagnée les modifie, ce qui trahirait le résultat.
  const [frozen, setFrozen] = useState<RouletteTier[] | null>(null);

  const pos = useMotionValue(SIDE);
  const transform = useMotionTemplate`translateX(calc(${pos} * var(--tile-step) * -1))`;
  const controls = useRef<AnimationPlaybackControls | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const alive = useRef(true);
  const lastTile = useRef(SIDE);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      controls.current?.stop();
      clearTimeout(timer.current);
    };
  }, []);

  useMotionValueEvent(pos, "change", (v) => {
    const tile = Math.round(v);
    if (tile === lastTile.current) return;
    lastTile.current = tile;
    if (controls.current) sfxTick();
  });

  const busy = phase === "waiting" || phase === "rolling" || phase === "landed";
  const shown = (frozen ?? tiers).find((x) => x.bet === bet) ?? tiers[0];
  const visible = phase === "done" ? result : null;

  function reveal(res: Result) {
    setPhase("done");
    setFrozen(null);
    if (!res.slot) {
      sfxLose();
      return;
    }
    const rank = RARITY_RANK[res.slot.card.rarity];
    if (rank >= RARITY_RANK.epique) sfxReveal(res.slot.card.rarity);
    else sfxSwish();
    if (rank >= RARITY_RANK.prismatique) {
      void confetti({
        particleCount: 130, spread: 85, startVelocity: 38, origin: { y: 0.45 }, disableForReducedMotion: true,
        colors: res.slot.card.rarity === "unique" ? ["#00f0ff", "#ff2a4b", "#ffffff"] : ["#7dd3fc", "#f0abfc", "#fde68a", "#ffffff"],
      });
    }
  }

  async function spin() {
    if (busy || coins < bet) return;
    unlockAudio();
    setError(null);
    setFrozen(tiers);
    setPhase("waiting");
    const res = await spinRoulette(bet).catch(() => ({ error: "unknown" as const, raw: "network" }));
    if (!alive.current) return;
    if (!("ok" in res) || !res.ok) {
      setPhase("idle");
      setResult(null);
      setFrozen(null);
      const code = res.error;
      setError(code === "insufficient" ? t.trades.marketErrInsufficient : code === "bet" ? r.errBet : code === "sql" ? r.sql : t.trades.err.unknown(res.raw ?? "?"));
      return;
    }

    onCoins(res.coins);
    const next: Result = { outcome: res.outcome, slot: res.slot };
    const at = Math.round(pos.get());
    const strip = Array.from({ length: WIN + SIDE + 1 }, (_, i) => tiles[at - SIDE + i] ?? draw(shown.weights));
    // Au-delà des cases déjà à l'écran, tout est tiré avec les chances de la mise choisie.
    for (let i = SIDE * 2 + 1; i < strip.length; i++) strip[i] = draw(shown.weights);
    strip[WIN] = next.outcome;
    controls.current = null;
    pos.set(pos.get() - at + SIDE);
    setTiles(strip);
    setResult(next);

    if (reduce) {
      pos.set(WIN);
      reveal(next);
      return;
    }
    setPhase("rolling");
    sfxCharge(700);
    const run = animate(pos, WIN + (Math.random() - 0.5) * 0.7, { duration: SPIN_S, ease: [0.12, 0.72, 0.08, 1] });
    controls.current = run;
    await run;
    if (!alive.current) return;
    setPhase("landed");
    timer.current = setTimeout(() => reveal(next), 650);
  }

  const won = visible?.slot ?? null;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 sm:items-end">
        <div className="max-w-xl">
          <h2 className="text-2xl font-semibold">{r.title}</h2>
          <p className="mt-1 text-sm text-zinc-400">{r.subtitle}</p>
        </div>
        <div className="shrink-0 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3.5 py-2 text-sm">
          <p className="text-[11px] uppercase tracking-wider text-amber-200/80">{t.trades.marketBalance}</p>
          <p className="flex items-center gap-1.5 font-bold tabular-nums text-amber-300"><CoinIcon /> {t.collection.coins(coins)}</p>
        </div>
      </div>

      <div className="roulette" data-phase={phase}>
        <div className="roulette-window" aria-hidden>
          <motion.div className="roulette-strip" style={{ transform }}>
            {tiles.map((o, i) => (
              <div key={i} className="roulette-tile" data-outcome={o} data-hit={(phase === "landed" && i === WIN) || undefined}>
                <Emblem outcome={o} />
                <span className="roulette-name">{o === "perdu" ? r.lost : t.rarity[o]}</span>
              </div>
            ))}
          </motion.div>
          <span className="roulette-marker" />
        </div>

        {phase === "rolling" && (
          <button type="button" className="roulette-skip" onClick={() => controls.current?.complete()}>
            <span>{r.skip}</span>
          </button>
        )}

        {visible && (
          <motion.div className="roulette-result" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
            {won ? (
              <>
                <motion.button type="button" onClick={() => setInspect(true)} aria-label={t.collection.inspect(won.card.name)}
                  className="roulette-card" data-outcome={won.card.rarity}
                  initial={reduce ? false : { rotateY: 90, scale: 0.8 }} animate={{ rotateY: 0, scale: 1 }}
                  transition={{ type: "spring", stiffness: 170, damping: 17 }}>
                  <Card title={won.card.name} imageUrl={won.card.image_url} rarity={won.card.rarity} isHolo={won.is_holo} staticVfx />
                </motion.button>
                <div className="min-w-0 max-w-[13rem] sm:text-left">
                  <p className="text-sm font-semibold" style={{ color: "var(--tone)" }} data-tone={won.card.rarity}>{t.rarity[won.card.rarity]}</p>
                  <p className="line-clamp-2 font-serif text-xl font-semibold leading-tight text-zinc-50 sm:text-2xl">{won.card.name}</p>
                  <p className="mt-1 flex flex-wrap items-center justify-center gap-2 text-xs text-zinc-300 sm:justify-start">
                    <span className="font-mono">{cardNo(won.card.card_number)}</span>
                    {won.is_new && <span className="count">{t.open.isNew}</span>}
                    {won.is_holo && (
                      <span className="rounded-full bg-gradient-to-r from-sky-300 via-fuchsia-300 to-amber-200 px-2 py-0.5 text-[0.65rem] font-bold leading-none text-zinc-950">✦ HOLO</span>
                    )}
                  </p>
                </div>
              </>
            ) : (
              <div>
                <p className="font-serif text-3xl font-semibold text-zinc-100">{r.lostTitle}</p>
                <p className="mt-1 text-sm text-zinc-300">{r.lostText}</p>
              </div>
            )}
          </motion.div>
        )}
      </div>
      <p role="status" className="sr-only">
        {visible && (won ? r.wonStatus(won.card.name, t.rarity[won.card.rarity]) : r.lostTitle)}
      </p>

      <div className="flex flex-col items-center gap-4">
        <div role="group" aria-label={r.bet} className="flex justify-center gap-1.5 sm:gap-3">
          {tiers.map(({ bet: b }) => (
            <button key={b} type="button" className="chip" data-bet={b} aria-pressed={b === bet} aria-label={t.collection.coins(b)}
              disabled={busy || coins < b} onClick={() => setBet(b)}>
              <span>{b}</span>
            </button>
          ))}
        </div>
        <button type="button" className="btn-main min-h-12 w-full max-w-xs text-base" disabled={busy || coins < bet} onClick={spin}>
          <CoinIcon /> {busy ? r.spinning : r.spin(bet)}
        </button>
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        {coins < bet && !busy && (
          <p className="text-center text-sm text-zinc-400">
            {r.notEnough(bet)}{" "}
            <Link href="/collection" className="font-medium text-amber-300 hover:text-amber-200">{t.trades.marketSellLink}</Link>
          </p>
        )}
      </div>

      <section>
        <h3 className="mb-2 text-sm font-semibold text-zinc-200">{r.odds(bet)}</h3>
        <dl className="panel grid grid-cols-2 overflow-hidden sm:grid-cols-7">
          {ROULETTE_OUTCOMES.map((o, i) => (
            <div key={o} data-tone={o} className={`roulette-odd ${shown.weights[i] ? "" : "opacity-40"}`}>
              <dt>{o === "perdu" ? r.lost : t.rarity[o]}</dt>
              <dd>{(shown.weights[i] / 100).toLocaleString(t.locale, { maximumFractionDigits: 2 })} %</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-xs text-zinc-400">{r.rules}</p>
      </section>

      {inspect && won && (
        <CardInspector card={won.card} holoQuantity={won.is_holo ? 1 : undefined} startHolo={won.is_holo} onClose={closeInspect} />
      )}
    </div>
  );
}

/** Motif d'une case : sceau barré (perdu), « ? » (Secrète) ou étoile à une branche de plus par rareté. */
function Emblem({ outcome }: { outcome: RouletteOutcome }) {
  if (outcome === "unique") return <span className="roulette-secret">?</span>;
  const pips = outcome === "perdu" ? 0 : RARITY_RANK[outcome] + 1;
  return (
    <svg viewBox="0 0 48 48" className="roulette-emblem" fill="none" stroke="currentColor" strokeWidth={1.5}>
      <circle cx="24" cy="24" r="21" strokeOpacity={0.35} />
      {pips === 0 ? (
        <>
          <circle cx="24" cy="24" r="12" />
          <path d="m15.5 32.5 17-17" />
        </>
      ) : (
        Array.from({ length: pips }, (_, i) => (
          <path key={i} d="M24 5.5 27 21l-3 3-3-3Z" fill="currentColor" stroke="none"
            style={{ transform: `rotate(${(360 / pips) * i}deg)`, transformOrigin: "24px 24px" } as CSSProperties} />
        ))
      )}
    </svg>
  );
}
