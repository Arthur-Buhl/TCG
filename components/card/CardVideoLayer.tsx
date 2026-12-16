"use client";

import { useEffect, useRef } from "react";

/**
 * Calque vidéo superposé à la photo d'une carte interactive :
 * préchargement désactivé (`preload="none"`) tant que l'utilisateur ne maintient pas l'appui,
 * puis lecture muette en boucle dans la fenêtre photo derrière le cadre.
 */
export default function CardVideoLayer({ src, playing }: { src: string; playing: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (playing) {
      v.play().catch(() => {});
      return;
    }
    v.pause();
    if (v.currentTime > 0) v.currentTime = 0;
  }, [playing]);

  return (
    <video
      ref={ref}
      src={src}
      muted
      playsInline
      loop
      controls={false}
      disablePictureInPicture
      disableRemotePlayback
      preload="none"
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-10 h-full w-full select-none bg-black object-contain transition-opacity duration-200 ${
        playing ? "opacity-100" : "opacity-0"
      }`}
    />
  );
}
