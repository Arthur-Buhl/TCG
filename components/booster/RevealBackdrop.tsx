"use client";

import { motion } from "motion/react";
import type { Rarity } from "@/lib/types";

type Phase = "hidden" | "charge" | "flip" | "revealed";

/**
 * Arrière-plan animé sur mesure pour la révélation de la dernière carte :
 * reprend les couleurs et les formes exactes du cadre de chaque rareté
 * (Légendaire = or & volutes/losanges, Prismatique = cristal chromé & étoiles 4 branches,
 * Secrète = obsidienne mate, doubles filets or champagne & angles biseautés).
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
              ? "radial-gradient(circle at 50% 48%, rgba(22,26,46,0.92), rgba(6,7,12,0.96) 72%)"
              : "radial-gradient(circle at 50% 48%, rgba(20,18,14,0.94), rgba(4,4,5,0.98) 72%)",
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
        className="absolute left-1/2 top-1/2 h-[78vmin] w-[78vmin] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl"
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

/** Prismatique : facettes cristallines chromées, étoiles à 4 branches et reflets irisés. */
function PrismatiqueShapes({ active, flipping, reduce }: { active: boolean; flipping: boolean; reduce: boolean }) {
  return (
    <>
      {/* Nappe prismatique douce */}
      <motion.div
        className="absolute left-1/2 top-1/2 h-[82vmin] w-[82vmin] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl"
        style={{
          background:
            "conic-gradient(from 0deg, rgba(125,211,252,0.22), rgba(240,171,252,0.24), rgba(253,230,138,0.18), rgba(134,239,172,0.18), rgba(125,211,252,0.22))",
        }}
        animate={{ rotate: reduce ? 0 : 360, scale: active ? 1.15 : 0.8, opacity: active ? 0.9 : 0.45 }}
        transition={{ rotate: { duration: 22, repeat: Infinity, ease: "linear" }, scale: { duration: 0.7 }, opacity: { duration: 0.5 } }}
      />

      {/* Facettes cristallines & étoiles 4 branches (comme les gemmes sur les côtés du cadre Prismatique) */}
      <motion.svg
        viewBox="0 0 600 600"
        className="absolute left-1/2 top-1/2 h-[min(94vmin,780px)] w-[min(94vmin,780px)] -translate-x-1/2 -translate-y-1/2"
        animate={{ rotate: reduce ? 0 : 360, scale: active ? 1 : 0.84, opacity: active ? 0.75 : 0.32 }}
        transition={{ rotate: { duration: 42, repeat: Infinity, ease: "linear" }, scale: { duration: 0.7 }, opacity: { duration: 0.5 } }}
      >
        <defs>
          <linearGradient id="prism-edge" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#7dd3fc" />
            <stop offset="35%" stopColor="#ffffff" />
            <stop offset="68%" stopColor="#f0abfc" />
            <stop offset="100%" stopColor="#fde68a" />
          </linearGradient>
        </defs>
        {/* Hexagone / prisme cristallin */}
        <polygon points="300,44 522,172 522,428 300,556 78,428 78,172" fill="none" stroke="url(#prism-edge)" strokeWidth="1.6" strokeOpacity="0.55" />
        <polygon points="300,88 484,194 484,406 300,512 116,406 116,194" fill="none" stroke="url(#prism-edge)" strokeWidth="1" strokeOpacity="0.3" />
        {/* 6 étoiles 4 branches chromées aux sommets */}
        {[
          [300, 44], [522, 172], [522, 428], [300, 556], [78, 428], [78, 172],
        ].map(([x, y], i) => (
          <path
            key={i}
            d={`M ${x} ${y - 16} L ${x + 4} ${y - 4} L ${x + 16} ${y} L ${x + 4} ${y + 4} L ${x} ${y + 16} L ${x - 4} ${y + 4} L ${x - 16} ${y} L ${x - 4} ${y - 4} Z`}
            fill="url(#prism-edge)"
            fillOpacity="0.85"
          />
        ))}
      </motion.svg>

      {/* Onde prismatique cristalline au retournement */}
      {flipping && !reduce && (
        <motion.div
          className="absolute left-1/2 top-1/2 h-[38vmin] w-[38vmin] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-sky-200/80 shadow-[0_0_60px_rgba(196,181,253,0.65)]"
          initial={{ scale: 0.3, opacity: 0.95 }}
          animate={{ scale: 2.5, opacity: 0 }}
          transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
        />
      )}
    </>
  );
}

/** Secrète : obsidienne mate, doubles filets or champagne, angles biseautés & 4 diamants (Option 1 Haute Horlogerie). */
function SecreteShapes({ active, flipping, reduce }: { active: boolean; flipping: boolean; reduce: boolean }) {
  return (
    <>
      {/* Aura champagne sobre derrière la carte */}
      <motion.div
        className="absolute left-1/2 top-1/2 h-[66vmin] w-[52vmin] -translate-x-1/2 -translate-y-1/2 rounded-[12%] blur-3xl"
        style={{ background: "radial-gradient(circle, rgba(243,213,134,0.24), rgba(184,142,61,0.08) 58%, transparent 78%)" }}
        animate={{ scale: active ? 1.15 : 0.85, opacity: active ? 0.95 : 0.45 }}
        transition={{ duration: 0.8 }}
      />

      {/* Cadres architecturaux imbriqués (doubles filets or + angles biseautés + 4 diamants N/S/E/O) */}
      <motion.svg
        viewBox="0 0 600 760"
        className="absolute left-1/2 top-1/2 h-[min(86vh,740px)] w-auto -translate-x-1/2 -translate-y-1/2"
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: active ? 1 : 0.95, opacity: active ? 0.78 : 0.35 }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
      >
        <defs>
          <linearGradient id="sec-gold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fff3cc" />
            <stop offset="45%" stopColor="#d4af57" />
            <stop offset="100%" stopColor="#f3d586" />
          </linearGradient>
        </defs>
        {/* Double filet rectangulaire extérieur */}
        <rect x="44" y="44" width="512" height="672" rx="18" fill="none" stroke="url(#sec-gold)" strokeWidth="1.2" strokeOpacity="0.45" />
        <rect x="58" y="58" width="484" height="644" rx="12" fill="none" stroke="url(#sec-gold)" strokeWidth="0.9" strokeOpacity="0.28" />
        {/* 4 angles biseautés architecturaux */}
        <path d="M 44 116 L 44 44 L 116 44 M 484 44 L 556 44 L 556 116 M 556 644 L 556 716 L 484 716 M 116 716 L 44 716 L 44 644"
          fill="none" stroke="url(#sec-gold)" strokeWidth="3.5" strokeLinecap="square" />
        {/* 4 diamants or champagne (Nord, Sud, Est, Ouest — comme sur le cadre Option 1) */}
        <polygon points="300,34 310,44 300,54 290,44" fill="url(#sec-gold)" />
        <polygon points="300,706 310,716 300,726 290,716" fill="url(#sec-gold)" />
        <polygon points="34,380 44,370 54,380 44,390" fill="url(#sec-gold)" />
        <polygon points="546,380 556,370 566,380 556,390" fill="url(#sec-gold)" />
      </motion.svg>

      {/* Onde rectangulaire or champagne au retournement */}
      {flipping && !reduce && (
        <motion.div
          className="absolute left-1/2 top-1/2 aspect-[3/4] w-[36vmin] -translate-x-1/2 -translate-y-1/2 rounded-[6%] border border-amber-200/80 shadow-[0_0_50px_rgba(243,213,134,0.45)]"
          initial={{ scale: 0.75, opacity: 0.95 }}
          animate={{ scale: 2.1, opacity: 0 }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        />
      )}
    </>
  );
}
