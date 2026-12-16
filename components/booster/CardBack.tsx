/** Dos de carte (même format 3:4 et même gabarit visible que les cadres PNG de components/Card.tsx). */
export default function CardBack() {
  return (
    <div className="relative aspect-[3/4] w-full select-none [container-type:inline-size]">
      <div className="absolute left-[5%] top-[3.8%] h-[92.4%] w-[90%] overflow-hidden rounded-[4.5%/3.4%] border-[2.5px] border-amber-400/70 bg-[#0b0b0b] shadow-2xl">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(245,196,81,0.14),transparent_68%)]" />
        <div className="pointer-events-none absolute inset-[4.5%] rounded-[3.2%/2.4%] border border-amber-400/30" />
        <div className="absolute inset-0 flex items-center justify-center pb-[6%]">
          {/* eslint-disable-next-line @next/next/no-img-element -- logo local déjà en cache navigateur */}
          <img
            src="/logo.webp"
            alt=""
            loading="eager"
            decoding="sync"
            draggable={false}
            className="aspect-square w-[80%] select-none object-contain"
          />
        </div>
        <span className="pointer-events-none absolute inset-x-0 bottom-[8.5%] text-center font-serif text-[5.5cqw] font-black tracking-[0.26em] text-amber-300/90">
          CODE OMERTA
        </span>
      </div>
    </div>
  );
}
