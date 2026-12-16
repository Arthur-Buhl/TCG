"use client";

import { useEffect, useRef, useState } from "react";
import { getCachedObjectUrl } from "@/lib/imageCache";

/** <img> d'une image de la bibliothèque admin : chargée à l'approche de l'écran puis servie depuis le cache local. */
export default function CachedImage({ path, url, className }: { path: string; url?: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      getCachedObjectUrl(path, url)
        .then((u) => { if (!cancelled) setSrc(u); })
        .catch(() => { if (!cancelled && url) setSrc(url); });
    }, { rootMargin: "300px" });
    io.observe(el);
    return () => { cancelled = true; io.disconnect(); };
  }, [path, url]);

  return (
    <div ref={ref} className="h-full w-full">
      {/* eslint-disable-next-line @next/next/no-img-element -- blob: local */}
      {src && <img src={src} alt="" className={className} />}
    </div>
  );
}
