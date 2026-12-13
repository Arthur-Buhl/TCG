"use client";

import { useRef } from "react";
import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import type { Card as CardT } from "@/lib/types";
import Card from "./Card";

type Props = {
  card: Pick<CardT, "name" | "image_url" | "rarity">;
  /** Affiche l'effet holographique (reflet arc-en-ciel + halo qui suivent le curseur). */
  holo: boolean;
  /** Inclinaison 3D au survol de la souris. */
  tilt?: boolean;
  className?: string;
};

/** Carte avec inclinaison 3D et effet holo. Utilisée dans la pile du booster, le récap et l'inspection de la collection. */
export default function InteractiveCard({ card, holo, tilt = true, className = "" }: Props) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const active = tilt && !reduce;

  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const sx = useSpring(mx, { stiffness: 220, damping: 20 });
  const sy = useSpring(my, { stiffness: 220, damping: 20 });
  const rotateY = useTransform(sx, [0, 1], [-18, 18]);
  const rotateX = useTransform(sy, [0, 1], [18, -18]);
  const px = useTransform(sx, [0, 1], [0, 100]);
  const py = useTransform(sy, [0, 1], [0, 100]);
  const spot = useMotionTemplate`radial-gradient(circle at ${px}% ${py}%, rgba(255,255,255,0.95), transparent 42%)`;
  const rainbowPos = useMotionTemplate`${px}% ${py}%`;

  function onMove(e: React.PointerEvent) {
    if (!active) return;
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    mx.set((e.clientX - r.left) / r.width);
    my.set((e.clientY - r.top) / r.height);
  }
  function onLeave() {
    mx.set(0.5);
    my.set(0.5);
  }

  return (
    <div style={{ perspective: 900 }} className={className}>
      <motion.div
        ref={ref}
        onPointerMove={onMove}
        onPointerLeave={onLeave}
        style={{ rotateX: active ? rotateX : 0, rotateY: active ? rotateY : 0, transformStyle: "preserve-3d" }}
        className={`relative ${holo ? "drop-shadow-[0_0_24px_rgba(125,211,252,0.65)]" : ""}`}
      >
        <Card title={card.name} imageUrl={card.image_url} rarity={card.rarity} isHolo={holo} interactive={tilt} />

        {holo && (
          <>
            <motion.div aria-hidden="true"
              className="pointer-events-none absolute inset-[2%] rounded-[6%] opacity-55 mix-blend-overlay"
              style={{
                backgroundImage: "linear-gradient(115deg,#ff0080,#ffcc00,#00ff88,#00ccff,#8844ff,#ff0080)",
                backgroundSize: "300% 300%",
                backgroundPosition: rainbowPos,
              }} />
            <motion.div aria-hidden="true"
              className="pointer-events-none absolute inset-[2%] rounded-[6%] opacity-40 mix-blend-overlay"
              style={{ backgroundImage: spot }} />
          </>
        )}
      </motion.div>
    </div>
  );
}
