import type { Rarity } from "@/lib/types";

type Props = {
  title: string;
  imageUrl?: string | null;
  photoSlot?: React.ReactNode;
  rarity: Rarity;
  /** Prévu pour la Phase 2 (version shiny) : aucun effet codé pour l'instant. */
  isHolo?: boolean;
  /** Prévu pour la Phase 2 (tilt 3D) : distinguera une carte manipulable d'une carte de grille. */
  interactive?: boolean;
  className?: string;
};

// Géométrie mesurée sur les PNG de Matis (1752×2336, ratio 3:4), en % de la carte.
// Fenêtre photo : x 12.3→87.7, y 20.1→88.4 ; bandeau de titre : y ≈ 8→19.
// La photo déborde de ~0.4 % sous le cadre pour qu'aucun trou ne soit visible.
const PHOTO = { left: 11.9, top: 19.7, width: 76.2, height: 69.1 };
const TITLE = { left: 12, top: 8.6, width: 76, height: 9.6 };

/**
 * Carte unique réutilisée partout (booster, collection, admin) — voir CARDS_SPECS.md.
 * Pas de overflow:hidden sur le wrapper (les halos de la Phase 2 doivent déborder) :
 * seul le calque photo est rogné.
 */
export default function Card({ title, imageUrl, photoSlot, rarity, isHolo = false, interactive = false, className = "" }: Props) {
  return (
    <div
      className={`card-wrapper relative aspect-[3/4] w-full [container-type:inline-size] ${className}`}
      data-rarity={rarity}
      data-holo={isHolo}
      data-interactive={interactive}
    >
      <div className="card-vfx-back pointer-events-none absolute inset-0" aria-hidden="true" />

      <div className="card-3d-body absolute inset-0">
        <div
          className="card-photo-layer absolute overflow-hidden bg-zinc-900"
          style={{ left: `${PHOTO.left}%`, top: `${PHOTO.top}%`, width: `${PHOTO.width}%`, height: `${PHOTO.height}%` }}
        >
          {photoSlot ?? (imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- images déjà compressées en WebP côté admin
            <img src={imageUrl} alt={title} className="h-full w-full object-cover" />
          ) : (
            <div className="grid h-full w-full place-items-center font-mono text-[3cqw] text-zinc-600">[ PHOTO ]</div>
          ))}
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element -- PNG/WebP transparent plein cadre */}
        <img src={`/frames/${rarity}.webp`} alt="" className="card-frame-layer pointer-events-none absolute inset-0 h-full w-full select-none" draggable={false} />

        <div
          className="card-title-layer pointer-events-none absolute flex items-center justify-center text-center"
          style={{ left: `${TITLE.left}%`, top: `${TITLE.top}%`, width: `${TITLE.width}%`, height: `${TITLE.height}%` }}
        >
          <span className="line-clamp-2 text-[clamp(0.55rem,5.2cqw,1.3rem)] font-bold leading-tight text-zinc-900 [text-wrap:balance]">
            {title}
          </span>
        </div>

        <div className="card-holo-overlay pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="card-vfx-front pointer-events-none absolute inset-0" aria-hidden="true" />
      </div>
    </div>
  );
}
