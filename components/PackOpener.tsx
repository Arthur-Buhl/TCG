"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { invalidateClientRoutes } from "@/app/cache-actions";
import { dbTime } from "@/lib/dbTime";
import { COOLDOWN_MS, MAX_PACK_STACK, RARITY_RANK, STARTER_PACKS, type PackResult, type Rarity, type Slot } from "@/lib/types";
import BoosterPack from "./booster/BoosterPack";
import CardStack from "./booster/CardStack";
import Recap from "./booster/Recap";
import Countdown from "./Countdown";
import { useT } from "./I18nProvider";

type Stage = "sealed" | "emerging" | "stack" | "recap";

const bestRarity = (slots: Slot[]) => slots.reduce((b, s) => (RARITY_RANK[s.card.rarity] > RARITY_RANK[b] ? s.card.rarity : b), "commun" as Rarity);

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Calcule le nombre de boosters cumulés (stack rechargeable 0 → 10 + boosters offerts) et l'heure du prochain. */
function computeStack(lastAt: number | null, bonusPacks: number, unlimited: boolean, now: number) {
  if (unlimited) return { packs: 1, bonus: 0, nextAt: null as number | null };
  const bonus = Math.max(0, bonusPacks);
  if (lastAt === null) return { packs: STARTER_PACKS + bonus, bonus, nextAt: null as number | null };
  const rechargeable = Math.min(MAX_PACK_STACK, Math.max(0, Math.floor((now - lastAt) / COOLDOWN_MS)));
  const nextAt = rechargeable < MAX_PACK_STACK ? lastAt + (rechargeable + 1) * COOLDOWN_MS : null;
  return { packs: rechargeable + bonus, bonus, nextAt };
}

export default function PackOpener({
  initialLastAt,
  initialBonusPacks = 0,
  unlimited = false,
}: {
  initialLastAt: number | null;
  initialBonusPacks?: number;
  unlimited?: boolean;
}) {
  const [stage, setStage] = useState<Stage>("sealed");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [lastAt, setLastAt] = useState<number | null>(initialLastAt);
  const [prevInitial, setPrevInitial] = useState(initialLastAt);
  if (prevInitial !== initialLastAt) {
    setPrevInitial(initialLastAt);
    if (initialLastAt !== null) {
      setLastAt((cur) => (cur === null || initialLastAt > cur ? initialLastAt : cur));
    }
  }
  const [bonusPacks, setBonusPacks] = useState<number>(initialBonusPacks);
  const [prevInitialBonus, setPrevInitialBonus] = useState(initialBonusPacks);
  if (prevInitialBonus !== initialBonusPacks) {
    setPrevInitialBonus(initialBonusPacks);
    setBonusPacks(initialBonusPacks);
  }
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const needsSyncRef = useRef(false);
  const leftRef = useRef(false);
  const t = useT();

  useEffect(() => {
    leftRef.current = false;
    return () => {
      leftRef.current = true;
      if (needsSyncRef.current) {
        needsSyncRef.current = false;
        void invalidateClientRoutes("pack-opened");
      }
    };
  }, []);

  const { packs, bonus, nextAt } = computeStack(lastAt, bonusPacks, unlimited, now);
  const ready = packs > 0;

  const onTickReady = useCallback(() => setNow(Date.now()), []);
  const onStackDone = useCallback(() => setStage("recap"), []);

  /** Appelé quand le paquet est ouvert : RPC serveur (tirage atomique) + durée minimale de l'animation. */
  async function open(): Promise<Rarity | null> {
    setError(null);
    const [{ data, error }] = await Promise.all([createClient().rpc("open_pack"), wait(700)]);
    if (error) {
      if (error.message === "COOLDOWN" && error.details) {
        setLastAt(dbTime(error.details) - COOLDOWN_MS);
        setBonusPacks(0);
        setNow(Date.now());
      } else setError(error.message);
      return null;
    }
    const res = data as PackResult;
    // Page quittée pendant l'ouverture : le nettoyage est déjà passé, on rafraîchit tout de suite
    if (leftRef.current) void invalidateClientRoutes("pack-opened");
    else needsSyncRef.current = true;
    setSlots(res.slots);
    if (!unlimited) {
      if (typeof res.bonus_packs === "number") {
        setBonusPacks(res.bonus_packs);
      }
      if (res.last_at) {
        setLastAt(dbTime(res.last_at));
      } else if (res.next_at) {
        setLastAt(dbTime(res.next_at) - COOLDOWN_MS);
      }
      setNow(Date.now());
    }
    return bestRarity(res.slots);
  }

  /** Début de la sortie des cartes hors du booster encore visible devant elles. */
  const startEmerge = useCallback(() => setStage("emerging"), []);
  /** Une fois le paquet vide descendu : la pile de cartes est pleinement interactive. */
  const afterTear = useCallback(() => {
    setStage("stack");
    if (needsSyncRef.current) {
      needsSyncRef.current = false;
      void invalidateClientRoutes("pack-opened");
    }
  }, []);

  if (stage === "recap") return <Recap slots={slots} onAgain={() => { setNow(Date.now()); setStage("sealed"); }} />;

  return (
    <div className="relative w-full">
      {stage !== "stack" && (
        <div className={stage === "emerging" ? "pointer-events-none absolute inset-x-0 top-0 z-10" : ""}>
          <div className="booster-top flex w-full touch-manipulation flex-col items-center gap-4 sm:gap-6">
            {/* Place du « 1 / 5 » de la pile : le haut du paquet passe par-dessus, le texte est donc en dessous */}
            <p aria-hidden className="h-5" />
            {/* Même zone que la pile de cartes : le paquet et la 1re carte occupent la même place */}
            <div className="relative aspect-[3/4] booster-w">
              {stage === "sealed" && (
                <div aria-hidden className={`pointer-events-none absolute inset-0 rounded-full bg-amber-400/20 blur-3xl ${ready ? "animate-pulse" : "opacity-30"}`} />
              )}
              <BoosterPack disabled={!ready} onTear={open} onEmerge={startEmerge} onTorn={afterTear} />
            </div>
            {stage === "sealed" && (
              <div className="pack-below relative flex min-h-[3.25rem] flex-col items-center justify-start gap-1 text-center">
                {ready ? (
                  <>
                    <p className="font-serif text-lg font-semibold tracking-wide text-zinc-200">{t.open.available(packs)}</p>
                    {!unlimited && bonus > 0 && (
                      <p className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
                        {t.open.bonusIncluded(bonus)}
                      </p>
                    )}
                    {nextAt !== null && (
                      <Countdown target={nextAt} onDone={onTickReady} className="font-serif text-xs tracking-wider tabular-nums text-zinc-500" />
                    )}
                  </>
                ) : nextAt !== null ? (
                  <Countdown target={nextAt} onDone={onTickReady} />
                ) : null}
                {error && <p role="alert" className="mt-1 text-sm text-red-400">{error}</p>}
              </div>
            )}
          </div>
        </div>
      )}

      {stage !== "sealed" && (
        <CardStack slots={slots} emerging={stage === "emerging"} onDone={onStackDone} />
      )}
    </div>
  );
}
