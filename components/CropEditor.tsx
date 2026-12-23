"use client";

import { useEffect, useRef, useState } from "react";
import { DEFAULT_CROP, MAX_ZOOM, drawnSize, minZoomForRotation, type Crop } from "@/lib/cropImage";
import type { Rarity } from "@/lib/types";
import Card from "./Card";
import { getCachedBlob } from "@/lib/imageCache";
import { useT } from "./I18nProvider";

type Props = {
  /** URL (signée ou blob:) de l'image à recadrer. */
  src: string;
  /** Chemin de l'image dans la bibliothèque : active le cache local. */
  cacheKey?: string;
  crop: Crop;
  onCrop: (c: Crop) => void;
  /** Image chargée (même origine via blob:, donc exportable en canvas). */
  onReady: (img: HTMLImageElement | null) => void;
  title: string;
  rarity: Rarity;
};

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function normalizeAngle(deg: number): number {
  const a = ((deg + 180) % 360 + 360) % 360 - 180;
  return a === -180 ? 180 : a;
}

/** Éditeur direct sur la carte : glisser pour déplacer, molette / curseur pour zoomer, rotation libre ou par ±90°. */
export default function CropEditor({ src, cacheKey, crop, onCrop, onReady, title, rarity }: Props) {
  const t = useT();
  const a = t.admin;
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; crop: Crop } | null>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [error, setError] = useState<string | null>(null);

  // Charge l'image en blob: pour pouvoir l'exporter sans « canvas tainted ».
  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    (async () => {
      try {
        const blob = cacheKey
          ? await getCachedBlob(cacheKey, src.startsWith("admin-img:") ? undefined : src)
          : await (await fetch(src)).blob();
        objectUrl = URL.createObjectURL(blob);
        const el = new Image();
        el.src = objectUrl;
        await el.decode();
        if (cancelled) return;
        setImg(el);
        onReady(el);
      } catch {
        if (!cancelled) setError(a.loadError);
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
    const update = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    update();
    return () => ro.disconnect();
  }, []);

  const minZoom = img ? minZoomForRotation(img.width, img.height, crop.rotation) : 0.5;
  const zoom = clamp(crop.zoom, minZoom, MAX_ZOOM);

  const latestRef = useRef({ crop, zoom, minZoom, onCrop });
  latestRef.current = { crop, zoom, minZoom, onCrop };

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { crop: c, zoom: z, minZoom: mz, onCrop: cb } = latestRef.current;
      cb({ ...c, zoom: clamp(z * (e.deltaY < 0 ? 1.08 : 1 / 1.08), mz, MAX_ZOOM) });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const d = img && size.w && size.h ? drawnSize(img.width, img.height, size.w, size.h, zoom) : null;

  function setZoom(z: number) {
    onCrop({ ...crop, zoom: clamp(z, minZoom, MAX_ZOOM) });
  }

  function setRotation(deg: number) {
    const rotation = clamp(deg, -180, 180);
    const nextMin = img ? minZoomForRotation(img.width, img.height, rotation) : minZoom;
    onCrop({ ...crop, rotation, zoom: clamp(crop.zoom, nextMin, MAX_ZOOM) });
  }

  const photoSlot = (
    <div
      ref={frame}
      className="relative h-full w-full cursor-grab touch-none select-none overflow-hidden active:cursor-grabbing"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, crop: { ...crop, zoom } };
      }}
      onPointerMove={(e) => {
        if (!drag.current || !d) return;
        const s = drag.current;
        const dx = e.clientX - s.x;
        const dy = e.clientY - s.y;
        const rad = (s.crop.rotation * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const dxLocal = dx * cos + dy * sin;
        const dyLocal = -dx * sin + dy * cos;
        onCrop({
          ...s.crop,
          x: clamp(s.crop.x - dxLocal / d.w, 0, 1),
          y: clamp(s.crop.y - dyLocal / d.h, 0, 1),
        });
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
    >
      {d && img && (
        // eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob:)
        <img
          src={img.src}
          alt=""
          draggable={false}
          className="pointer-events-none absolute left-0 top-0 max-w-none origin-top-left"
          style={{
            width: d.w,
            height: d.h,
            transform: `translate(${size.w / 2}px, ${size.h / 2}px) rotate(${crop.rotation}deg) translate(${-crop.x * d.w}px, ${-crop.y * d.h}px)`,
          }}
        />
      )}
      {!img && <div className="grid h-full w-full place-items-center text-xs text-zinc-500">{error ?? t.loading}</div>}
    </div>
  );

  return (
    <div className="space-y-2.5">
      <Card title={title} rarity={rarity} photoSlot={photoSlot} />

      <div className="flex items-center gap-2 text-sm">
        <button type="button" onClick={() => setZoom(zoom / 1.2)} className="rounded-md bg-zinc-800 px-2.5 py-1" aria-label={a.zoomOut}>−</button>
        <input type="range" min={minZoom} max={MAX_ZOOM} step="any" value={zoom} onChange={(e) => setZoom(Number(e.target.value))}
          className="flex-1 accent-amber-400" aria-label={a.zoom} />
        <button type="button" onClick={() => setZoom(zoom * 1.2)} className="rounded-md bg-zinc-800 px-2.5 py-1" aria-label={a.zoomIn}>+</button>
      </div>

      <div className="flex items-center gap-2 text-sm">
        <button type="button" onClick={() => setRotation(normalizeAngle(crop.rotation - 90))} className="rounded-md bg-zinc-800 px-2 py-1 text-xs" aria-label={a.rotateLeft}>−90°</button>
        <input type="range" min={-180} max={180} step={1} value={crop.rotation} onChange={(e) => setRotation(Number(e.target.value))}
          className="flex-1 accent-amber-400" aria-label={a.rotation} />
        <button type="button" onClick={() => setRotation(normalizeAngle(crop.rotation + 90))} className="rounded-md bg-zinc-800 px-2 py-1 text-xs" aria-label={a.rotateRight}>+90°</button>
        <span className="w-10 text-right font-mono text-xs text-zinc-400">{Math.round(crop.rotation)}°</span>
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-zinc-500">{a.cropHint}</p>
        <button type="button" onClick={() => onCrop(DEFAULT_CROP)} className="shrink-0 rounded-md bg-zinc-800 px-2.5 py-1 text-xs text-zinc-300">{a.reset}</button>
      </div>
    </div>
  );
}
