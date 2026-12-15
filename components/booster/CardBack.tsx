/** Dos de carte (même format 3:4 et même gabarit visible que les cadres PNG de components/Card.tsx). */
export default function CardBack() {
  return (
    <div className="relative aspect-[3/4] w-full [container-type:inline-size]">
      <div className="absolute left-[5%] top-[3.8%] h-[92.4%] w-[90%] overflow-hidden rounded-[4.5%/3.4%] border-[3px] border-amber-400/70 bg-gradient-to-br from-zinc-800 via-zinc-950 to-black shadow-2xl">
        <div className="absolute inset-0 bg-[repeating-linear-gradient(135deg,rgba(184,153,90,0.08)_0_6px,transparent_6px_14px)]" />
        <div className="absolute inset-[5%] rounded-[3%] border border-amber-400/40" />
        <div className="absolute inset-0 grid place-items-center">
          <div className="grid aspect-square w-[46%] place-items-center rounded-full border-[3px] border-amber-300/80 bg-gradient-to-br from-zinc-800 to-zinc-950 shadow-[0_0_30px_rgba(245,196,81,0.25)]">
            <span className="text-[14cqw] leading-none text-amber-300">✦</span>
          </div>
        </div>
        <span className="absolute inset-x-0 bottom-[11%] text-center font-serif text-[6.5cqw] font-black tracking-[0.25em] text-amber-300">CODE OMERTA</span>
      </div>
    </div>
  );
}
