"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { LANGS } from "@/lib/i18n";
import { getVolume, isMuted, setMuted, setVolume, sfxSwish, subscribeMuted, unlockAudio } from "@/lib/sfx";
import { useLang, useT } from "./I18nProvider";

const LANG_NAME = { fr: "Français", en: "English" } as const;

/** Engrenage de la barre du haut : son (activé / coupé, volume) et langue de l'interface. */
export default function SettingsMenu() {
  const t = useT();
  const { lang, setLang } = useLang();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const muted = useSyncExternalStore(subscribeMuted, isMuted, () => false);
  const volume = useSyncExternalStore(subscribeMuted, getVolume, () => 0.7);

  // Fermeture : clic à l'extérieur ou Échap
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={panelId} aria-label={t.settings.open}
        title={t.settings.open}
        className={`grid h-11 w-10 place-items-center rounded-full transition-colors ${open ? "text-amber-300" : "text-zinc-400 hover:text-zinc-100"}`}>
        <motion.svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.6}
          strokeLinecap="round" strokeLinejoin="round" aria-hidden animate={{ rotate: open ? 60 : 0 }} transition={{ type: "spring", stiffness: 200, damping: 18 }}>
          <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
        </motion.svg>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div id={panelId} role="dialog" aria-label={t.settings.title}
            initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            className="absolute right-0 top-full z-[60] mt-2 w-64 origin-top-right rounded-xl border border-zinc-800 bg-zinc-950/95 p-4 shadow-2xl shadow-black/60 backdrop-blur">
            <p className="mb-4 font-serif text-xs font-semibold uppercase tracking-[0.2em] text-amber-300">{t.settings.title}</p>

            {/* Son */}
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm text-zinc-200">{t.settings.sound}</span>
              <button type="button" role="switch" aria-checked={!muted} aria-label={t.settings.sound}
                onClick={() => { unlockAudio(); setMuted(!muted); }}
                className={`relative h-6 w-11 rounded-full border transition-colors ${muted ? "border-zinc-700 bg-zinc-900" : "border-amber-400/60 bg-amber-400/25"}`}>
                <motion.span className={`absolute top-0.5 h-[18px] w-[18px] rounded-full ${muted ? "bg-zinc-500" : "bg-amber-300"}`}
                  animate={{ left: muted ? 2 : 22 }} transition={{ type: "spring", stiffness: 500, damping: 32 }} />
              </button>
            </div>
            <label className={`mb-5 block transition-opacity ${muted ? "opacity-40" : ""}`}>
              <span className="mb-1.5 flex justify-between text-xs text-zinc-500">
                <span>{t.settings.volume}</span><span className="tabular-nums">{Math.round(volume * 100)} %</span>
              </span>
              <input type="range" min={0} max={1} step={0.05} value={volume} disabled={muted}
                onChange={(e) => setVolume(Number(e.target.value))}
                onPointerUp={() => sfxSwish()} onKeyUp={() => sfxSwish()}
                className="w-full accent-amber-400" />
            </label>

            {/* Langue */}
            <p className="mb-1.5 text-sm text-zinc-200">{t.settings.language}</p>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-900 p-1 text-xs">
              {LANGS.map((l) => (
                <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l}
                  className={`rounded-md py-1.5 transition-colors ${lang === l ? "bg-zinc-700 font-medium text-white" : "text-zinc-400 hover:text-zinc-200"}`}>
                  {LANG_NAME[l]}
                </button>
              ))}
            </div>

            {/* Compte & Contact */}
            <div className="mt-4 border-t border-zinc-800 pt-3">
              <Link
                href="/settings"
                onClick={() => setOpen(false)}
                className="flex w-full items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/80 px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-amber-400/50 hover:text-amber-300"
              >
                <span className="flex items-center gap-2">
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-amber-300" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                  {t.settings.accountLink}
                </span>
                <span aria-hidden>→</span>
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
