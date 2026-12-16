"use client";

import { useEffect, useRef } from "react";

const BOOT_DURATION_MS = 1850;

const CHAOS_COLORS = [
  "#ff00d4",
  "#39ff14",
  "#ffe600",
  "#00f0ff",
  "#ff2a4b",
  "#9b5de5",
  "#ff6d00",
  "#ffffff",
  "#00ffa6",
  "#4d79ff",
  "#07090d",
];

const ERROR_LINES = [
  "ERR_0x4F // SIGNAL CORROMPU",
  "MEM_FAULT 0x7FA2_009C",
  "ARCHIVE_LOCKED :: OVERRIDE",
  "BYPASS_SEC_LAYER [FAILED]",
  "STREAM_UNSTABLE :: RETRY",
  "0xDEADBEEF >> CORRUPTION",
  "FATAL: KERNEL_PANIC_09",
  "DECRYPT_BUFFER_OVERFLOW",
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
 * Écran d'erreur système procédural plein écran (~1,85 s) juste après la plongée
 * dans la faille d'une carte Secrète : amas de corruption VRAM, déchirures d'écran,
 * dumps d'erreurs clignotants, puis coupure nette vers le noir total.
 */
export function SecretBootCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;

    const isPortrait = window.innerHeight > window.innerWidth;
    const w = isPortrait ? 360 : 640;
    const h = isPortrait ? 640 : 360;
    canvas.width = w;
    canvas.height = h;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let cancelled = false;
    const start = performance.now();

    const render = (now: number) => {
      if (cancelled) return;
      const elapsed = now - start;
      const t = Math.min(1, Math.max(0, elapsed / BOOT_DURATION_MS));

      ctx.fillStyle = "#040508";
      ctx.fillRect(0, 0, w, h);

      // Coupure blackout progressive entre 86% et 100% pour préparer l'émergence de la vidéo
      if (t >= 0.96) return;
      const blackout = t > 0.86 ? 1 - (t - 0.86) / 0.1 : 1;

      const tick = Math.floor(elapsed / 48);
      const rand = mulberry32(8191 + tick * 173);

      // 1. Bruit statique & scanlines de fond
      ctx.globalAlpha = 0.22 * blackout;
      for (let y = 0; y < h; y += 3) {
        if (rand() < 0.35) {
          ctx.fillStyle = rand() > 0.5 ? "rgba(0, 240, 255, 0.14)" : "rgba(255, 42, 75, 0.14)";
          ctx.fillRect(0, y, w, 1);
        }
      }

      // 2. Bandes de déchirure pleine largeur
      ctx.globalAlpha = 0.85 * blackout;
      const bandCount = 5 + Math.floor(rand() * 7);
      for (let i = 0; i < bandCount; i++) {
        const by = Math.floor(rand() * h);
        const bh = 2 + Math.floor(rand() * 14);
        const bx = Math.floor((rand() - 0.5) * 40);
        const col = CHAOS_COLORS[Math.floor(rand() * CHAOS_COLORS.length)];
        ctx.fillStyle = col;
        ctx.fillRect(bx, by, w, bh);
        if (rand() < 0.6) {
          ctx.fillStyle = "#040508";
          ctx.fillRect(bx + 12, by + 1, w - 24, Math.max(1, bh - 2));
        }
      }

      // 3. Amas denses de corruption VRAM multicolore
      const clusterCount = 4 + Math.floor(rand() * 5);
      for (let c = 0; c < clusterCount; c++) {
        const cx = rand() * w;
        const cy = rand() * h;
        const cw = 36 + rand() * 110;
        const ch = 20 + rand() * 75;
        const pxCount = 14 + Math.floor(rand() * 22);
        for (let p = 0; p < pxCount; p++) {
          ctx.fillStyle = CHAOS_COLORS[Math.floor(rand() * CHAOS_COLORS.length)];
          const px = Math.floor(cx + (rand() - 0.5) * cw);
          const py = Math.floor(cy + (rand() - 0.5) * ch);
          const pw = 3 + Math.floor(rand() * 18);
          const ph = 2 + Math.floor(rand() * 7);
          ctx.fillRect(px, py, pw, ph);
        }
      }

      // 4. Dumps d'erreurs système dispersés à l'écran
      ctx.font = `bold ${isPortrait ? 11 : 10}px ui-monospace, monospace`;
      const dumpCount = 4 + Math.floor(rand() * 4);
      for (let d = 0; d < dumpCount; d++) {
        const msg = ERROR_LINES[Math.floor(rand() * ERROR_LINES.length)];
        const tx = Math.floor(14 + rand() * (w - 190));
        const ty = Math.floor(28 + rand() * (h - 56));
        ctx.fillStyle = "rgba(4, 5, 8, 0.85)";
        ctx.fillRect(tx - 4, ty - 11, msg.length * 6.5 + 8, 15);
        ctx.fillStyle = "rgba(255, 42, 75, 0.85)";
        ctx.fillText(msg, tx - 1.5, ty);
        ctx.fillStyle = "rgba(0, 240, 255, 0.85)";
        ctx.fillText(msg, tx + 1.5, ty);
        ctx.fillStyle = rand() < 0.7 ? "#eef2ff" : "#39ff14";
        ctx.fillText(msg, tx, ty);
      }

      // 5. Bandeau central de violation / déchiffrement
      const boxW = Math.min(w - 32, 270);
      const boxH = 58;
      const boxX = Math.floor((w - boxW) * 0.5 + (rand() < 0.25 ? (rand() - 0.5) * 14 : 0));
      const boxY = Math.floor((h - boxH) * 0.5 + (rand() < 0.2 ? (rand() - 0.5) * 8 : 0));

      ctx.fillStyle = "rgba(4, 5, 8, 0.92)";
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.strokeStyle = rand() < 0.5 ? "#ff2a4b" : "#00f0ff";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(boxX, boxY, boxW, boxH);

      const mainMsg = t < 0.55 ? "ERR_0x4F // SIGNAL CORROMPU" : "DÉCHIFFREMENT DE L'ARCHIVE...";
      ctx.font = "bold 11px ui-monospace, monospace";
      ctx.fillStyle = "#ff2a4b";
      ctx.fillText(mainMsg, boxX + 12 - 1, boxY + 23);
      ctx.fillStyle = "#00f0ff";
      ctx.fillText(mainMsg, boxX + 12 + 1, boxY + 23);
      ctx.fillStyle = "#f8fafc";
      ctx.fillText(mainMsg, boxX + 12, boxY + 23);

      // Barre de progression erratique
      const barX = boxX + 12;
      const barY = boxY + 36;
      const barW = boxW - 24;
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(barX, barY, barW, 7);
      const pct = Math.min(1, t / 0.86 + (rand() - 0.5) * 0.08);
      ctx.fillStyle = t < 0.55 ? "#ff2a4b" : "#00f0ff";
      ctx.fillRect(barX, barY, Math.max(4, Math.floor(barW * pct)), 7);

      ctx.globalAlpha = 1;
      if (t < 0.96) {
        raf = requestAnimationFrame(render);
      }
    };

    raf = requestAnimationFrame(render);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[85] h-full w-full"
    />
  );
}
