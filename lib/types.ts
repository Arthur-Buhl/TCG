export const RARITIES = ["commun", "rare", "epique", "legendaire", "prismatique", "unique"] as const;
export const PUBLIC_RARITIES = ["commun", "rare", "epique", "legendaire", "prismatique"] as const;
export type Rarity = (typeof RARITIES)[number];
export type SellableRarity = (typeof PUBLIC_RARITIES)[number];

export const DUPLICATE_SELL_PRICE: Record<SellableRarity, number> = {
  commun: 1,
  rare: 2,
  epique: 4,
  legendaire: 6,
  prismatique: 10,
};

export const BOOSTER_COIN_PRICE = 100;

/** Issues de la roulette, dans l'ordre des poids renvoyés par roulette_info() (total 10000). */
export const ROULETTE_OUTCOMES = ["perdu", ...RARITIES] as const;
export type RouletteOutcome = (typeof ROULETTE_OUTCOMES)[number];
export type RouletteTier = { bet: number; weights: number[] };

/** Nombre de doublons vendables : copies normales uniquement, minimum 1 exemplaire conservé, Secrètes exclues. */
export function sellableDuplicates(quantity: number, holoQuantity: number, rarity: Rarity): number {
  if (rarity === "unique") return 0;
  return Math.max(0, Math.min(quantity - 1, quantity - holoQuantity));
}

export const SECRET_MODES = ["global_unique", "one_per_player", "unlimited"] as const;
export type SecretMode = (typeof SECRET_MODES)[number];

export const RARITY_LABEL: Record<Rarity, string> = {
  commun: "Commun",
  rare: "Rare",
  epique: "Épique",
  legendaire: "Légendaire",
  prismatique: "Prismatique",
  unique: "Secrète",
};

export type Card = {
  id: string;
  card_number: number;
  name: string;
  flavor_text?: string;
  rarity: Rarity;
  is_holo?: boolean;
  frame_style?: string;
  image_url: string | null;
  source_image_id?: string | null;
  first_discovered_by?: string | null;
};

/** Image de la bibliothèque admin (bucket privé) ; `url` est résolu à la demande côté client si absent. */
export type AdminImage = { id: string; path: string; url?: string; done: boolean };

/** Une carte tirée dans un booster. `is_holo` = version holo débloquée par ce tirage (≠ `card.is_holo`, champ historique inutilisé). */
export type Slot = { card: Card; is_new: boolean; is_holo: boolean };

export type PackResult = { slots: Slot[]; next_at: string | null; packs?: number; last_at?: string | null; bonus_packs?: number };

export type AdminPlayer = { id: string; username: string; bonus_packs: number };

export type BoosterGrant = {
  id: string;
  to_username: string;
  granted_by_username: string;
  amount: number;
  created_at: string;
};

export type AdminMessage = {
  id: string;
  sender_id: string | null;
  sender_username: string;
  content: string;
  is_read: boolean;
  created_at: string;
};

export type CardProposalStatus = "pending" | "approved" | "rejected";

export type CardProposal = {
  id: string;
  user_id: string | null;
  proposer_username: string;
  name: string;
  rarity: Rarity;
  note: string;
  image_path: string | null;
  /** URL signée (si pending) ou URL publique de la carte créée (si approved). */
  image_url: string | null;
  status: CardProposalStatus;
  review_note: string;
  reviewed_by_username: string | null;
  reviewed_at: string | null;
  created_card_id: string | null;
  created_card_number: number | null;
  created_card_image_url: string | null;
  created_at: string;
};

/** Rang 0 (commun) → 5 (unique). */
export const rarityRank = (r: Rarity) => RARITIES.indexOf(r);
export const RARITY_RANK: Record<Rarity, number> = { commun: 0, rare: 1, epique: 2, legendaire: 3, prismatique: 4, unique: 5 };

export const COOLDOWN_MS = 30 * 60 * 1000;
export const MAX_PACK_STACK = 10;
export const STARTER_PACKS = 5;

export const cardNo = (n: number) => `#${String(n).padStart(3, "0")}`;
