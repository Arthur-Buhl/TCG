/** Ratio largeur/hauteur de la fenêtre photo du cadre (76.2 % × 69.1 % d'une carte 3:4, voir Card.tsx). */
export const PHOTO_RATIO = (0.762 * 3) / (0.691 * 4);
export const CROP_W = 600;
export const CROP_H = Math.round(CROP_W / PHOTO_RATIO);

/** zoom 1 = cover ; x/y = point de l'image (0..1) placé au centre du cadre ; rotation en degrés. */
export type Crop = { zoom: number; x: number; y: number; rotation: number };
export const DEFAULT_CROP: Crop = { zoom: 1, x: 0.5, y: 0.5, rotation: 0 };
export const MAX_ZOOM = 4;

/** Taille (px) de l'image affichée dans un cadre w×h pour un zoom donné. Zoom 1 = l'image remplit le cadre (cover). */
export function drawnSize(natW: number, natH: number, w: number, h: number, zoom: number) {
  const s = Math.max(w / natW, h / natH) * zoom;
  return { w: natW * s, h: natH * s };
}

/** Zoom minimum pour que la boîte englobante de l'image pivotée tienne entière dans le cadre. */
export function minZoomForRotation(natW: number, natH: number, rotation: number): number {
  const rad = (rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const s1 = Math.max(PHOTO_RATIO / natW, 1 / natH);
  const w1 = natW * s1;
  const h1 = natH * s1;
  return Math.min(PHOTO_RATIO / (w1 * cos + h1 * sin), 1 / (w1 * sin + h1 * cos), 1);
}

/** Dessine la zone visible dans un canvas au ratio de la photo ; fond sombre si l'image ne couvre pas tout. */
export function drawCrop(img: CanvasImageSource & { width: number; height: number }, crop: Crop, w = CROP_W, h = CROP_H) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#18181b";
  ctx.fillRect(0, 0, w, h);
  const d = drawnSize(img.width, img.height, w, h, crop.zoom);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate((crop.rotation * Math.PI) / 180);
  ctx.drawImage(img, -crop.x * d.w, -crop.y * d.h, d.w, d.h);
  ctx.restore();
  return canvas;
}

export async function renderCrop(img: HTMLImageElement, crop: Crop, w = CROP_W, h = CROP_H): Promise<Blob> {
  const canvas = drawCrop(img, crop, w, h);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
  if (!blob || blob.type !== "image/webp") throw new Error("Conversion WebP impossible sur ce navigateur.");
  return blob;
}
