/** Exporte en WebP, ou en JPEG si le navigateur ne sait pas écrire de WebP (Safari). */
export async function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  const webp = await encode("image/webp");
  if (webp?.type === "image/webp") return webp;
  const jpeg = await encode("image/jpeg");
  if (!jpeg) throw new Error("Image export failed");
  return jpeg;
}

export const imageExt = (blob: Blob) => (blob.type === "image/jpeg" ? "jpg" : blob.type === "image/png" ? "png" : "webp");

/** Redimensionne (largeur max 600px par défaut, ratio conservé) et convertit en WebP (ou JPEG) qualité 0.8 dans le navigateur. */
export async function compressImage(file: File, maxWidth = 600, quality = 0.8): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  return canvasToBlob(canvas, quality);
}

/** Version « bibliothèque » : 1200px max en WebP 0.78, suffisant pour le recadrage 600×725 tout en économisant le Storage. */
export const compressForLibrary = (file: File) => compressImage(file, 1200, 0.78);
