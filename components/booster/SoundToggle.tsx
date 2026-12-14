"use client";

import { useSyncExternalStore } from "react";
import { isMuted, setMuted, subscribeMuted, unlockAudio } from "@/lib/sfx";

/** Bouton pour couper / remettre les sons du booster (mémorisé sur l'appareil). */
export default function SoundToggle({ className = "" }: { className?: string }) {
  const muted = useSyncExternalStore(subscribeMuted, isMuted, () => false);
  return (
    <button type="button" aria-pressed={!muted} aria-label={muted ? "Activer le son" : "Couper le son"}
      onClick={() => { unlockAudio(); setMuted(!muted); }}
      className={`rounded-full border border-zinc-700 bg-zinc-950/80 px-3 py-1 text-xs text-zinc-300 hover:bg-zinc-900 ${className}`}>
      {muted ? "🔇 Son coupé" : "🔊 Son"}
    </button>
  );
}
