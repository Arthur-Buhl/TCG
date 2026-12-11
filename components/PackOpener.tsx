"use client";

import { useCallback, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { createClient } from "@/lib/supabase/client";
import type { PackResult, Slot } from "@/lib/types";
import CardBack from "./CardBack";
import Countdown from "./Countdown";
import EmptyShardCard from "./EmptyShardCard";
import TradingCard from "./TradingCard";

const TEAR_RATIO = 0.7;

export default function PackOpener({ initialNextAt }: { initialNextAt: number }) {
  const [nextAt, setNextAt] = useState(initialNextAt);
  const [ready, setReady] = useState(() => initialNextAt <= Date.now());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [flipped, setFlipped] = useState<boolean[]>([]);
  const [flash, setFlash] = useState(0);

  const packRef = useRef<HTMLDivElement>(null);
  const startX = useRef<number | null>(null);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);

  const onCooldownDone = useCallback(() => setReady(true), []);

  async function open() {
    if (loading) return;
    setLoading(true);
    setError(null);
    const { data, error } = await createClient().rpc("open_pack");
    setLoading(false);
    setDx(0);
    if (error) {
      if (error.message === "COOLDOWN" && error.details) {
        setNextAt(new Date(error.details).getTime());
        setReady(false);
      } else setError(error.message);
      return;
    }
    const res = data as PackResult;
    setSlots(res.slots);
    setFlipped(res.slots.map(() => false));
    setNextAt(new Date(res.next_at).getTime());
    setReady(false);
  }

  function flip(i: number) {
    if (!slots || flipped[i]) return;
    setFlipped((f) => f.map((v, j) => v || j === i));
    if (slots[i].legendary) {
      setFlash((n) => n + 1);
      confetti({ particleCount: 180, spread: 90, origin: { y: 0.6 }, colors: ["#fbbf24", "#fde68a", "#f59e0b", "#ffffff"] });
    }
  }

  // --- Swipe pour déchirer ---
  const onPointerDown = (e: React.PointerEvent) => {
    if (!ready || loading) return;
    startX.current = e.clientX;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (startX.current === null) return;
    setDx(Math.max(0, e.clientX - startX.current));
  };
  const onPointerUp = () => {
    if (startX.current === null) return;
    startX.current = null;
    setDragging(false);
    const width = packRef.current?.offsetWidth ?? 1;
    if (dx > width * TEAR_RATIO) open();
    else setDx(0);
  };

  // --- Cartes tirées ---
  if (slots) {
    const allFlipped = flipped.every(Boolean);
    return (
      <div className="relative">
        {flash > 0 && <div key={flash} className="gold-flash pointer-events-none fixed inset-0 z-30 bg-amber-300" />}
        <p className="mb-4 text-center text-sm text-zinc-400">Touche une carte pour la retourner.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {slots.map((s, i) => (
            <button key={i} type="button" onClick={() => flip(i)} aria-label={`Retourner la carte ${i + 1}`}
              className="flip text-left" style={{ animation: `fadeIn .4s ${i * 0.1}s both` }}>
              <div className={`flip-inner ${flipped[i] ? "flipped" : ""}`}>
                <div className="flip-face"><CardBack glow={s.legendary} /></div>
                <div className="flip-face flip-back">
                  {s.legendary ? (
                    <TradingCard name={s.card.name} cardNumber={s.card.card_number} flavorText={s.card.flavor_text}
                      imageUrl={s.card.image_url} frameStyle={s.card.frame_style} />
                  ) : <EmptyShardCard />}
                </div>
              </div>
            </button>
          ))}
        </div>
        {allFlipped && (
          <div className="mt-8 text-center">
            <button type="button" onClick={() => setSlots(null)} className="rounded-lg border border-zinc-700 px-4 py-2 text-sm hover:bg-zinc-900">
              Retour
            </button>
          </div>
        )}
      </div>
    );
  }

  // --- Booster fermé ---
  return (
    <div className="flex flex-col items-center gap-6">
      <div
        ref={packRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className={`relative aspect-[2.5/3.5] w-56 touch-none select-none overflow-hidden rounded-2xl border border-zinc-700 bg-gradient-to-b from-zinc-800 to-zinc-950 ${
          ready ? "cursor-grab" : "opacity-50"
        }`}
      >
        {/* Bande à déchirer */}
        <div className="absolute inset-x-0 top-0 h-[14%] border-b border-dashed border-zinc-500 bg-zinc-700"
          style={{ transform: `translateX(${dx}px) rotate(${dx / 20}deg)`, transition: dragging ? "none" : "transform .3s" }} />
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 pt-6">
          <span className="text-lg font-bold tracking-widest">BOOSTER</span>
          <span className="text-xs text-zinc-400">5 cartes</span>
          {ready && <span className="mt-6 text-xs text-zinc-500">Glisse vers la droite →</span>}
        </div>
      </div>

      {ready ? (
        <button type="button" onClick={open} disabled={loading}
          className="rounded-lg bg-amber-400 px-6 py-2 font-semibold text-zinc-950 disabled:opacity-50">
          {loading ? "Ouverture…" : "Ouvrir le pack"}
        </button>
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
