"use client";

import { useId, type CSSProperties } from "react";
import type { Rarity } from "@/lib/types";

type Particle = {
  x: string;
  y: string;
  size: number;
  delay: string;
  dur: string;
  color: string;
};

const EPIC_DOTS: Particle[] = [
  { x: "3%", y: "14%", size: 2, delay: "0s", dur: "4.2s", color: "#d8b4fe" },
  { x: "96%", y: "18%", size: 2.5, delay: "0.7s", dur: "3.8s", color: "#c084fc" },
  { x: "2%", y: "48%", size: 2, delay: "1.4s", dur: "4.5s", color: "#e9d5ff" },
  { x: "97%", y: "52%", size: 2, delay: "2.1s", dur: "3.9s", color: "#c084fc" },
  { x: "4%", y: "82%", size: 2.5, delay: "0.4s", dur: "4.1s", color: "#d8b4fe" },
  { x: "95%", y: "84%", size: 2, delay: "1.8s", dur: "4.4s", color: "#e9d5ff" },
  { x: "26%", y: "1.5%", size: 2, delay: "1.1s", dur: "3.7s", color: "#d8b4fe" },
  { x: "72%", y: "98%", size: 2, delay: "2.5s", dur: "4.0s", color: "#c084fc" },
];

const LEGENDARY_DUST: Particle[] = [
  { x: "-3%", y: "12%", size: 1.5, delay: "0.2s", dur: "3.4s", color: "#fffbeb" },
  { x: "-6%", y: "24%", size: 2, delay: "1.1s", dur: "3.8s", color: "#fde047" },
  { x: "-4%", y: "36%", size: 1.5, delay: "0.5s", dur: "3.5s", color: "#fef08a" },
  { x: "-8%", y: "48%", size: 2, delay: "1.6s", dur: "3.1s", color: "#fbbf24" },
  { x: "-5%", y: "60%", size: 2.5, delay: "0.9s", dur: "3.7s", color: "#fffbeb" },
  { x: "-7%", y: "72%", size: 1.5, delay: "1.4s", dur: "3.3s", color: "#fde047" },
  { x: "-3%", y: "84%", size: 2, delay: "0.4s", dur: "3.6s", color: "#fbbf24" },
  { x: "103%", y: "14%", size: 1.5, delay: "0.6s", dur: "3.5s", color: "#fef08a" },
  { x: "106%", y: "26%", size: 2, delay: "1.5s", dur: "3.2s", color: "#fbbf24" },
  { x: "104%", y: "38%", size: 1.5, delay: "0.3s", dur: "3.8s", color: "#fffbeb" },
  { x: "108%", y: "50%", size: 2, delay: "1.9s", dur: "3.1s", color: "#fde047" },
  { x: "105%", y: "62%", size: 2.5, delay: "1.0s", dur: "3.6s", color: "#fef08a" },
  { x: "107%", y: "74%", size: 1.5, delay: "0.7s", dur: "3.4s", color: "#fbbf24" },
  { x: "102%", y: "86%", size: 2, delay: "1.8s", dur: "3.5s", color: "#fde047" },
  { x: "16%", y: "-3%", size: 1.5, delay: "0.4s", dur: "3.4s", color: "#fffbeb" },
  { x: "32%", y: "-5%", size: 2, delay: "1.3s", dur: "3.1s", color: "#fde047" },
  { x: "48%", y: "-7%", size: 2.5, delay: "0.2s", dur: "2.9s", color: "#fffbeb" },
  { x: "66%", y: "-5%", size: 1.5, delay: "1.7s", dur: "3.5s", color: "#fbbf24" },
  { x: "82%", y: "-3%", size: 2, delay: "0.8s", dur: "3.2s", color: "#fde047" },
  { x: "18%", y: "103%", size: 1.5, delay: "1.2s", dur: "3.5s", color: "#fef08a" },
  { x: "38%", y: "105%", size: 2, delay: "0.5s", dur: "3.2s", color: "#fbbf24" },
  { x: "52%", y: "107%", size: 2.5, delay: "1.4s", dur: "3.3s", color: "#fffbeb" },
  { x: "68%", y: "105%", size: 1.5, delay: "0.8s", dur: "3.6s", color: "#fde047" },
  { x: "84%", y: "103%", size: 2, delay: "2.0s", dur: "3.4s", color: "#fbbf24" },
];

const PRISMATIC_SPARKS: Particle[] = [
  { x: "20%", y: "-3%", size: 1.5, delay: "0.2s", dur: "3.2s", color: "#f0f9ff" },
  { x: "78%", y: "-4%", size: 1.5, delay: "1.0s", dur: "3.0s", color: "#7dd3fc" },
  { x: "-4%", y: "18%", size: 1.5, delay: "0.4s", dur: "3.1s", color: "#7dd3fc" },
  { x: "-3%", y: "44%", size: 1.5, delay: "1.3s", dur: "2.9s", color: "#c084fc" },
  { x: "-4%", y: "68%", size: 1.5, delay: "0.7s", dur: "3.3s", color: "#f0f9ff" },
  { x: "-2%", y: "88%", size: 2, delay: "0.3s", dur: "2.7s", color: "#e879f9" },
  { x: "104%", y: "22%", size: 2, delay: "0.8s", dur: "3.0s", color: "#7dd3fc" },
  { x: "103%", y: "48%", size: 1.5, delay: "1.5s", dur: "3.2s", color: "#c084fc" },
  { x: "104%", y: "74%", size: 1.5, delay: "1.2s", dur: "3.1s", color: "#38bdf8" },
  { x: "26%", y: "101%", size: 1.5, delay: "1.1s", dur: "3.1s", color: "#7dd3fc" },
];

function StarGlint({
  x,
  y,
  size = 18,
  color = "#ffffff",
  delay = "0s",
  dur = "3s",
  animated = true,
}: {
  x: string;
  y: string;
  size?: number;
  color?: string;
  delay?: string;
  dur?: string;
  animated?: boolean;
}) {
  const style = {
    left: x,
    top: y,
    width: size,
    height: size,
    ...(animated ? { animationDelay: delay, animationDuration: dur } : { opacity: 0.78 }),
    color,
    filter: "drop-shadow(0 0 5px currentColor)",
  } as CSSProperties;

  return (
    <svg
      viewBox="0 0 24 24"
      className={`${animated ? "card-vfx-twinkle " : ""}pointer-events-none absolute -translate-x-1/2 -translate-y-1/2`}
      style={style}
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M12 0 L13 11 L24 12 L13 13 L12 24 L11 13 L0 12 L11 11 Z"
      />
      <circle cx="12" cy="12" r="1.8" fill="#ffffff" />
    </svg>
  );
}

function RimFlare({
  x,
  y,
  size = 28,
  delay = "0s",
  dur = "3.2s",
  tone = "gold",
  animated = true,
}: {
  x: string;
  y: string;
  size?: number;
  delay?: string;
  dur?: string;
  tone?: "gold" | "prism";
  animated?: boolean;
}) {
  const glowBg =
    tone === "prism"
      ? "radial-gradient(circle, rgba(240,249,255,0.95) 0%, rgba(56,189,248,0.52) 40%, transparent 72%)"
      : "radial-gradient(circle, rgba(255,252,230,0.92) 0%, rgba(253,224,71,0.45) 40%, transparent 72%)";
  const starFill = tone === "prism" ? "#f0f9ff" : "#fffbeb";

  return (
    <div
      className={`${animated ? "card-vfx-glint " : ""}pointer-events-none absolute -translate-x-1/2 -translate-y-1/2`}
      style={{
        left: x,
        top: y,
        width: size,
        height: size,
        ...(animated ? { animationDelay: delay, animationDuration: dur } : { opacity: 0.78 }),
      }}
      aria-hidden="true"
    >
      <div className="absolute inset-[18%] rounded-full" style={{ background: glowBg }} />
      <svg viewBox="0 0 48 48" className="relative h-full w-full">
        <path
          fill={starFill}
          d="M24 0 L24.9 23.1 L48 24 L24.9 24.9 L24 48 L23.1 24.9 L0 24 L23.1 23.1 Z"
        />
        <circle cx="24" cy="24" r="2.2" fill="#ffffff" />
      </svg>
    </div>
  );
}

function ParticleDots({ items, animated = true, opacityClass = "" }: { items: Particle[]; animated?: boolean; opacityClass?: string }) {
  return (
    <>
      {items.map((p, idx) => (
        <span
          key={idx}
          className={`${animated ? "card-vfx-float " : `${opacityClass} `}pointer-events-none absolute rounded-full`}
          style={{
            left: p.x,
            top: p.y,
            width: p.size,
            height: p.size,
            backgroundColor: p.color,
            boxShadow: `0 0 ${p.size * 2.5}px ${p.color}`,
            ...(animated ? { animationDelay: p.delay, animationDuration: p.dur } : {}),
          }}
        />
      ))}
    </>
  );
}

const STATIC_EPIC_DOTS = [EPIC_DOTS[0], EPIC_DOTS[1], EPIC_DOTS[4], EPIC_DOTS[5]];
const STATIC_LEGENDARY_DUST = [
  LEGENDARY_DUST[0],
  LEGENDARY_DUST[3],
  LEGENDARY_DUST[6],
  LEGENDARY_DUST[8],
  LEGENDARY_DUST[11],
  LEGENDARY_DUST[16],
];
const LEGENDARY_RAYS_BG =
  "conic-gradient(from -16deg at 50% 50%, transparent 0deg, rgba(245,158,11,0.12) 6deg, rgba(254,240,138,0.58) 16deg, rgba(245,158,11,0.12) 26deg, transparent 34deg, transparent 54deg, rgba(245,158,11,0.08) 58deg, rgba(253,224,71,0.36) 62deg, rgba(245,158,11,0.08) 66deg, transparent 72deg, transparent 94deg, rgba(245,158,11,0.12) 98deg, rgba(254,240,138,0.54) 106deg, rgba(245,158,11,0.12) 114deg, transparent 122deg, transparent 142deg, rgba(245,158,11,0.08) 146deg, rgba(253,224,71,0.34) 150deg, rgba(245,158,11,0.08) 154deg, transparent 160deg, transparent 184deg, rgba(245,158,11,0.12) 188deg, rgba(254,240,138,0.58) 196deg, rgba(245,158,11,0.12) 204deg, transparent 212deg, transparent 234deg, rgba(245,158,11,0.08) 238deg, rgba(253,224,71,0.36) 242deg, rgba(245,158,11,0.08) 246deg, transparent 252deg, transparent 274deg, rgba(245,158,11,0.12) 278deg, rgba(254,240,138,0.54) 286deg, rgba(245,158,11,0.12) 294deg, transparent 302deg, transparent 322deg, rgba(245,158,11,0.08) 326deg, rgba(253,224,71,0.34) 330deg, rgba(245,158,11,0.08) 334deg, transparent 340deg, transparent 360deg)";
const LEGENDARY_RAYS_MASK = "radial-gradient(ellipse closest-side, black 32%, rgba(0,0,0,0.45) 62%, transparent 98%)";

/**
 * VFX d'arrière-plan (dans `.card-vfx-back`, pivote avec `.card-3d-body` à `translateZ(-8px)`).
 * Rendu en mode interactif, ou en version statique allégée (`staticOnly`) dans la grille de collection.
 */
export function CardVfxBack({ rarity, staticOnly = false }: { rarity: Rarity; staticOnly?: boolean }) {
  const uid = useId();
  if (rarity === "commun" || rarity === "rare") return null;

  if (staticOnly) {
    if (rarity === "epique") {
      return <ParticleDots items={STATIC_EPIC_DOTS} animated={false} opacityClass="opacity-75" />;
    }
    if (rarity === "legendaire") {
      return (
        <>
          <div
            className="pointer-events-none absolute -inset-[18%] opacity-55"
            style={{
              background: LEGENDARY_RAYS_BG,
              maskImage: LEGENDARY_RAYS_MASK,
              WebkitMaskImage: LEGENDARY_RAYS_MASK,
            }}
          />
          <ParticleDots items={STATIC_LEGENDARY_DUST} animated={false} opacityClass="opacity-70" />
        </>
      );
    }
    return null;
  }

  if (rarity === "epique") {
    return (
      <>
        <div
          className="absolute left-[6.5%] top-[5%] h-[90%] w-[87%] rounded-[5%/3.8%] opacity-85 blur-[4px]"
          style={{
            background: "rgba(168,85,247,0.26)",
            boxShadow: "0 0 22px 4px rgba(168,85,247,0.45), 0 0 42px 8px rgba(126,34,206,0.22)",
          }}
        />
        <ParticleDots items={EPIC_DOTS} />
      </>
    );
  }

  if (rarity === "legendaire") {
    return (
      <>
        {/* Halo doré chaud collé au cadre */}
        <div
          className="card-vfx-pulse absolute left-[6.5%] top-[5%] h-[90%] w-[87%] rounded-[5%/3.8%] blur-[4px]"
          style={{
            background: "rgba(251,191,36,0.34)",
            boxShadow: "0 0 22px 4px rgba(251,191,36,0.52), 0 0 52px 12px rgba(217,119,6,0.3)",
          }}
        />
        {/* Couche 1 : longs faisceaux cardinaux gras + 4 diagonales principales (CSS pur, 60 FPS) */}
        <div
          className="card-vfx-breathe pointer-events-none absolute -inset-[34%]"
          style={{
            background: LEGENDARY_RAYS_BG,
            maskImage: LEGENDARY_RAYS_MASK,
            WebkitMaskImage: LEGENDARY_RAYS_MASK,
          }}
        />
        {/* Couche 2 : faisceaux secondaires plus courts et variés */}
        <div
          className="pointer-events-none absolute -inset-[23%]"
          style={{
            background:
              "conic-gradient(from 0deg at 50% 50%, transparent 0deg, transparent 15deg, rgba(253,224,71,0.26) 19deg, transparent 23deg, transparent 63deg, rgba(253,224,71,0.32) 68deg, transparent 73deg, transparent 108deg, rgba(253,224,71,0.24) 112deg, transparent 116deg, transparent 153deg, rgba(253,224,71,0.3) 158deg, transparent 163deg, transparent 197deg, rgba(253,224,71,0.26) 201deg, transparent 205deg, transparent 243deg, rgba(253,224,71,0.32) 248deg, transparent 253deg, transparent 289deg, rgba(253,224,71,0.24) 293deg, transparent 297deg, transparent 336deg, rgba(253,224,71,0.3) 341deg, transparent 346deg, transparent 360deg)",
            maskImage: "radial-gradient(ellipse closest-side, black 32%, rgba(0,0,0,0.4) 60%, transparent 98%)",
            WebkitMaskImage: "radial-gradient(ellipse closest-side, black 32%, rgba(0,0,0,0.4) 60%, transparent 98%)",
          }}
        />
        <ParticleDots items={LEGENDARY_DUST} />
      </>
    );
  }

  if (rarity === "prismatique") {
    return (
      <>
        {/* Galaxie asymétrique et organique, masquée à l'intérieur des bordures pour garder le gris/noir pur */}
        <svg
          viewBox="-35 -46.67 170 226.67"
          className="card-vfx-aurora pointer-events-none absolute -inset-[35%] h-[170%] w-[170%]"
          aria-hidden="true"
        >
          <defs>
            <filter id={`${uid}-nebula`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="4.5" />
            </filter>
            <filter id={`${uid}-mask`} x="-10%" y="-10%" width="120%" height="120%">
              <feGaussianBlur stdDeviation="2.2" />
            </filter>
            <mask id={`${uid}-outer`}>
              <rect x="-35" y="-47" width="170" height="227" fill="#ffffff" />
              <rect x="6.5" y="5.8" width="87" height="116.5" rx="4.5" fill="#000000" filter={`url(#${uid}-mask)`} />
            </mask>
          </defs>
          <g mask={`url(#${uid}-outer)`} filter={`url(#${uid}-nebula)`}>
            {/* Halos galactiques resserrés près des coins et des pointes d'étoiles */}
            <ellipse cx="86" cy="7" rx="18" ry="8" transform="rotate(-18 86 7)" fill="rgba(56,189,248,0.34)" />
            <ellipse cx="14" cy="9" rx="16" ry="7" transform="rotate(16 14 9)" fill="rgba(56,189,248,0.28)" />
            <ellipse cx="4" cy="64" rx="8" ry="18" fill="rgba(168,85,247,0.28)" />
            <ellipse cx="96" cy="64" rx="8" ry="18" fill="rgba(56,189,248,0.28)" />
            <ellipse cx="14" cy="121" rx="18" ry="8" transform="rotate(-14 14 121)" fill="rgba(217,70,239,0.32)" />
            <ellipse cx="86" cy="121" rx="18" ry="8" transform="rotate(14 86 121)" fill="rgba(139,92,246,0.32)" />
            <ellipse cx="50" cy="126" rx="16" ry="7" fill="rgba(56,189,248,0.26)" />
          </g>
        </svg>
        <ParticleDots items={PRISMATIC_SPARKS} />
      </>
    );
  }

  // Secret (unique) : aura cyber cyan/rouge serrée autour du cadre
  return (
    <div
      className="card-secret-back-glow pointer-events-none absolute left-[9%] top-[5%] h-[90%] w-[82%] rounded-[3%]"
      style={{
        boxShadow:
          "-5px 0 26px 2px rgba(239,68,68,0.36), 5px 0 28px 3px rgba(34,211,238,0.44), 0 0 54px 8px rgba(6,182,212,0.18)",
      }}
    />
  );
}

/**
 * VFX d'avant-plan (dans `.card-vfx-front`, pivote avec `.card-3d-body`).
 */
export function CardVfxFront({ rarity, staticOnly = false }: { rarity: Rarity; staticOnly?: boolean }) {
  if (rarity === "commun" || rarity === "rare") return null;

  if (rarity === "prismatique") {
    const posStyle = { left: "-15.75%", top: "-15.67%", width: "131.62%", height: "129.71%" };
    const spotMask = "radial-gradient(circle, black 0%, rgba(0,0,0,0.6) 38%, transparent 72%)";
    const basePlasma = (
      // eslint-disable-next-line @next/next/no-img-element -- overlay WebP transparent extrait de Prismatique_effect.jpeg
      <img
        src="/frames/prismatique-vfx.webp"
        alt=""
        draggable={false}
        className="pointer-events-none absolute max-w-none select-none opacity-85"
        style={{ ...posStyle, filter: "saturate(1.2) brightness(1.12)" }}
      />
    );

    if (staticOnly) return basePlasma;

    return (
      <>
        {/* Couche de base fixe */}
        {basePlasma}
        {/* Onde 1 : suit les rubans de plasma dans le sens horaire */}
        {/* eslint-disable-next-line @next/next/no-img-element -- passe de ruissellement horaire */}
        <img
          src="/frames/prismatique-vfx.webp"
          alt=""
          draggable={false}
          className="card-vfx-plasma-flow pointer-events-none absolute max-w-none select-none"
          style={{
            ...posStyle,
            filter: "brightness(2.05) saturate(1.42)",
            maskImage: spotMask,
            WebkitMaskImage: spotMask,
            maskSize: "58% 46%",
            WebkitMaskSize: "58% 46%",
            maskRepeat: "no-repeat",
            WebkitMaskRepeat: "no-repeat",
          }}
        />
        {/* Onde 2 : contre-courant asynchrone le long des bords */}
        {/* eslint-disable-next-line @next/next/no-img-element -- passe de ruissellement anti-horaire */}
        <img
          src="/frames/prismatique-vfx.webp"
          alt=""
          draggable={false}
          className="card-vfx-plasma-flow-rev pointer-events-none absolute max-w-none select-none"
          style={{
            ...posStyle,
            filter: "brightness(1.85) saturate(1.35) hue-rotate(-14deg)",
            maskImage: spotMask,
            WebkitMaskImage: spotMask,
            maskSize: "50% 40%",
            WebkitMaskSize: "50% 40%",
            maskRepeat: "no-repeat",
            WebkitMaskRepeat: "no-repeat",
          }}
        />
        <RimFlare x="50%" y="91.7%" size={34} delay="0s" dur="2.6s" tone="prism" />
        <RimFlare x="8.5%" y="92%" size={28} delay="0.8s" dur="2.8s" tone="prism" />
        <RimFlare x="92.5%" y="6.5%" size={20} delay="1.4s" dur="3.0s" tone="prism" />
        <RimFlare x="5.8%" y="50%" size={18} delay="0.4s" dur="3.1s" tone="prism" />
        <RimFlare x="94.2%" y="50%" size={18} delay="1.1s" dur="3.1s" tone="prism" />
      </>
    );
  }

  if (staticOnly) {
    if (rarity === "epique") {
      return (
        <>
          <StarGlint x="22%" y="4.2%" size={12} color="#f3e8ff" animated={false} />
          <StarGlint x="94.8%" y="32%" size={10} color="#d8b4fe" animated={false} />
        </>
      );
    }
    if (rarity === "legendaire") {
      return (
        <>
          <RimFlare x="50%" y="4.2%" size={24} animated={false} />
          <RimFlare x="94.6%" y="38%" size={20} animated={false} />
          <RimFlare x="85.5%" y="92%" size={18} animated={false} />
        </>
      );
    }
    return null;
  }

  if (rarity === "epique") {
    return (
      <>
        <StarGlint x="22%" y="4.2%" size={14} color="#f3e8ff" delay="0.2s" dur="3.4s" />
        <StarGlint x="94.8%" y="32%" size={11} color="#d8b4fe" delay="1.6s" dur="3.8s" />
      </>
    );
  }

  if (rarity === "legendaire") {
    return (
      <>
        <RimFlare x="50%" y="4.2%" size={34} delay="0s" dur="2.8s" />
        <RimFlare x="24%" y="4.2%" size={20} delay="0.7s" dur="3.3s" />
        <RimFlare x="94.6%" y="38%" size={32} delay="1.0s" dur="3.0s" />
        <RimFlare x="5.4%" y="62%" size={24} delay="1.6s" dur="3.1s" />
        <RimFlare x="85.5%" y="92%" size={26} delay="1.2s" dur="2.9s" />
      </>
    );
  }

  // Secret (unique) : glitch cyber inspiré de Secret_move_effect.gif
  // 2 fantômes chromatiques RGB + 3 tranches de déchirure horizontale + éclats de bordure
  const secretFrameStyle: CSSProperties = { left: "-7%", top: "-7%", width: "114%", height: "114%" };
  const secretShards = [
    { left: "2.5%", top: "17%", width: "13%", height: "1.1%", color: "#22d3ee", cls: "card-secret-shard-a", z: 7 },
    { left: "86%", top: "24%", width: "12%", height: "1.0%", color: "#f8fafc", cls: "card-secret-shard-b", z: 3 },
    { left: "1.5%", top: "49%", width: "15%", height: "1.2%", color: "#ef4444", cls: "card-secret-shard-a", z: 7 },
    { left: "84%", top: "58%", width: "14%", height: "1.1%", color: "#22d3ee", cls: "card-secret-shard-b", z: 7 },
    { left: "3%", top: "73%", width: "12%", height: "1.0%", color: "#a5f3fc", cls: "card-secret-shard-a", z: 3 },
    { left: "85%", top: "82%", width: "13%", height: "1.2%", color: "#ef4444", cls: "card-secret-shard-b", z: 7 },
    { left: "22%", top: "4.5%", width: "16%", height: "0.9%", color: "#22d3ee", cls: "card-secret-shard-b", z: 3 },
    { left: "66%", top: "6.5%", width: "12%", height: "0.9%", color: "#f8fafc", cls: "card-secret-shard-a", z: 7 },
    { left: "4%", top: "33%", width: "11%", height: "0.9%", color: "#22d3ee", cls: "card-secret-shard-b", z: 3 },
    { left: "58%", top: "94.5%", width: "14%", height: "1.0%", color: "#ef4444", cls: "card-secret-shard-a", z: 7 },
  ];

  return (
    <>
      {/* Fantôme chromatique rouge */}
      {/* eslint-disable-next-line @next/next/no-img-element -- couche glitch RGB */}
      <img
        src="/frames/unique.webp"
        alt=""
        draggable={false}
        className="card-secret-chroma-red pointer-events-none absolute max-w-none select-none mix-blend-screen"
        style={{
          ...secretFrameStyle,
          filter: "brightness(1.35) sepia(1) hue-rotate(-55deg) saturate(5)",
        }}
      />
      {/* Fantôme chromatique cyan */}
      {/* eslint-disable-next-line @next/next/no-img-element -- couche glitch RGB */}
      <img
        src="/frames/unique.webp"
        alt=""
        draggable={false}
        className="card-secret-chroma-cyan pointer-events-none absolute max-w-none select-none mix-blend-screen"
        style={{
          ...secretFrameStyle,
          filter: "brightness(1.35) sepia(1) hue-rotate(135deg) saturate(5)",
        }}
      />
      {/* Tranche 1 : bandeau de titre */}
      {/* eslint-disable-next-line @next/next/no-img-element -- tranche de déchirure horizontale */}
      <img
        src="/frames/unique.webp"
        alt=""
        draggable={false}
        className="card-secret-slice-1 pointer-events-none absolute max-w-none select-none"
        style={{ ...secretFrameStyle, clipPath: "inset(14.9% 0 75.4% 0)" }}
      />
      {/* Tranche 2 : bande médiane-basse */}
      {/* eslint-disable-next-line @next/next/no-img-element -- tranche de déchirure horizontale */}
      <img
        src="/frames/unique.webp"
        alt=""
        draggable={false}
        className="card-secret-slice-2 pointer-events-none absolute max-w-none select-none"
        style={{ ...secretFrameStyle, clipPath: "inset(53.5% 0 28.9% 0)" }}
      />
      {/* Tranche 3 : bord inférieur */}
      {/* eslint-disable-next-line @next/next/no-img-element -- tranche de déchirure horizontale */}
      <img
        src="/frames/unique.webp"
        alt=""
        draggable={false}
        className="card-secret-slice-3 pointer-events-none absolute max-w-none select-none"
        style={{ ...secretFrameStyle, clipPath: "inset(79.8% 0 9.6% 0)" }}
      />
      {/* Éclats horizontaux en 3D sur les bords du cadre */}
      {secretShards.map((s, idx) => (
        <div
          key={idx}
          className="pointer-events-none absolute"
          style={{
            left: s.left,
            top: s.top,
            width: s.width,
            height: s.height,
            transform: `translateZ(${s.z}px)`,
            transformStyle: "preserve-3d",
          }}
        >
          <span
            className={`${s.cls} pointer-events-none absolute inset-0`}
            style={{
              backgroundColor: s.color,
              boxShadow: `0 0 6px ${s.color}`,
            }}
          />
        </div>
      ))}
    </>
  );
}
