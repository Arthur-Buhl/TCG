import { RARITY_RANK, type Card } from "./types";

/** Tri commun à toutes les grilles de cartes (collection, échanges, admin). */
export const SORT_KEYS = ["number", "rarity", "dupes"] as const;
export type SortKey = (typeof SORT_KEYS)[number];

/** Trie sans modifier le tableau. `dupes` = nombre de doublons (exemplaires en plus) de l'élément. */
export function sortCards<T>(
  items: T[],
  key: SortKey,
  card: (x: T) => Card,
  dupes: (x: T) => number = () => 0,
  reversed = false,
): T[] {
  const dir = reversed ? -1 : 1;
  const byNumber = (a: T, b: T) => card(a).card_number - card(b).card_number;
  return [...items].sort((a, b) =>
    key === "rarity"
      ? dir * (RARITY_RANK[card(b).rarity] - RARITY_RANK[card(a).rarity]) || byNumber(a, b)
      : key === "dupes"
        ? dir * (dupes(b) - dupes(a)) || byNumber(a, b)
        : dir * byNumber(a, b),
  );
}
