"use client";

import { useCallback, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { RARITY_RANK, type PackResult, type Rarity, type Slot } from "@/lib/types";
import BoosterPack from "./booster/BoosterPack";
import CardStack from "./booster/CardStack";
import Recap from "./booster/Recap";
import Countdown from "./Countdown";
import { useT } from "./I18nProvider";

type Stage = "sealed" | "stack" | "recap";

const bestRarity = (slots: Slot[]) => slots.reduce((b, s) => (RARITY_RANK[s.card.rarity] > RARITY_RANK[b] ? s.card.rarity : b), "commun" as Rarity);

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function PackOpener({ initialNextAt, unlimited = false }: { initialNextAt: number; unlimited?: boolean }) {
  const [stage, setStage] = useState<Stage>("sealed");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [nextAt, setNextAt] = useState(initialNextAt);
  const [ready, setReady] = useState(() => initialNextAt <= Date.now());
  const [error, setError] = useState<string | null>(null);
  const t = useT();

  const onCooldownDone = useCallback(() => setReady(true), []);
  const onStackDone = useCallback(() => setStage("recap"), []);

  /** Appelé quand le paquet est ouvert : RPC serveur (tirage atomique) + durée minimale de l'animation. */
  async function open(): Promise<Rarity | null> {
    setError(null);
    const [{ data, error }] = await Promise.all([createClient().rpc("open_pack"), wait(700)]);
    if (error) {
      if (error.message === "COOLDOWN" && error.details) {
        setNextAt(new Date(error.details).getTime());
        setReady(false);
      } else setError(error.message);
      return null;
    }
    const res = data as PackResult;
    setSlots(res.slots);
    if (!unlimited) {
      setNextAt(new Date(res.next_at).getTime());
      setReady(false);
    }
    return bestRarity(res.slots);
  }

  /** Après l'ouverture : la pile de cartes (la révélation des légendaires et + se fait sur la dernière carte). */
  const afterTear = useCallback(() => setStage("stack"), []);

  if (stage === "stack") return <CardStack slots={slots} onDone={onStackDone} />;
  if (stage === "recap") return <Recap slots={slots} onAgain={() => setStage("sealed")} />;

  return (
    <div className="booster-top flex w-full touch-manipulation flex-col items-center gap-4 sm:gap-6">
      {/* Place du « Carte 1 / 5 » de la pile : le haut du paquet passe par-dessus, le texte est donc en dessous */}
      <p aria-hidden className="h-5" />
      {/* Même zone que la pile de cartes : le paquet et la 1re carte occupent la même place */}
      <div className="relative aspect-[3/4] booster-w">
        <div aria-hidden className={`pointer-events-none absolute inset-0 rounded-full bg-amber-400/20 blur-3xl ${ready ? "animate-pulse" : "opacity-30"}`} />
        <BoosterPack disabled={!ready} onTear={open} onTorn={afterTear} />
      </div>
      <div className="pack-below relative flex min-h-[4.25rem] flex-col items-center justify-start text-center">
        <p className="mb-1 text-sm font-semibold text-zinc-300">{ready ? t.open.ready : t.open.recharging}</p>
        {ready ? (
          <p className="text-sm text-zinc-400">{t.open.hint}</p>
        ) : (
          <>
            <p className="mb-1 text-sm text-zinc-400">{t.open.nextIn}</p>
            <Countdown target={nextAt} onDone={onCooldownDone} />
          </>
        )}
        {error && <p role="alert" className="mt-1 text-sm text-red-400">{error}</p>}
      </div>
    </div>
  );
}
