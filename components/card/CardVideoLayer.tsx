"use client";

import { useEffect, useRef } from "react";

/**
 * Calque vidéo superposé à la photo d'une carte interactive :
 * monté uniquement pendant l'appui maintenu pour éviter tout blocage tactile
 * de la couche vidéo WebKit/Android, puis lecture muette en boucle.
 */
export default function CardVideoLayer({ src, playing }: { src: string; playing: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!playing) return;
    ref.current?.play().catch(() => {});
  }, [playing]);

  if (!playing) return null;

  return (
    <video
      ref={ref}
      src={src}
      autoPlay
      muted
      playsInline
      loop
      controls={false}
      disablePictureInPicture
      disableRemotePlayback
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 h-full w-full select-none bg-black object-contain"
    />
  );
}
