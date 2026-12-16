const normalize = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Associe le nom normalisé d'une carte Secrète à sa vidéo locale (dossier public/videos/).
const CARD_VIDEOS: Record<string, string> = {
  "mael tel avive": "/videos/mael-tel-avive.mp4",
  "mael tel aviv": "/videos/mael-tel-avive.mp4",
  "mael telavive": "/videos/mael-tel-avive.mp4",
  "mael telaviv": "/videos/mael-tel-avive.mp4",
  "louis": "/videos/Lu%C3%ACs.mp4",
  "luis": "/videos/Lu%C3%ACs.mp4",
  "secret louis": "/videos/Lu%C3%ACs.mp4",
  "secrete louis": "/videos/Lu%C3%ACs.mp4",
  "secret luis": "/videos/Lu%C3%ACs.mp4",
  "secrete luis": "/videos/Lu%C3%ACs.mp4",
  "voldemort": "/videos/Voldemor.mp4",
  "voldemor": "/videos/Voldemor.mp4",
  "secret voldemort": "/videos/Voldemor.mp4",
  "secrete voldemort": "/videos/Voldemor.mp4",
  "secret voldemor": "/videos/Voldemor.mp4",
  "secrete voldemor": "/videos/Voldemor.mp4",
};

/** Retourne l'URL de la vidéo immersive associée à une carte (null si aucune). */
export function getCardVideo(name: string): string | null {
  return CARD_VIDEOS[normalize(name)] ?? null;
}
