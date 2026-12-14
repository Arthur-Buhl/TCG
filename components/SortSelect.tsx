"use client";

import { SORT_KEYS, type SortKey } from "@/lib/sortCards";
import { RARITIES, type Rarity } from "@/lib/types";
import { useT } from "./I18nProvider";

const selectCls = "rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-200";

/**
 * Menus « Trier par » (numéro, rareté, doublons) et, si `onRarity` est donné, « Afficher » (toutes ou une rareté)
 * avec le nombre de cartes affichées.
 */
export default function SortSelect({ value, onChange, rarity = "", onRarity, count, className = "" }: {
  value: SortKey; onChange: (k: SortKey) => void;
  rarity?: Rarity | ""; onRarity?: (r: Rarity | "") => void; count?: number;
  className?: string;
}) {
  const t = useT();
  const c = t.collection;
  const labels: Record<SortKey, string> = { number: c.sortNumber, rarity: c.sortRarity, dupes: c.sortDupes };
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-zinc-400 ${className}`}>
      <label className="flex items-center gap-2">
        {c.sortBy}
        <select value={value} onChange={(e) => onChange(e.target.value as SortKey)} className={selectCls}>
          {SORT_KEYS.map((k) => <option key={k} value={k}>{labels[k]}</option>)}
        </select>
      </label>
      {onRarity && (
        <label className="flex items-center gap-2">
          {c.show}
          <select value={rarity} onChange={(e) => onRarity(e.target.value as Rarity | "")} className={selectCls}>
            <option value="">{c.showAll}</option>
            {RARITIES.map((r) => <option key={r} value={r}>{c.showOnly(t.rarity[r])}</option>)}
          </select>
        </label>
      )}
      {count !== undefined && <span className="text-zinc-500">{c.shown(count)}</span>}
    </div>
  );
}
