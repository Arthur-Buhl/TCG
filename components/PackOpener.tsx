"use client";

import { useCallback, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { RARITY_RANK, type PackResult, type Rarity, type Slot } from "@/lib/types";
import BoosterPack from "./booster/BoosterPack";
import CardStack from "./booster/CardStack";
import Recap from "./booster/Recap";
import Secret from "./booster/Secret";
import Countdown from "./Countdown";

type Stage = "sealed" | "secret" | "stack" | "recap";

const bestRarity = (slots: Slot[]) => slots.reduce((b, s) => (RARITY_RANK[s.card.rarity] > RARITY_RANK[b] ? s.card.rarity : b), "commun" as Rarity);

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function PackOpener({ initialNextAt, unlimited = false }: { initialNextAt: number; unlimited?: boolean }) {
  const [stage, setStage] = useState<Stage>("sealed");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [nextAt, setNextAt] = useState(initialNextAt);
  const [ready, setReady] = useState(() => initialNextAt <= Date.now());
  const [error, setError] = useState<string | null>(null);

  const onCooldownDone = useCallback(() => setReady(true), []);
  const onStackDone = useCallback(() => setStage("recap"), []);

  /** Appelé quand le paquet est déchiré : RPC serveur (tirage atomique) + durée minimale de l'animation. */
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

  /** Après la lumière de déchirure : animation secrète si légendaire ou mieux, sinon la pile de cartes. */
  function afterTear(best: Rarity) {
    setStage(RARITY_RANK[best] >= RARITY_RANK.legendaire ? "secret" : "stack");
  }

  const secret = slots.find((s) => s.card.rarity === bestRarity(slots));
  if (stage === "secret" && secret) return <Secret card={secret.card} onDone={() => setStage("stack")} />;
  if (stage === "stack") return <CardStack slots={slots} onDone={onStackDone} />;
  if (stage === "recap") return <Recap slots={slots} onAgain={() => setStage("sealed")} />;

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="relative">
        <div aria-hidden className={`pointer-events-none absolute -inset-16 rounded-full bg-amber-400/20 blur-3xl ${ready ? "animate-pulse" : "opacity-30"}`} />
        <BoosterPack disabled={!ready} onTear={open} onTorn={afterTear} />
      </div>
      {ready ? (
        <p className="text-sm text-zinc-400">Déchire le haut du paquet pour l&apos;ouvrir.</p>
      ) : (
        <div className="text-center">
          <p className="mb-2 text-sm text-zinc-400">Prochain booster dans</p>
          <Countdown target={nextAt} onDone={onCooldownDone} />
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
    </div>
  );
}
