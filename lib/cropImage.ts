/** Ratio largeur/hauteur de la fenêtre photo du cadre (76.2 % × 69.1 % d'une carte 3:4, voir Card.tsx). */
export const PHOTO_RATIO = (0.762 * 3) / (0.691 * 4);
export const CROP_W = 600;
export const CROP_H = Math.round(CROP_W / PHOTO_RATIO);

/** zoom 1 = image entière visible (« contain ») ; x/y = point de l'image (0..1) placé au centre du cadre. */
export type Crop = { zoom: number; x: number; y: number };
export const DEFAULT_CROP: Crop = { zoom: 1, x: 0.5, y: 0.5 };
export const MAX_ZOOM = 4;

/** Taille (px) de l'image affichée dans un cadre w×h pour un zoom donné. Zoom 1 = l'image remplit le cadre (cover). */
export function drawnSize(natW: number, natH: number, w: number, h: number, zoom: number) {
  const s = Math.max(w / natW, h / natH) * zoom;
  return { w: natW * s, h: natH * s };
}

/** Position haut-gauche de l'image dans le cadre. */
export function drawnOffset(d: { w: number; h: number }, w: number, h: number, c: Crop) {
  return { left: w / 2 - c.x * d.w, top: h / 2 - c.y * d.h };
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
  const o = drawnOffset(d, w, h, crop);
  ctx.drawImage(img, o.left, o.top, d.w, d.h);
  return canvas;
}

export async function renderCrop(img: HTMLImageElement, crop: Crop, w = CROP_W, h = CROP_H): Promise<Blob> {
  const canvas = drawCrop(img, crop, w, h);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
  if (!blob || blob.type !== "image/webp") throw new Error("Conversion WebP impossible sur ce navigateur.");
  return blob;
}
