const normalize = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const CARD_VIDEOS: Record<string, string> = {
  "mael tel avive": "/videos/mael-tel-avive.mp4",
  "mael tel aviv": "/videos/mael-tel-avive.mp4",
};

/** Retourne l'URL de la vidéo immersive associée à une carte (null si aucune). */
export function getCardVideo(name: string): string | null {
  return CARD_VIDEOS[normalize(name)] ?? null;
}
