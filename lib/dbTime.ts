/** Heure renvoyée en texte par la base (« 2026-12-23 10:00:00.123456+00 ») → ms. Safari refuse ce format brut. */
export function dbTime(s: string): number {
  return Date.parse(s.replace(" ", "T").replace(/(\.\d{3})\d+/, "$1").replace(/(T.*[+-]\d\d)$/, "$1:00"));
}
