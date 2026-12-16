import type { ReactNode } from "react";
import type { Rarity } from "@/lib/types";
import HoloReliefPhoto from "./card/HoloReliefPhoto";
import DomedOrnamentCanvas from "./card/DomedOrnamentCanvas";
import { CardVfxBack, CardVfxFront } from "./card/CardVfx";
import SecretGlitchSync, { SecretTitleBackdrop } from "./card/SecretGlitchSync";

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
  /** Affiche l'indice discret « CLIQUER POUR ENTRER » sur la photo (carte Secrète avec vidéo). */
  portalCue?: boolean;
  /** Affiche les VFX statiques (sans animation) en mode grille, ex. flux de plasma Prismatique. */
  staticVfx?: boolean;
  className?: string;
};

// Géométrie mesurée sur les PNG de Matis (1752×2336, ratio 3:4), en % de la carte.
// Fenêtre photo : x 12.3→87.7, y 20.1→88.4 ; bandeau de titre : y ≈ 8→19.
// La photo déborde de ~0.4 % sous le cadre pour qu'aucun trou ne soit visible.
const PHOTO = { left: 11.9, top: 19.7, width: 76.2, height: 69.1 };
const TITLE = { left: 12, top: 8.6, width: 76, height: 9.6 };
const UNIQUE_PHOTO = { left: 19.0, top: 22.8, width: 62.0, height: 64.7 };
const UNIQUE_TITLE = { left: 16.0, top: 11.9, width: 66.6, height: 6.4 };
const UNIQUE_FRAME_STYLE = { left: "-7%", top: "-7%", width: "114%", height: "114%" };

const HAS_ORNAMENTS: Record<Rarity, boolean> = {
  commun: false,
  rare: false,
  epique: true,
  legendaire: true,
  prismatique: true,
  unique: false,
};

const INTERACTIVE_BASE_FRAME: Partial<Record<Rarity, string>> = {
  epique: "/frames/epique-base.webp",
  legendaire: "/frames/legendaire-base.webp",
  prismatique: "/frames/prismatique-base.webp",
  unique: "/frames/unique-base.webp",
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
export default function Card({ title, imageUrl, photoSlot, rarity, isHolo = false, interactive = false, portalCue = false, staticVfx = false, className = "" }: Props) {
  const isSecret = rarity === "unique";
  const effectiveHolo = isHolo || isSecret;
  const frameSrc =
    rarity === "prismatique" && effectiveHolo
      ? interactive
        ? "/frames/prismatique-holo-base.webp"
        : "/frames/prismatique-holo.webp"
      : interactive && INTERACTIVE_BASE_FRAME[rarity]
        ? INTERACTIVE_BASE_FRAME[rarity]!
        : `/frames/${rarity}.webp`;
  const ornamentSrc = `/frames/${rarity}-ornaments.webp`;
  const photoRect = isSecret ? UNIQUE_PHOTO : PHOTO;
  const titleRect = isSecret ? UNIQUE_TITLE : TITLE;

  const cardFace = (
    <>
      <div
        className="card-photo-layer absolute overflow-hidden bg-zinc-900"
        style={{ left: `${photoRect.left}%`, top: `${photoRect.top}%`, width: `${photoRect.width}%`, height: `${photoRect.height}%` }}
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
        <div className="card-photo-shadow pointer-events-none absolute inset-0" aria-hidden="true" />
        {isSecret && interactive && portalCue && (
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center bg-gradient-to-t from-black/75 via-black/30 to-transparent pb-[5%] pt-[18%]"
            aria-hidden="true"
          >
            <div className="secret-enter-pill inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-mono text-[clamp(0.45rem,2.6cqw,0.68rem)] font-semibold tracking-[0.16em] text-slate-100">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_#22d3ee]" />
              <span>CLIQUER POUR ENTRER</span>
            </div>
          </div>
        )}
      </div>

      {isSecret && interactive && (
        /* eslint-disable-next-line @next/next/no-img-element -- paroi d'épaisseur 3D extrudée derrière le châssis */
        <img
          src={frameSrc}
          alt=""
          style={UNIQUE_FRAME_STYLE}
          className="card-secret-frame-depth pointer-events-none absolute max-w-none select-none"
          draggable={false}
          aria-hidden="true"
        />
      )}

      {/* eslint-disable-next-line @next/next/no-img-element -- PNG/WebP transparent plein cadre */}
      <img
        src={frameSrc}
        alt=""
        style={isSecret ? UNIQUE_FRAME_STYLE : undefined}
        className={`card-frame-layer pointer-events-none absolute select-none ${isSecret ? "max-w-none" : "inset-0 h-full w-full"}`}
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
            className={`card-frame-sheen pointer-events-none absolute ${isSecret ? "" : "inset-0"}`}
            style={{
              ...(isSecret ? UNIQUE_FRAME_STYLE : {}),
              maskImage: `url(${frameSrc})`,
              WebkitMaskImage: `url(${frameSrc})`,
            }}
            aria-hidden="true"
          />
          {isSecret && (
            <DomedOrnamentCanvas
              src="/frames/unique-frame-bezel.webp"
              rarity={rarity}
              style={UNIQUE_FRAME_STYLE}
              className="card-secret-frame-bezel pointer-events-none absolute select-none"
            />
          )}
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
        style={{ left: `${titleRect.left}%`, top: `${titleRect.top}%`, width: `${titleRect.width}%`, height: `${titleRect.height}%` }}
      >
        {isSecret && <SecretTitleBackdrop animated={interactive} />}
        <span
          className={
            isSecret
              ? "card-secret-title-text relative z-10 line-clamp-2 px-[3%] font-mono text-[clamp(0.45rem,4.0cqw,1.0rem)] font-bold uppercase leading-[1.08] tracking-[0.06em] text-cyan-200 [text-wrap:balance]"
              : "line-clamp-2 text-[clamp(0.55rem,5.2cqw,1.3rem)] font-bold leading-tight text-zinc-900 [text-wrap:balance]"
          }
        >
          {title}
        </span>
      </div>

      {isSecret && interactive && (
        <>
          <div className="card-secret-glitch-mid-wrap pointer-events-none absolute inset-0" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element -- blocs de glitch 3D plan intermédiaire */}
            <img
              src="/frames/unique-glitches-mid.webp"
              alt=""
              style={UNIQUE_FRAME_STYLE}
              className="card-secret-glitch-mid pointer-events-none absolute max-w-none select-none"
              draggable={false}
            />
          </div>
          <div className="card-secret-glitch-high-wrap pointer-events-none absolute inset-0" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element -- blocs de glitch 3D premier plan */}
            <img
              src="/frames/unique-glitches-high.webp"
              alt=""
              style={UNIQUE_FRAME_STYLE}
              className="card-secret-glitch-high pointer-events-none absolute max-w-none select-none"
              draggable={false}
            />
          </div>
        </>
      )}

      <div className="card-holo-overlay pointer-events-none absolute" aria-hidden="true" />
      <div className="card-vfx-front pointer-events-none absolute inset-0" aria-hidden="true">
        {interactive ? <CardVfxFront rarity={rarity} /> : staticVfx && <CardVfxFront rarity={rarity} staticOnly />}
      </div>
    </>
  );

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
        {isSecret && interactive ? <SecretGlitchSync>{cardFace}</SecretGlitchSync> : cardFace}
      </div>
    </div>
  );
}
