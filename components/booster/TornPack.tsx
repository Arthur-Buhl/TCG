/** Bord déchiré : le haut (13 %) est dentelé. */
const JAGGED = "polygon(0 12%, 6% 15%, 12% 11%, 19% 16%, 26% 12%, 33% 16%, 41% 11%, 48% 15%, 56% 12%, 63% 16%, 71% 11%, 79% 15%, 86% 12%, 93% 16%, 100% 12%, 100% 100%, 0 100%)";

/** Le paquet ouvert, laissé de côté dans le récapitulatif. */
export default function TornPack() {
  return (
    <div aria-hidden className="relative mx-auto h-28 w-20 shrink-0">
      <div className="absolute inset-0 border border-amber-400/40 bg-gradient-to-br from-zinc-800 via-zinc-950 to-black" style={{ clipPath: JAGGED }}>
        <div className="flex h-full flex-col items-center justify-center pt-1 pb-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- logo statique WebP local */}
          <img src="/logo.webp" alt="" draggable={false} className="h-11 w-11 select-none object-contain" />
        </div>
        <span className="absolute inset-x-0 bottom-3 text-center font-serif text-[0.5rem] font-black tracking-[0.2em] text-amber-300/80">CODE OMERTA</span>
      </div>
      <div className="absolute -right-6 top-2 h-3.5 w-14 rotate-[24deg] bg-gradient-to-b from-amber-100 to-amber-400" />
    </div>
  );
}
