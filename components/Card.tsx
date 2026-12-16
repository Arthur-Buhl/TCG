import type { ReactNode } from "react";
import type { Rarity } from "@/lib/types";
import HoloReliefPhoto from "./card/HoloReliefPhoto";
import DomedOrnamentCanvas from "./card/DomedOrnamentCanvas";
import { CardVfxBack, CardVfxFront } from "./card/CardVfx";
import CardVideoLayer from "./card/CardVideoLayer";

type Props = {
  title: string;
  imageUrl?: string | null;
  /** Contenu personnalisé dans la fenêtre photo (ex. éditeur de recadrage interactif). */
  photoSlot?: ReactNode;
  rarity: Rarity;
  /** Variante shiny : foil micro-facettes + étincelles + micro-relief Displate en mode interactif (activée par défaut sur Secret). */
  isHolo?: boolean;
  /** Mode interactif (inspection / booster) : tilt 3D, faux relief, particules et shader WebGL. */
  interactive?: boolean;
  /** Vidéo jouée dans la fenêtre photo lors d'un appui maintenu. */
  videoUrl?: string | null;
  playingVideo?: boolean;
  /** Affiche les VFX statiques (sans animation) en mode grille, ex. flux de plasma Prismatique. */
  staticVfx?: boolean;
  className?: string;
};

// Géométrie mesurée sur les PNG de Matis (1752×2336, ratio 3:4), en % de la carte.
// Fenêtre photo : x 12.3→87.7, y 20.1→88.4 ; bandeau de titre : y ≈ 8→19.
// La photo déborde de ~0.4 % sous le cadre pour qu'aucun trou ne soit visible.
const PHOTO = { left: 11.9, top: 19.7, width: 76.2, height: 69.1 };
const TITLE = { left: 12, top: 8.6, width: 76, height: 9.6 };

const HAS_ORNAMENTS: Record<Rarity, boolean> = {
  commun: false,
  rare: false,
  epique: true,
  legendaire: true,
  prismatique: true,
  unique: true,
};

const INTERACTIVE_BASE_FRAME: Partial<Record<Rarity, string>> = {
  epique: "/frames/epique-base.webp",
  legendaire: "/frames/legendaire-base.webp",
  prismatique: "/frames/prismatique-base.webp",
};

const HAS_DOMED_ORNAMENTS: Partial<Record<Rarity, boolean>> = {
  epique: true,
  legendaire: true,
  prismatique: true,
};

/**
 * Carte unique réutilisée partout (booster, collection, admin) — voir CARDS_SPECS.md.
 * Pas de overflow:hidden sur le wrapper (les halos de la Phase 2 doivent déborder) :
 * seul le calque photo est rogné.
 */
export default function Card({ title, imageUrl, photoSlot, rarity, isHolo = false, interactive = false, videoUrl = null, playingVideo = false, staticVfx = false, className = "" }: Props) {
  const effectiveHolo = isHolo || rarity === "unique";
  const frameSrc =
    rarity === "prismatique" && effectiveHolo
      ? interactive
        ? "/frames/prismatique-holo-base.webp"
        : "/frames/prismatique-holo.webp"
      : interactive && INTERACTIVE_BASE_FRAME[rarity]
        ? INTERACTIVE_BASE_FRAME[rarity]!
        : `/frames/${rarity}.webp`;
  const ornamentSrc = `/frames/${rarity}-ornaments.webp`;

  return (
    <div
      className={`card-wrapper relative aspect-[3/4] w-full [container-type:inline-size] ${className}`}
      data-rarity={rarity}
      data-holo={effectiveHolo}
      data-interactive={interactive}
    >
      <div className="card-3d-body absolute inset-0">
        <div className="card-vfx-back pointer-events-none absolute inset-0" aria-hidden="true">
          {interactive ? <CardVfxBack rarity={rarity} /> : staticVfx && <CardVfxBack rarity={rarity} staticOnly />}
        </div>
        {interactive && <div className="card-thickness-layer pointer-events-none absolute" aria-hidden="true" />}

        <div
          className="card-photo-layer absolute overflow-hidden bg-zinc-900"
          style={{ left: `${PHOTO.left}%`, top: `${PHOTO.top}%`, width: `${PHOTO.width}%`, height: `${PHOTO.height}%` }}
        >
          {photoSlot ??
            (imageUrl ? (
              interactive && effectiveHolo ? (
                <HoloReliefPhoto src={imageUrl} alt={title} rarity={rarity} />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- images déjà compressées en WebP côté admin
                <img
                  src={imageUrl}
                  alt={title}
                  loading={interactive ? "eager" : "lazy"}
                  decoding="async"
                  crossOrigin="anonymous"
                  className="h-full w-full select-none object-cover"
                  draggable={false}
                />
              )
            ) : (
              <div className="grid h-full w-full place-items-center font-mono text-[3cqw] text-zinc-600">[ PHOTO ]</div>
            ))}
          {interactive && videoUrl && <CardVideoLayer src={videoUrl} playing={playingVideo} />}
          <div className="card-photo-shadow pointer-events-none absolute inset-0" aria-hidden="true" />
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element -- PNG/WebP transparent plein cadre */}
        <img
          src={frameSrc}
          alt=""
          className="card-frame-layer pointer-events-none absolute inset-0 h-full w-full select-none"
          draggable={false}
        />
        {!interactive && effectiveHolo && (rarity === "epique" || rarity === "legendaire") && (
          <div
            className="card-holo-ornaments pointer-events-none absolute inset-0"
            style={{
              maskImage: `url(${ornamentSrc})`,
              WebkitMaskImage: `url(${ornamentSrc})`,
            }}
            aria-hidden="true"
          />
        )}
        {interactive && (
          <>
            <div
              className="card-frame-sheen pointer-events-none absolute inset-0"
              style={{ maskImage: `url(${frameSrc})`, WebkitMaskImage: `url(${frameSrc})` }}
              aria-hidden="true"
            />
            {HAS_ORNAMENTS[rarity] &&
              (HAS_DOMED_ORNAMENTS[rarity] ? (
                <>
                  <DomedOrnamentCanvas
                    src={ornamentSrc}
                    rarity={rarity}
                    colorOverride={
                      effectiveHolo
                        ? rarity === "epique"
                          ? "gold"
                          : rarity === "prismatique"
                            ? "prism-gold"
                            : rarity === "legendaire"
                              ? "diamond"
                              : undefined
                        : undefined
                    }
                    className="card-ornaments-layer pointer-events-none absolute inset-0 h-full w-full select-none"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element -- crête bombée centrée sur les motifs */}
                  <img
                    src={`/frames/${rarity}-ornaments-crest.webp`}
                    alt=""
                    className="card-ornaments-crest pointer-events-none absolute inset-0 h-full w-full select-none"
                    draggable={false}
                    aria-hidden="true"
                  />
                </>
              ) : (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element -- motifs 3D extraits du cadre */}
                  <img
                    src={ornamentSrc}
                    alt=""
                    className="card-ornaments-layer pointer-events-none absolute inset-0 h-full w-full select-none"
                    draggable={false}
                  />
                  <div
                    className="card-ornaments-sheen pointer-events-none absolute inset-0"
                    style={{
                      maskImage: `url(${ornamentSrc})`,
                      WebkitMaskImage: `url(${ornamentSrc})`,
                    }}
                    aria-hidden="true"
                  />
                </>
              ))}
          </>
        )}

        <div
          className="card-title-layer absolute flex items-center justify-center text-center"
          style={{ left: `${TITLE.left}%`, top: `${TITLE.top}%`, width: `${TITLE.width}%`, height: `${TITLE.height}%` }}
        >
          <span
            className={`line-clamp-2 text-[clamp(0.55rem,5.2cqw,1.3rem)] font-bold leading-tight [text-wrap:balance] ${
              rarity === "unique" ? "font-serif tracking-wide text-amber-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]" : "text-zinc-900"
            }`}
          >
            {title}
          </span>
        </div>

        <div className="card-holo-overlay pointer-events-none absolute" aria-hidden="true" />
        <div className="card-vfx-front pointer-events-none absolute inset-0" aria-hidden="true">
          {interactive ? <CardVfxFront rarity={rarity} /> : staticVfx && <CardVfxFront rarity={rarity} staticOnly />}
        </div>
      </div>
    </div>
  );
}
