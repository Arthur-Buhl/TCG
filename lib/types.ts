export const RARITIES = ["commun", "rare", "epique", "legendaire", "prismatique", "unique"] as const;
export type Rarity = (typeof RARITIES)[number];

export const RARITY_LABEL: Record<Rarity, string> = {
  commun: "Commun",
  rare: "Rare",
  epique: "Épique",
  legendaire: "Légendaire",
  prismatique: "Prismatique",
  unique: "Unique 1/1",
};

export type Card = {
  id: string;
  card_number: number;
  name: string;
  flavor_text: string;
  rarity: Rarity;
  is_holo: boolean;
  frame_style: string;
  image_url: string | null;
  first_discovered_by: string | null;
};

export type Slot = { legendary: false } | { legendary: true; card: Card };

export type PackResult = { slots: Slot[]; next_at: string };

export const COOLDOWN_MS = 90 * 60 * 1000;

export const cardNo = (n: number) => `#${String(n).padStart(3, "0")}`;
