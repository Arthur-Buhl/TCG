"use client";

import { motion } from "motion/react";
import type { Rarity } from "@/lib/types";

type Phase = "hidden" | "charge" | "flip" | "revealed";

/**
 * Arrière-plan animé sur mesure pour la révélation de la dernière carte :
 * reprend les couleurs et les formes exactes du cadre de chaque rareté
 * (Légendaire = or & volutes/losanges, Prismatique = cristal chromé & étoiles 4 branches,
 * Secrète = HUD cyber-glitch cyan/rouge, repères de cotation & barres corrompues).
 */
export default function RevealBackdrop({ rarity, phase, reduce }: { rarity: Rarity; phase: Phase; reduce: boolean }) {
  const active = phase === "flip" || phase === "revealed";
  const flipping = phase === "flip";

  return (
    <motion.div
      key={`final-bg-${rarity}`}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
      style={{
        background:
          rarity === "legendaire"
            ? "radial-gradient(circle at 50% 48%, rgba(46,30,8,0.92), rgba(8,6,4,0.96) 72%)"
            : rarity === "prismatique"
              ? "radial-gradient(circle at 50% 48%, rgba(20,24,52,0.94), rgba(5,6,14,0.98) 72%)"
              : "radial-gradient(circle at 50% 48%, rgba(8,26,38,0.92), rgba(4,5,9,0.98) 72%)",
      }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.45 }}
    >
      {rarity === "legendaire" && <LegendaireShapes active={active} flipping={flipping} reduce={reduce} />}
      {rarity === "prismatique" && <PrismatiqueShapes active={active} flipping={flipping} reduce={reduce} />}
      {rarity === "unique" && <SecreteShapes active={active} flipping={flipping} reduce={reduce} />}
    </motion.div>
  );
}

/** Légendaire : or royal, doubles anneaux à losanges et volutes baroques rappelant le cadre doré. */
function LegendaireShapes({ active, flipping, reduce }: { active: boolean; flipping: boolean; reduce: boolean }) {
  return (
    <>
      {/* Halo doré chaud */}
      <motion.div
        className="absolute left-1/2 top-1/2 h-[88vmin] w-[88vmin] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ background: "radial-gradient(circle, rgba(245,196,81,0.34), rgba(201,138,34,0.12) 55%, transparent 75%)" }}
        animate={{ scale: active ? 1.18 : 0.82, opacity: active ? 1 : 0.55 }}
        transition={{ duration: 0.7 }}
      />

      {/* Mandala doré rotatif à losanges et volutes */}
      <motion.svg
        viewBox="0 0 600 600"
        className="absolute left-1/2 top-1/2 h-[min(92vmin,760px)] w-[min(92vmin,760px)] -translate-x-1/2 -translate-y-1/2"
        animate={{ rotate: reduce ? 0 : 360, scale: active ? 1 : 0.84, opacity: active ? 0.65 : 0.28 }}
        transition={{ rotate: { duration: 48, repeat: Infinity, ease: "linear" }, scale: { duration: 0.7 }, opacity: { duration: 0.5 } }}
      >
        <defs>
          <linearGradient id="leg-gold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fde68a" />
            <stop offset="50%" stopColor="#d49b35" />
            <stop offset="100%" stopColor="#fef3c7" />
          </linearGradient>
        </defs>
        <circle cx="300" cy="300" r="248" fill="none" stroke="url(#leg-gold)" strokeWidth="1.5" strokeOpacity="0.45" />
        <circle cx="300" cy="300" r="214" fill="none" stroke="url(#leg-gold)" strokeWidth="1" strokeDasharray="10 10" strokeOpacity="0.35" />
        {/* 8 losanges royaux autour du cercle (comme les crêtes haut/bas du cadre Légendaire) */}
        {Array.from({ length: 8 }, (_, i) => (
          <g key={i} transform={`rotate(${i * 45} 300 300)`}>
            <polygon points="300,36 312,54 300,72 288,54" fill="url(#leg-gold)" fillOpacity={i % 2 === 0 ? "0.7" : "0.35"} />
            <path d="M 272 60 Q 286 48 296 54 M 328 60 Q 314 48 304 54" fill="none" stroke="url(#leg-gold)" strokeWidth="1.6" strokeOpacity="0.55" />
          </g>
        ))}
      </motion.svg>

      {/* Contre-rotation fine d'un grand losange doré */}
      <motion.svg
        viewBox="0 0 600 600"
        className="absolute left-1/2 top-1/2 h-[min(78vmin,640px)] w-[min(78vmin,640px)] -translate-x-1/2 -translate-y-1/2"
        animate={{ rotate: reduce ? 0 : -360, scale: active ? 1 : 0.8, opacity: active ? 0.45 : 0.2 }}
        transition={{ rotate: { duration: 64, repeat: Infinity, ease: "linear" }, scale: { duration: 0.7 }, opacity: { duration: 0.5 } }}
      >
        <polygon points="300,48 552,300 300,552 48,300" fill="none" stroke="#f5c451" strokeWidth="1.5" strokeOpacity="0.55" />
        <polygon points="300,82 518,300 300,518 82,300" fill="none" stroke="#fde68a" strokeWidth="1" strokeOpacity="0.3" />
      </motion.svg>

      {/* Onde losange dorée au retournement */}
      {flipping && !reduce && (
        <motion.div
          className="absolute left-1/2 top-1/2 h-[42vmin] w-[42vmin] -translate-x-1/2 -translate-y-1/2 rotate-45 border-2 border-amber-300/80 shadow-[0_0_50px_rgba(245,196,81,0.55)]"
          initial={{ scale: 0.35, opacity: 0.95 }}
          animate={{ scale: 2.3, opacity: 0 }}
          transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
        />
      )}
    </>
  );
}

/** Prismatique : nébuleuse galactique bleu ciel / violet / magenta, volutes chromées et étoiles à 4 branches. */
function PrismatiqueShapes({ active, flipping, reduce }: { active: boolean; flipping: boolean; reduce: boolean }) {
  return (
    <>
      {/* Nébuleuse galactique multi-couches (sans blur-3xl pour garder 60 FPS) */}
      <motion.div
        className="absolute left-1/2 top-1/2 h-[88vmin] w-[78vmin] -translate-x-1/2 -translate-y-1/2"
        style={{
          background:
            "radial-gradient(circle at 38% 36%, rgba(56,189,248,0.24), transparent 52%), radial-gradient(circle at 64% 62%, rgba(217,70,239,0.22), transparent 54%), radial-gradient(circle at 52% 48%, rgba(139,92,246,0.22), transparent 62%)",
        }}
        animate={{ scale: active ? 1.15 : 0.85, opacity: active ? 0.96 : 0.45 }}
        transition={{ duration: 0.75 }}
      />

      {/* Rubans irisés rotatifs masqués en douceur */}
      <motion.div
        className="absolute left-1/2 top-1/2 h-[86vmin] w-[86vmin] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          background:
            "conic-gradient(from 0deg, transparent 0deg, rgba(56,189,248,0.26) 45deg, transparent 95deg, rgba(217,70,239,0.26) 150deg, transparent 205deg, rgba(168,85,247,0.24) 265deg, transparent 315deg, transparent 360deg)",
          maskImage: "radial-gradient(circle, transparent 18%, black 46%, transparent 72%)",
          WebkitMaskImage: "radial-gradient(circle, transparent 18%, black 46%, transparent 72%)",
        }}
        animate={{ rotate: reduce ? 0 : 360, scale: active ? 1.1 : 0.84, opacity: active ? 0.9 : 0.35 }}
        transition={{ rotate: { duration: 28, repeat: Infinity, ease: "linear" }, scale: { duration: 0.7 }, opacity: { duration: 0.5 } }}
      />

      {/* Architecture chrome liquide, arcs de plasma et étoiles 4 branches */}
      <motion.svg
        viewBox="0 0 600 760"
        className="absolute left-1/2 top-1/2 h-[min(86vh,740px)] w-auto -translate-x-1/2 -translate-y-1/2"
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: active ? 1 : 0.95, opacity: active ? 0.92 : 0.38 }}
        transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
      >
        <defs>
          <linearGradient id="prism-chrome" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f0f9ff" />
            <stop offset="32%" stopColor="#7dd3fc" />
            <stop offset="68%" stopColor="#cbd5e1" />
            <stop offset="100%" stopColor="#e879f9" />
          </linearGradient>
          <linearGradient id="prism-plasma" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="50%" stopColor="#a855f7" />
            <stop offset="100%" stopColor="#e879f9" />
          </linearGradient>
        </defs>

        {/* Double filet chrome sculpté aux angles incurvés */}
        <rect x="48" y="48" width="504" height="664" rx="26" fill="none" stroke="url(#prism-chrome)" strokeWidth="2" strokeOpacity="0.68" />
        <rect x="62" y="62" width="476" height="636" rx="18" fill="none" stroke="url(#prism-plasma)" strokeWidth="1" strokeOpacity="0.42" />

        {/* Volutes baroques chromées aux 4 coins (écho aux ornements du cadre Prismatique) */}
        <g fill="none" stroke="url(#prism-chrome)" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.82">
          <path d="M 48 148 Q 48 64 134 48 M 62 112 Q 78 72 118 62" />
          <path d="M 552 148 Q 552 64 466 48 M 538 112 Q 522 72 482 62" />
          <path d="M 48 612 Q 48 696 134 712 M 62 648 Q 78 688 118 698" />
          <path d="M 552 612 Q 552 696 466 712 M 538 648 Q 522 688 482 698" />
        </g>

        {/* Arcs de plasma fluides sur les flancs */}
        <g fill="none" stroke="url(#prism-plasma)" strokeWidth="1.6" strokeOpacity="0.62">
          <path d="M 38 230 Q 16 380 38 530" />
          <path d="M 562 230 Q 584 380 562 530" />
          <path d="M 180 32 Q 300 12 420 32" />
          <path d="M 180 728 Q 300 748 420 728" />
        </g>

        {/* 4 médaillons losanges chromés + étoiles à 4 branches (N / S / E / O) */}
        {[
          [300, 48],
          [300, 712],
          [48, 380],
          [552, 380],
        ].map(([x, y], i) => (
          <g key={i}>
            <polygon
              points={`${x},${y - 18} ${x + 14},${y} ${x},${y + 18} ${x - 14},${y}`}
              fill="#070913"
              stroke="url(#prism-chrome)"
              strokeWidth="2"
            />
            <path
              d={`M ${x} ${y - 11} L ${x + 2.5} ${y - 2.5} L ${x + 11} ${y} L ${x + 2.5} ${y + 2.5} L ${x} ${y + 11} L ${x - 2.5} ${y + 2.5} L ${x - 11} ${y} L ${x - 2.5} ${y - 2.5} Z`}
              fill="#f0f9ff"
            />
          </g>
        ))}

        {/* Éclats stellaires célestes */}
        {[
          [94, 42, 7, "#7dd3fc"],
          [508, 44, 6, "#e879f9"],
          [26, 224, 6, "#f0f9ff"],
          [574, 240, 7, "#7dd3fc"],
          [26, 540, 7, "#e879f9"],
          [574, 524, 6, "#f0f9ff"],
          [110, 720, 6, "#7dd3fc"],
          [490, 718, 7, "#e879f9"],
        ].map(([cx, cy, r, col], idx) => (
          <path
            key={idx}
            d={`M ${cx} ${Number(cy) - Number(r)} L ${Number(cx) + 1.5} ${Number(cy) - 1.5} L ${Number(cx) + Number(r)} ${cy} L ${Number(cx) + 1.5} ${Number(cy) + 1.5} L ${cx} ${Number(cy) + Number(r)} L ${Number(cx) - 1.5} ${Number(cy) + 1.5} L ${Number(cx) - Number(r)} ${cy} L ${Number(cx) - 1.5} ${Number(cy) - 1.5} Z`}
            fill={String(col)}
            fillOpacity="0.88"
          />
        ))}
      </motion.svg>

      {/* Double onde de choc irisée bleu ciel / fuchsia au retournement */}
      {flipping && !reduce && (
        <>
          <motion.div
            className="absolute left-1/2 top-1/2 aspect-[3/4] w-[36vmin] -translate-x-1/2 -translate-y-1/2 rounded-[8%] border-2 border-sky-300/85 shadow-[0_0_45px_rgba(56,189,248,0.5)]"
            initial={{ scale: 0.72, opacity: 0.95 }}
            animate={{ scale: 2.2, opacity: 0 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
          />
          <motion.div
            className="absolute left-1/2 top-1/2 aspect-[3/4] w-[36vmin] -translate-x-1/2 -translate-y-1/2 rounded-[8%] border border-fuchsia-400/80 shadow-[0_0_45px_rgba(217,70,239,0.45)]"
            initial={{ scale: 0.68, opacity: 0.9 }}
            animate={{ scale: 2.45, opacity: 0 }}
            transition={{ duration: 0.95, ease: [0.16, 1, 0.3, 1] }}
          />
        </>
      )}
    </>
  );
}

/** Secrète : HUD cyber-glitch cyan & rouge, repères de cotation, croix `+` et barres de glitch asymétriques. */
function SecreteShapes({ active, flipping, reduce }: { active: boolean; flipping: boolean; reduce: boolean }) {
  return (
    <>
      {/* Aura cyber bicolore rouge à gauche / cyan à droite (sans blur-3xl pour garder les 60 FPS) */}
      <motion.div
        className="absolute left-1/2 top-1/2 h-[82vmin] w-[72vmin] -translate-x-1/2 -translate-y-1/2"
        style={{
          background:
            "radial-gradient(circle at 42% 48%, rgba(255,42,75,0.18), transparent 56%), radial-gradient(circle at 58% 52%, rgba(0,240,255,0.22), transparent 58%)",
        }}
        animate={{ scale: active ? 1.14 : 0.86, opacity: active ? 0.95 : 0.45 }}
        transition={{ duration: 0.7 }}
      />

      {/* Scanlines CRT subtiles */}
      <div
        className="absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            "repeating-linear-gradient(to bottom, rgba(0,240,255,0.08) 0px, rgba(0,240,255,0.08) 1px, transparent 1px, transparent 4px)",
        }}
      />

      {/* Cadre HUD technique cyber-glitch (repères, croix +, splits RGB et barres de glitch) */}
      <motion.svg
        viewBox="0 0 600 760"
        className="absolute left-1/2 top-1/2 h-[min(86vh,740px)] w-auto -translate-x-1/2 -translate-y-1/2"
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: active ? 1 : 0.95, opacity: active ? 0.92 : 0.4 }}
        transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
      >
        {/* Cadre principal en split chromatique rouge (gauche) / cyan (droite) */}
        <rect x="46" y="48" width="504" height="664" rx="8" fill="none" stroke="#ff2a4b" strokeWidth="1.5" strokeOpacity="0.62" />
        <rect x="52" y="48" width="504" height="664" rx="8" fill="none" stroke="#00f0ff" strokeWidth="1.5" strokeOpacity="0.68" />
        <rect x="64" y="64" width="472" height="632" rx="4" fill="none" stroke="#e2e8f0" strokeWidth="0.7" strokeOpacity="0.22" strokeDasharray="8 6" />

        {/* Équerres d'angle cyber blanches/cyan */}
        <path
          d="M 49 124 L 49 48 L 125 48 M 475 48 L 551 48 L 551 124 M 551 636 L 551 712 L 475 712 M 125 712 L 49 712 L 49 636"
          fill="none"
          stroke="#e0f7ff"
          strokeWidth="3"
          strokeLinecap="square"
        />

        {/* Lignes de cotation et croix + de visée (N / S / E / O) */}
        <g stroke="#94a3b8" strokeWidth="1" strokeOpacity="0.55">
          <line x1="286" y1="26" x2="314" y2="26" />
          <line x1="300" y1="12" x2="300" y2="40" />
          <line x1="286" y1="734" x2="314" y2="734" />
          <line x1="300" y1="720" x2="300" y2="748" />
          <line x1="16" y1="380" x2="40" y2="380" />
          <line x1="28" y1="366" x2="28" y2="394" />
          <line x1="560" y1="380" x2="584" y2="380" />
          <line x1="572" y1="366" x2="572" y2="394" />
          {/* Graduations latérales */}
          <line x1="28" y1="160" x2="28" y2="320" strokeDasharray="3 5" />
          <line x1="28" y1="440" x2="28" y2="600" strokeDasharray="3 5" />
          <line x1="572" y1="160" x2="572" y2="320" strokeDasharray="3 5" />
          <line x1="572" y1="440" x2="572" y2="600" strokeDasharray="3 5" />
        </g>

        {/* Barres de glitch horizontales asymétriques */}
        <g>
          <rect x="24" y="138" width="54" height="5" fill="#00f0ff" fillOpacity="0.85" />
          <rect x="20" y="140" width="24" height="3" fill="#ff2a4b" fillOpacity="0.85" />
          <rect x="524" y="194" width="58" height="4" fill="#ff2a4b" fillOpacity="0.85" />
          <rect x="536" y="196" width="38" height="3" fill="#e0f7ff" fillOpacity="0.9" />
          <rect x="14" y="486" width="66" height="6" fill="#e0f7ff" fillOpacity="0.85" />
          <rect x="22" y="492" width="44" height="3" fill="#00f0ff" fillOpacity="0.85" />
          <rect x="518" y="556" width="62" height="5" fill="#00f0ff" fillOpacity="0.85" />
          <rect x="534" y="561" width="34" height="3" fill="#ff2a4b" fillOpacity="0.85" />
          <rect x="380" y="38" width="64" height="4" fill="#ff2a4b" fillOpacity="0.75" />
          <rect x="140" y="718" width="76" height="4" fill="#00f0ff" fillOpacity="0.75" />
        </g>
      </motion.svg>

      {/* Double onde de choc chromatique rouge/cyan au retournement */}
      {flipping && !reduce && (
        <>
          <motion.div
            className="absolute left-1/2 top-1/2 aspect-[3/4] w-[36vmin] -translate-x-1/2 -translate-y-1/2 rounded-[4%] border-2 border-rose-500/80"
            initial={{ scale: 0.72, x: -6, opacity: 0.95 }}
            animate={{ scale: 2.15, x: -16, opacity: 0 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
          />
          <motion.div
            className="absolute left-1/2 top-1/2 aspect-[3/4] w-[36vmin] -translate-x-1/2 -translate-y-1/2 rounded-[4%] border-2 border-cyan-400/85 shadow-[0_0_40px_rgba(0,240,255,0.45)]"
            initial={{ scale: 0.72, x: 6, opacity: 0.95 }}
            animate={{ scale: 2.15, x: 16, opacity: 0 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
          />
        </>
      )}
    </>
  );
}
