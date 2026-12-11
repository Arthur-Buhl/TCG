export type Card = {
  id: string;
  card_number: number;
  name: string;
  flavor_text: string;
  rarity: "legendary";
  frame_style: string;
  image_url: string | null;
  first_discovered_by: string | null;
};

export type Slot = { legendary: false } | { legendary: true; card: Card };

export type PackResult = { slots: Slot[]; next_at: string };

export const COOLDOWN_MS = 90 * 60 * 1000;

export const cardNo = (n: number) => `#${String(n).padStart(3, "0")}`;
