/** Skeletons pure CSS (sans texte) reproduisant la géométrie exacte de chaque route pour éviter tout saut visuel. */

export function OpenSkeleton() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <div className="booster-top flex w-full flex-col items-center gap-4 sm:gap-6">
        <p aria-hidden className="h-5" />
        <div className="relative aspect-[3/4] booster-w">
          <div aria-hidden className="pointer-events-none absolute inset-0 rounded-full bg-amber-400/15 blur-3xl" />
          <div className="h-full w-full animate-pulse overflow-hidden rounded-xl border border-amber-400/20 bg-gradient-to-b from-amber-500/15 via-zinc-900/90 to-amber-500/15">
            <div className="h-[9.5%] border-b border-amber-300/15 bg-amber-400/10" />
            <div className="flex h-[82%] items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element -- logo statique WebP local */}
              <img src="/logo.webp" alt="" draggable={false} className="h-20 w-20 select-none object-contain opacity-85" />
            </div>
            <div className="h-[8.5%] border-t border-amber-300/15 bg-amber-400/10" />
          </div>
        </div>
        <div className="pack-below flex min-h-[3.25rem] flex-col items-center justify-start gap-2">
          <div className="h-5 w-44 animate-pulse rounded bg-zinc-800/70" />
          <div className="h-3 w-28 animate-pulse rounded bg-zinc-800/50" />
        </div>
      </div>
    </main>
  );
}

export function CollectionSkeleton() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <div className="mb-8 animate-pulse">
        <div className="mb-1.5 flex items-center justify-between">
          <div className="h-4 w-16 rounded bg-zinc-800/70" />
          <div className="h-4 w-10 rounded bg-zinc-800/70" />
        </div>
        <div className="h-2 rounded-full bg-zinc-800" />
      </div>
      <div className="mb-4 flex flex-wrap gap-2 animate-pulse">
        <div className="h-9 w-36 rounded-lg bg-zinc-900" />
        <div className="h-9 w-32 rounded-lg bg-zinc-900" />
      </div>
      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="space-y-2 animate-pulse">
            <div className="aspect-[3/4] w-full rounded-xl border border-zinc-800/80 bg-zinc-900/60" />
            <div className="h-4 w-24 rounded bg-zinc-900" />
          </div>
        ))}
      </div>
    </main>
  );
}

export function TradesSkeleton() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <div className="space-y-8 animate-pulse">
        <div className="h-11 rounded-xl border border-zinc-800 bg-zinc-900/60" />
        <div className="space-y-3">
          <div className="h-6 w-40 rounded bg-zinc-900" />
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-6">
            {Array.from({ length: 12 }, (_, i) => (
              <div key={i} className="aspect-[3/4] rounded-xl border border-zinc-800/80 bg-zinc-900/60" />
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}

export function LeaderboardSkeleton() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <div className="space-y-3 animate-pulse">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="h-20 rounded-xl border border-zinc-800 bg-zinc-900/50" />
        ))}
      </div>
    </main>
  );
}

export function AdminSkeleton() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 animate-pulse">
      <div className="mb-6 h-8 w-24 rounded bg-zinc-900" />
      <div className="mb-10 h-28 rounded-xl border border-zinc-800 bg-zinc-900/40" />
      <div className="mb-4 h-10 max-w-2xl rounded-lg bg-zinc-900" />
      <div className="h-72 rounded-xl border border-zinc-800 bg-zinc-900/40" />
    </main>
  );
}

export function SettingsSkeleton() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <div className="mx-auto w-full max-w-2xl space-y-6 animate-pulse">
        <div className="h-20 border-b border-zinc-800/80 pb-5">
          <div className="h-4 w-32 rounded bg-zinc-900" />
          <div className="mt-2 h-7 w-56 rounded bg-zinc-900" />
        </div>
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-40 rounded-2xl border border-zinc-800 bg-zinc-900/40" />
        ))}
      </div>
    </main>
  );
}

export function ProposalsSkeleton() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <div className="space-y-8 animate-pulse">
        <div className="space-y-2">
          <div className="h-7 w-48 rounded bg-zinc-900" />
          <div className="h-4 w-80 max-w-full rounded bg-zinc-900/70" />
        </div>
        <div className="grid gap-6 rounded-xl border border-zinc-800 p-4 md:grid-cols-[1fr_340px]">
          <div className="space-y-4">
            <div className="h-10 rounded-lg bg-zinc-900" />
            <div className="h-10 rounded-lg bg-zinc-900" />
            <div className="h-24 rounded-lg bg-zinc-900" />
            <div className="h-10 w-44 rounded-lg bg-zinc-900" />
          </div>
          <div className="mx-auto aspect-[3/4] w-full max-w-[340px] rounded-xl border border-zinc-800 bg-zinc-900/60" />
        </div>
        <div className="space-y-3">
          <div className="h-6 w-40 rounded bg-zinc-900" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="h-72 rounded-2xl border border-zinc-800 bg-zinc-900/50" />
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
