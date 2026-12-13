/** Redimensionne (largeur max 600px par défaut, ratio conservé) et convertit en WebP qualité 0.8 dans le navigateur. */
export async function compressImage(file: File, maxWidth = 600, quality = 0.8): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
  if (!blob || blob.type !== "image/webp") throw new Error("Conversion WebP impossible sur ce navigateur.");
  return blob;
}

/** Version « bibliothèque » : plus grande (1600px) pour garder de la définition au recadrage. */
export const compressForLibrary = (file: File) => compressImage(file, 1600, 0.85);
