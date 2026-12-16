"use client";

import { useEffect, useRef } from "react";

type Props = {
  mode: "in" | "out";
};

const W = 240;
const H = 320;
const CELL = 5;
const COLS = W / CELL; // 48
const ROWS = H / CELL; // 64
const TOTAL = COLS * ROWS; // 3072
const DURATION_IN_MS = 1360;
const DURATION_OUT_MS = 1180;

// Amas de couleurs aléatoires façon corruption VRAM / glitch vidéo
const GLITCH_PALETTE = [
  "#ff00d4",
  "#39ff14",
  "#ffe600",
  "#00f0ff",
  "#ff1744",
  "#9b5de5",
  "#ff6d00",
  "#ffffff",
  "#00ffa6",
  "#ff3b9a",
  "#4d79ff",
  "#07090d",
];

function mulberry32(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Génère une carte d'infection virale organique (tentacules irréguliers partant du centre)
 * avec `infectTime` (front multicolore) et `voidTime` (faille sombre déchiquetée derrière le front).
 */
function buildViralField(seed: number) {
  const rand = mulberry32(seed);
  const infectTime = new Float32Array(TOTAL).fill(2);
  const voidTime = new Float32Array(TOTAL).fill(2);
  const infected = new Uint8Array(TOTAL);
  const frontier: number[] = [];

  // Graine irrégulière au centre
  const cx = Math.floor(COLS / 2);
  const cy = Math.floor(ROWS / 2);
  const startIdx = cy * COLS + cx;
  infected[startIdx] = 1;
  infectTime[startIdx] = 0;
  voidTime[startIdx] = 0.04;
  frontier.push(startIdx);

  // 7 branches principales orientées aléatoirement pour éviter toute forme circulaire
  const branchAngles = Array.from({ length: 7 }, (_, k) => (k / 7) * Math.PI * 2 + (rand() - 0.5) * 0.45);

  const maxInfected = Math.floor(TOTAL * 0.62);
  let count = 1;
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  while (frontier.length > 0 && count < maxInfected) {
    // Préférence forte pour les cellules récentes (bout des tentacules) afin de créer des vrilles virales
    const pickIdx =
      rand() < 0.72
        ? Math.max(0, frontier.length - 1 - Math.floor(Math.pow(rand(), 2) * Math.min(frontier.length, 48)))
        : Math.floor(rand() * frontier.length);
    const cur = frontier[pickIdx];
    const x = cur % COLS;
    const y = (cur / COLS) | 0;

    // Cherche voisins non infectés (+ rares sauts horizontaux façon glitch)
    const candidates: number[] = [];
    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS) {
        const ni = ny * COLS + nx;
        if (!infected[ni]) candidates.push(ni);
      }
    }
    if (rand() < 0.16) {
      const jumpX = x + (rand() > 0.5 ? 2 : -2);
      if (jumpX >= 0 && jumpX < COLS) {
        const ji = y * COLS + jumpX;
        if (!infected[ji]) candidates.push(ji);
      }
    }

    if (candidates.length === 0) {
      frontier[pickIdx] = frontier[frontier.length - 1];
      frontier.pop();
      continue;
    }

    // Pondère selon l'alignement avec une des branches virales pour étirer des filaments asymétriques
    let chosen = candidates[Math.floor(rand() * candidates.length)];
    let bestScore = -1;
    for (const ni of candidates) {
      const nx = ni % COLS;
      const ny = (ni / COLS) | 0;
      const ang = Math.atan2(ny - cy, nx - cx);
      let align = 0;
      for (const ba of branchAngles) {
        const diff = Math.abs(Math.atan2(Math.sin(ang - ba), Math.cos(ang - ba)));
        align = Math.max(align, Math.cos(diff));
      }
      const score = align * 0.65 + rand() * 0.7;
      if (score > bestScore) {
        bestScore = score;
        chosen = ni;
      }
    }

    infected[chosen] = 1;
    const progress = count / maxInfected;
    infectTime[chosen] = progress;
    // La faille sombre suit derrière les tentacules colorés avec une marge irrégulière
    voidTime[chosen] = Math.min(0.92, progress + 0.08 + rand() * 0.12);
    frontier.push(chosen);
    count++;
  }

  return { infectTime, voidTime };
}

/**
 * Corruption virale organique multicolore + faille sombre centrale dans la photo
 * lors de la plongée (« in ») et rétraction inverse pixel par pixel à la sortie (« out »).
 */
export default function SecretCorruptionCanvas({ mode }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const seedBase = mode === "in" ? 4242 : 4242;
    const { infectTime, voidTime } = buildViralField(seedBase);

    let raf = 0;
    let cancelled = false;
    const start = performance.now();
    const duration = mode === "in" ? DURATION_IN_MS : DURATION_OUT_MS;

    const render = (now: number) => {
      if (cancelled) return;
      const elapsed = now - start;
      const rawT = Math.min(1, Math.max(0, elapsed / duration));

      let p: number;
      if (mode === "in") {
        p = rawT < 0.14 ? (rawT / 0.14) * 0.18 : 0.18 + Math.pow((rawT - 0.14) / 0.86, 1.1) * 0.82;
      } else {
        p = Math.pow(1 - rawT, 1.15) * 0.98;
      }

      ctx.clearRect(0, 0, W, H);

      if (p > 0.005) {
        const tick = Math.floor(elapsed / 45);
        const rand = mulberry32(9001 + tick * 131);

        for (let i = 0; i < TOTAL; i++) {
          const it = infectTime[i];
          if (it > p) continue;

          const x = (i % COLS) * CELL;
          const y = ((i / COLS) | 0) * CELL;

          if (voidTime[i] <= p) {
            // Cœur de la faille sombre virale
            ctx.fillStyle = "#030407";
            ctx.fillRect(x, y, CELL, CELL);
            // Rares pixels morts multicolores qui crépitent dans le vide
            if (rand() < 0.03) {
              ctx.fillStyle = GLITCH_PALETTE[Math.floor(rand() * (GLITCH_PALETTE.length - 1))];
              ctx.fillRect(x + Math.floor(rand() * 3), y + Math.floor(rand() * 3), 2, 2);
            }
          } else {
            // Front viral actif : amas de micro-pixels et barres de couleurs aléatoires
            const subCount = rand() < 0.6 ? 2 : 3;
            for (let s = 0; s < subCount; s++) {
              ctx.fillStyle = GLITCH_PALETTE[Math.floor(rand() * GLITCH_PALETTE.length)];
              const sx = x + Math.floor(rand() * 3);
              const sy = y + Math.floor(rand() * 4);
              const sw = 2 + Math.floor(rand() * 5);
              const sh = 1 + Math.floor(rand() * 3);
              ctx.fillRect(sx, sy, sw, sh);
            }

            // Rares traînées horizontales de corruption qui débordent des tentacules
            if (rand() < 0.045) {
              ctx.fillStyle = GLITCH_PALETTE[Math.floor(rand() * (GLITCH_PALETTE.length - 1))];
              const streakW = 6 + Math.floor(rand() * 14);
              const streakX = rand() > 0.5 ? x - streakW + 2 : x + CELL - 1;
              ctx.fillRect(streakX, y + Math.floor(rand() * 4), streakW, 2);
            }
          }
        }
      }

      // Micro-étincelle multicolore juste au scellement final en mode sortie
      if (mode === "out" && rawT >= 0.89 && rawT < 0.99) {
        const sparkRand = mulberry32(555 + Math.floor(elapsed / 30));
        const cx = W * 0.5;
        const cy = H * 0.5;
        for (let k = 0; k < 5; k++) {
          ctx.fillStyle = GLITCH_PALETTE[Math.floor(sparkRand() * (GLITCH_PALETTE.length - 1))];
          ctx.fillRect(
            cx + (sparkRand() - 0.5) * 18,
            cy + (sparkRand() - 0.5) * 10,
            3 + sparkRand() * 6,
            2,
          );
        }
      }

      if (rawT < 1) {
        raf = requestAnimationFrame(render);
      } else if (mode === "out") {
        ctx.clearRect(0, 0, W, H);
      }
    };

    raf = requestAnimationFrame(render);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [mode]);

  return (
    <canvas
      ref={canvasRef}
      width={W}
      height={H}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 h-full w-full"
    />
  );
}
