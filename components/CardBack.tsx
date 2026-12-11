export default function CardBack({ glow = false }: { glow?: boolean }) {
  return (
    <div
      className={`flex aspect-[2.5/3.5] w-full items-center justify-center rounded-xl border bg-[repeating-linear-gradient(45deg,#18181b_0_8px,#27272a_8px_16px)] ${
        glow ? "animate-pulse border-amber-400 shadow-[0_0_30px_8px_rgba(251,191,36,0.6)]" : "border-zinc-700"
      }`}
    >
      <span className="rounded-full border border-zinc-600 bg-zinc-950 px-3 py-1 font-mono text-xs text-zinc-400">TCG</span>
    </div>
  );
}
