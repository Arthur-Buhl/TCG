"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

export const SECRET_GLITCH_PERIOD_MS = 3400;

/**
 * Synchronise le cycle d'animation CSS des glitchs de la carte Secret avec `performance.now()`
 * pour que les déchirures du cadre, le titre et le shader WebGL `HoloReliefPhoto` frappent ensemble.
 */
export default function SecretGlitchSync({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const offset = performance.now() % SECRET_GLITCH_PERIOD_MS;
    el.style.setProperty("--secret-delay", `-${offset.toFixed(1)}ms`);
    el.dataset.glitchReady = "true";
  }, []);

  return (
    <div ref={ref} className="card-secret-jitter absolute inset-0">
      {children}
    </div>
  );
}

/**
 * Fond du bandeau de titre Secret : scanlines CRT subtiles derrière le titre.
 */
export function SecretTitleBackdrop({ animated: _animated }: { animated: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-[2px]" aria-hidden="true">
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            "repeating-linear-gradient(to bottom, rgba(34,211,238,0.06) 0px, rgba(34,211,238,0.06) 1px, transparent 1px, transparent 3px)",
        }}
      />
    </div>
  );
}
