"use client";

import { useEffect, useRef, useState } from "react";
import { DEFAULT_CROP, MAX_ZOOM, PHOTO_RATIO, drawCrop, drawnOffset, drawnSize, type Crop } from "@/lib/cropImage";

type Props = {
  /** URL (signée ou blob:) de l'image à recadrer. */
  src: string;
  crop: Crop;
  onCrop: (c: Crop) => void;
  /** Image chargée (même origine via blob:, donc exportable en canvas). */
  onReady: (img: HTMLImageElement | null) => void;
  /** Aperçu (data URL) du résultat, pour l'afficher dans la vraie carte. */
  onPreview: (url: string) => void;
};

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Cadre au ratio de la fenêtre photo : glisser pour déplacer, molette / curseur pour zoomer et dézoomer. */
export default function CropEditor({ src, crop, onCrop, onReady, onPreview }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; crop: Crop } | null>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [width, setWidth] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const height = width / PHOTO_RATIO;

  // Charge l'image en blob: pour pouvoir l'exporter sans « canvas tainted ».
  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    (async () => {
      try {
        const blob = await (await fetch(src)).blob();
        objectUrl = URL.createObjectURL(blob);
        const el = new Image();
        el.src = objectUrl;
        await el.decode();
        if (cancelled) return;
        setImg(el);
        onReady(el);
      } catch {
        if (!cancelled) setError("Impossible de charger cette image.");
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onReady est stable côté parent (setState)
  }, [src]);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // Zoom mini : l'image entière tient dans le cadre (dézoom).
  const minZoom = img ? Math.min(img.width / PHOTO_RATIO / img.height, PHOTO_RATIO * img.height / img.width, 1) : 0.5;
  const zoom = clamp(crop.zoom, minZoom, MAX_ZOOM);

  // Aperçu dans la vraie carte, légèrement différé pendant les gestes.
  useEffect(() => {
    if (!img) return;
    const t = setTimeout(() => {
      onPreview(drawCrop(img, { ...crop, zoom }, 300, Math.round(300 / PHOTO_RATIO)).toDataURL("image/webp", 0.7));
    }, 80);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [img, crop.zoom, crop.x, crop.y]);

  const d = img && width ? drawnSize(img.width, img.height, width, height, zoom) : null;
  const o = d ? drawnOffset(d, width, height, { ...crop, zoom }) : null;

  function setZoom(z: number) {
    onCrop({ ...crop, zoom: clamp(z, minZoom, MAX_ZOOM) });
  }

  return (
    <div className="space-y-2">
      <div
        ref={frame}
        className="relative w-full max-w-sm cursor-grab touch-none select-none overflow-hidden active:cursor-grabbing rounded-lg border border-zinc-700 bg-zinc-900"
        style={{ aspectRatio: PHOTO_RATIO }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, crop: { ...crop, zoom } };
        }}
        onPointerMove={(e) => {
          if (!drag.current || !d) return;
          const s = drag.current;
          onCrop({
            zoom: s.crop.zoom,
            x: clamp(s.crop.x - (e.clientX - s.x) / d.w, 0, 1),
            y: clamp(s.crop.y - (e.clientY - s.y) / d.h, 0, 1),
          });
        }}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
        onWheel={(e) => setZoom(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))}
      >
        {d && o && img && (
          // eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob:)
          <img src={img.src} alt="" draggable={false} className="pointer-events-none absolute max-w-none"
            style={{ left: o.left, top: o.top, width: d.w, height: d.h }} />
        )}
        {!img && <div className="grid h-full w-full place-items-center text-xs text-zinc-500">{error ?? "Chargement…"}</div>}
      </div>

      <div className="flex max-w-sm items-center gap-2 text-sm">
        <button type="button" onClick={() => setZoom(zoom / 1.2)} className="rounded-md bg-zinc-800 px-2.5 py-1" aria-label="Dézoomer">−</button>
        <input type="range" min={minZoom} max={MAX_ZOOM} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))}
          className="flex-1 accent-amber-400" aria-label="Zoom" />
        <button type="button" onClick={() => setZoom(zoom * 1.2)} className="rounded-md bg-zinc-800 px-2.5 py-1" aria-label="Zoomer">+</button>
        <button type="button" onClick={() => onCrop(DEFAULT_CROP)} className="rounded-md bg-zinc-800 px-2.5 py-1 text-xs text-zinc-300">Réinitialiser</button>
      </div>
      <p className="text-xs text-zinc-500">Glisse pour déplacer, molette ou curseur pour zoomer / dézoomer.</p>
    </div>
  );
}
