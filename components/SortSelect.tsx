"use client";

import { SORT_KEYS, type SortKey } from "@/lib/sortCards";
import { RARITIES, type Rarity } from "@/lib/types";
import { useT } from "./I18nProvider";

const selectCls = "h-8 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 text-sm text-zinc-200 outline-none focus:border-amber-400";

/**
 * Menus « Trier par » (numéro, rareté, doublons) avec flèche d'inversion et, si `onRarity` est donné,
 * « Afficher » (toutes ou une rareté) avec le nombre de cartes affichées.
 */
export default function SortSelect({
  value,
  onChange,
  reversed = false,
  onToggleDir,
  rarity = "",
  onRarity,
  rarities = RARITIES,
  count,
  className = "",
}: {
  value: SortKey;
  onChange: (k: SortKey) => void;
  reversed?: boolean;
  onToggleDir?: () => void;
  rarity?: Rarity | "";
  onRarity?: (r: Rarity | "") => void;
  rarities?: readonly Rarity[];
  count?: number;
  className?: string;
}) {
  const t = useT();
  const c = t.collection;
  const labels: Record<SortKey, string> = { number: c.sortNumber, rarity: c.sortRarity, dupes: c.sortDupes };
  const dirLabel =
    value === "rarity"
      ? reversed ? c.sortCommonFirst : c.sortRareFirst
      : value === "dupes"
        ? reversed ? c.sortAsc : c.sortDesc
        : reversed ? c.sortDesc : c.sortAsc;

  return (
    <div className={`flex flex-wrap items-center gap-3 text-sm text-zinc-400 ${className}`}>
      <div className="flex items-center gap-1.5">
        <select aria-label={c.sortBy} value={value} onChange={(e) => onChange(e.target.value as SortKey)} className={selectCls}>
          {SORT_KEYS.map((k) => <option key={k} value={k}>{labels[k]}</option>)}
        </select>
        {onToggleDir && (
          <button
            type="button"
            onClick={onToggleDir}
            aria-label={dirLabel}
            title={dirLabel}
            aria-pressed={reversed}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-200 transition-colors hover:border-amber-400/60 hover:text-amber-300"
          >
            <svg
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
              className={`h-4 w-4 transition-transform duration-200 ${
                (value === "number" ? !reversed : reversed) ? "rotate-180" : ""
              }`}
            >
              <path d="M10 4v12" />
              <path d="m5.5 11.5 4.5 4.5 4.5-4.5" />
            </svg>
          </button>
        )}
      </div>
      {onRarity && (
        <select aria-label={c.show} value={rarity} onChange={(e) => onRarity(e.target.value as Rarity | "")} className={selectCls}>
          <option value="">{c.showAll}</option>
          {rarities.map((r) => <option key={r} value={r}>{t.rarity[r]}</option>)}
        </select>
      )}
      {count !== undefined && <span className="text-zinc-500">{c.shown(count)}</span>}
    </div>
  );
}
