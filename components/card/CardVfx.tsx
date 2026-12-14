"use client";

import type { CSSProperties } from "react";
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
  { x: "20%", y: "-2%", size: 1.5, delay: "0.2s", dur: "3.2s", color: "#f0f9ff" },
  { x: "78%", y: "-3%", size: 1.5, delay: "1.0s", dur: "3.0s", color: "#c084fc" },
  { x: "-2%", y: "18%", size: 1.5, delay: "0.4s", dur: "3.1s", color: "#7dd3fc" },
  { x: "-3%", y: "42%", size: 1.5, delay: "1.3s", dur: "2.9s", color: "#c084fc" },
  { x: "-3%", y: "66%", size: 1.5, delay: "0.7s", dur: "3.3s", color: "#f0f9ff" },
  { x: "-1%", y: "88%", size: 2, delay: "0.3s", dur: "2.7s", color: "#e879f9" },
  { x: "102%", y: "22%", size: 2, delay: "0.8s", dur: "3.0s", color: "#7dd3fc" },
  { x: "103%", y: "48%", size: 1.5, delay: "1.5s", dur: "3.2s", color: "#c084fc" },
  { x: "102%", y: "74%", size: 1.5, delay: "1.2s", dur: "3.1s", color: "#38bdf8" },
  { x: "26%", y: "100%", size: 1.5, delay: "1.1s", dur: "3.1s", color: "#7dd3fc" },
];

function StarGlint({
  x,
  y,
  size = 18,
  color = "#ffffff",
  delay = "0s",
  dur = "3s",
}: {
  x: string;
  y: string;
  size?: number;
  color?: string;
  delay?: string;
  dur?: string;
}) {
  const style = {
    left: x,
    top: y,
    width: size,
    height: size,
    animationDelay: delay,
    animationDuration: dur,
    color,
    filter: "drop-shadow(0 0 5px currentColor)",
  } as CSSProperties;

  return (
    <svg
      viewBox="0 0 24 24"
      className="card-vfx-twinkle pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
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
}: {
  x: string;
  y: string;
  size?: number;
  delay?: string;
  dur?: string;
  tone?: "gold" | "prism";
}) {
  const glowBg =
    tone === "prism"
      ? "radial-gradient(circle, rgba(240,249,255,0.95) 0%, rgba(56,189,248,0.52) 40%, transparent 72%)"
      : "radial-gradient(circle, rgba(255,252,230,0.92) 0%, rgba(253,224,71,0.45) 40%, transparent 72%)";
  const starFill = tone === "prism" ? "#f0f9ff" : "#fffbeb";

  return (
    <div
      className="card-vfx-glint pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
      style={{ left: x, top: y, width: size, height: size, animationDelay: delay, animationDuration: dur }}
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

function ParticleDots({ items }: { items: Particle[] }) {
  return (
    <>
      {items.map((p, idx) => (
        <span
          key={idx}
          className="card-vfx-float pointer-events-none absolute rounded-full"
          style={{
            left: p.x,
            top: p.y,
            width: p.size,
            height: p.size,
            backgroundColor: p.color,
            boxShadow: `0 0 ${p.size * 2.5}px ${p.color}`,
            animationDelay: p.delay,
            animationDuration: p.dur,
          }}
        />
      ))}
    </>
  );
}

/**
 * VFX d'arrière-plan (dans `.card-vfx-back`, pivote avec `.card-3d-body` à `translateZ(-8px)`).
 * Uniquement rendu en mode interactif (inspection & ouverture de booster).
 */
export function CardVfxBack({ rarity }: { rarity: Rarity }) {
  if (rarity === "commun" || rarity === "rare") return null;

  if (rarity === "epique") {
    return (
      <>
        <div
          className="absolute left-[5.5%] top-[4.2%] h-[91.6%] w-[89%] rounded-[4.5%/3.4%] opacity-85"
          style={{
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
          className="card-vfx-pulse absolute left-[5.5%] top-[4.2%] h-[91.6%] w-[89%] rounded-[4.5%/3.4%]"
          style={{
            boxShadow: "0 0 22px 4px rgba(251,191,36,0.52), 0 0 52px 12px rgba(217,119,6,0.3)",
          }}
        />
        {/* Couche 1 : longs faisceaux cardinaux gras + 4 diagonales principales (CSS pur, 60 FPS) */}
        <div
          className="card-vfx-breathe pointer-events-none absolute -inset-[34%]"
          style={{
            background:
              "conic-gradient(from -10deg at 50% 50%, rgba(245,158,11,0.12) 0deg, rgba(254,240,138,0.58) 10deg, rgba(245,158,11,0.12) 20deg, transparent 28deg, transparent 48deg, rgba(245,158,11,0.08) 52deg, rgba(253,224,71,0.36) 56deg, rgba(245,158,11,0.08) 60deg, transparent 66deg, transparent 88deg, rgba(245,158,11,0.12) 92deg, rgba(254,240,138,0.54) 100deg, rgba(245,158,11,0.12) 108deg, transparent 116deg, transparent 136deg, rgba(245,158,11,0.08) 140deg, rgba(253,224,71,0.34) 144deg, rgba(245,158,11,0.08) 148deg, transparent 154deg, transparent 178deg, rgba(245,158,11,0.12) 182deg, rgba(254,240,138,0.58) 190deg, rgba(245,158,11,0.12) 198deg, transparent 206deg, transparent 228deg, rgba(245,158,11,0.08) 232deg, rgba(253,224,71,0.36) 236deg, rgba(245,158,11,0.08) 240deg, transparent 246deg, transparent 268deg, rgba(245,158,11,0.12) 272deg, rgba(254,240,138,0.54) 280deg, rgba(245,158,11,0.12) 288deg, transparent 296deg, transparent 316deg, rgba(245,158,11,0.08) 320deg, rgba(253,224,71,0.34) 324deg, rgba(245,158,11,0.08) 328deg, transparent 334deg, transparent 360deg)",
            maskImage: "radial-gradient(ellipse closest-side, black 32%, rgba(0,0,0,0.45) 62%, transparent 98%)",
            WebkitMaskImage: "radial-gradient(ellipse closest-side, black 32%, rgba(0,0,0,0.45) 62%, transparent 98%)",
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
        <div
          className="absolute left-[5.5%] top-[4.2%] h-[91.6%] w-[89%] rounded-[4.5%/3.4%]"
          style={{
            boxShadow:
              "0 0 18px 3px rgba(56,189,248,0.55), -6px -4px 36px 8px rgba(56,189,248,0.28), 6px 4px 44px 10px rgba(168,85,247,0.34)",
          }}
        />
        <ParticleDots items={PRISMATIC_SPARKS} />
      </>
    );
  }

  // Unique 1/1 : base propre dorée/prestigieuse en attendant la cinématique dédiée
  return (
    <>
      <div
        className="card-vfx-pulse absolute left-[5.5%] top-[4.2%] h-[91.6%] w-[89%] rounded-[4.5%/3.4%]"
        style={{
          boxShadow: "0 0 30px 6px rgba(253,230,138,0.55), 0 0 70px 14px rgba(217,119,6,0.28)",
        }}
      />
      <div
        className="card-vfx-rays pointer-events-none absolute -inset-[35%] opacity-60 blur-[8px]"
        style={{
          background:
            "conic-gradient(from 45deg at 50% 50%, transparent 0deg, rgba(254,243,199,0.4) 20deg, transparent 45deg, transparent 90deg, rgba(251,191,36,0.35) 110deg, transparent 135deg, transparent 180deg, rgba(254,243,199,0.4) 200deg, transparent 225deg, transparent 270deg, rgba(251,191,36,0.35) 290deg, transparent 315deg)",
          maskImage: "radial-gradient(ellipse closest-side, black 30%, rgba(0,0,0,0.45) 55%, transparent 98%)",
          WebkitMaskImage: "radial-gradient(ellipse closest-side, black 30%, rgba(0,0,0,0.45) 55%, transparent 98%)",
        }}
      />
    </>
  );
}

/**
 * VFX d'avant-plan (dans `.card-vfx-front`, pivote avec `.card-3d-body`).
 */
export function CardVfxFront({ rarity }: { rarity: Rarity }) {
  if (rarity === "commun" || rarity === "rare") return null;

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

  if (rarity === "prismatique") {
    const posStyle = { left: "-15.75%", top: "-15.67%", width: "131.62%", height: "129.71%" };
    const spotMask = "radial-gradient(circle, black 0%, rgba(0,0,0,0.6) 38%, transparent 72%)";

    return (
      <>
        {/* Couche de base fixe */}
        {/* eslint-disable-next-line @next/next/no-img-element -- overlay WebP transparent extrait de Prismatique_effect.jpeg */}
        <img
          src="/frames/prismatique-vfx.webp"
          alt=""
          draggable={false}
          className="pointer-events-none absolute max-w-none select-none opacity-85"
          style={{ ...posStyle, filter: "saturate(1.18) brightness(1.08)" }}
        />
        {/* Onde 1 : suit les rubans de plasma dans le sens horaire */}
        {/* eslint-disable-next-line @next/next/no-img-element -- passe de ruissellement horaire */}
        <img
          src="/frames/prismatique-vfx.webp"
          alt=""
          draggable={false}
          className="card-vfx-plasma-flow pointer-events-none absolute max-w-none select-none"
          style={{
            ...posStyle,
            filter: "brightness(1.6) saturate(1.3)",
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
            filter: "brightness(1.45) saturate(1.25) hue-rotate(-14deg)",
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

  // Unique 1/1 : base sobre et prestigieuse
  return (
    <>
      <StarGlint x="50%" y="3.8%" size={20} color="#fefce8" delay="0s" dur="2.8s" />
      <StarGlint x="50%" y="95.8%" size={16} color="#fde68a" delay="1.1s" dur="2.8s" />
      <StarGlint x="5.2%" y="50%" size={14} color="#fef3c7" delay="0.6s" dur="3.0s" />
      <StarGlint x="94.8%" y="50%" size={14} color="#fef3c7" delay="1.7s" dur="3.0s" />
    </>
  );
}
