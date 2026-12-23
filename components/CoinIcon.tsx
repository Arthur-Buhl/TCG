/** Pièce des coins (décorative : le montant est toujours écrit à côté). */
export default function CoinIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-[1.1em] w-[1.1em] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden>
      <circle cx="10" cy="10" r="8" fill="currentColor" fillOpacity={0.18} />
      <circle cx="10" cy="10" r="5.25" strokeWidth={1} strokeOpacity={0.6} />
      <path d="m10 7.4 2.6 2.6-2.6 2.6L7.4 10Z" fill="currentColor" stroke="none" />
    </svg>
  );
}
