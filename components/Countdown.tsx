"use client";

import { useEffect, useState } from "react";

const fmt = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
};

export default function Countdown({ target, onDone }: { target: number; onDone: () => void }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (now >= target) onDone();
  }, [now, target, onDone]);

  return <span className="font-mono text-4xl tabular-nums">{fmt(target - now)}</span>;
}
