"use client";

import { useState } from "react";
import { cardNo, type AdminImage, type Card as CardT, type Rarity, type SecretMode } from "@/lib/types";
import { sortCards, type SortKey } from "@/lib/sortCards";
import SortSelect from "./SortSelect";
import AdminCardForm from "./AdminCardForm";
import Card from "./Card";
import CollectionGrid from "./CollectionGrid";
import DropRates from "./DropRates";
import ImageLibrary from "./ImageLibrary";
import { useT } from "./I18nProvider";

export default function AdminCards({ cards, nextNumber, images, owned = {}, weights = null, secretMode = null }: {
  cards: CardT[]; nextNumber: number; images: AdminImage[];
  /** Exemplaires possédés par l'admin, par id de carte. */
  owned?: Record<string, number>;
  /** Poids de drop en ‰ (null = drop_rates.sql pas exécuté). */
  weights?: Record<Rarity, number> | null;
  /** Règle de tirage des cartes Secrètes (null = secret_mode.sql pas exécuté). */
  secretMode?: SecretMode | null;
}) {
  const t = useT();
  const a = t.admin;
  const [tab, setTab] = useState<"create" | "edit" | "collection" | "images" | "drop">("create");
  const [selectedId, setSelectedId] = useState("");
  const selected = cards.find((c) => c.id === selectedId);
  const [sort, setSort] = useState<SortKey>("number");
  const [reversed, setReversed] = useState(false);
  const [rarity, setRarity] = useState<Rarity | "">("");
  const shown = sortCards(cards.filter((c) => !rarity || c.rarity === rarity), sort, (c) => c, (c) => Math.max(0, (owned[c.id] ?? 0) - 1), reversed);
  const dupes = (c: CardT) => Math.max(0, (owned[c.id] ?? 0) - 1);

  return (
    <section>
      <div className="mb-4 grid max-w-2xl grid-cols-3 gap-1 rounded-lg bg-zinc-900 p-1 text-sm sm:grid-cols-5">
        {([["create", a.tabCreate], ["edit", a.tabEdit(cards.length)], ["collection", a.tabCollection(cards.length)], ["images", a.tabImages(images.length)], ["drop", a.tabDrop]] as const).map(([k, label]) => (
          <button key={k} type="button" onClick={() => { setTab(k); setSelectedId(""); }}
            className={`rounded-md py-2 ${tab === k ? "bg-zinc-700 text-white" : "text-zinc-400"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "drop" ? (
        <DropRates weights={weights} secretMode={secretMode} />
      ) : tab === "images" ? (
        <ImageLibrary images={images} />
      ) : tab === "collection" ? (
        // Toutes les cartes sont visibles (même non possédées) ; la quantité réelle sert au tri par doublons
        <CollectionGrid entries={cards.map((card) => ({ card, discoverer: null, quantity: Math.max(1, owned[card.id] ?? 0), holoQuantity: 1 }))} />
      ) : tab === "create" ? (
        <AdminCardForm key={`new-${nextNumber}`} cardNumber={nextNumber} images={images} />
      ) : !selected ? (
        !cards.length ? (
          <p className="text-sm text-zinc-400">{a.noCards}</p>
        ) : (
          <>
          <SortSelect
            value={sort}
            onChange={(k) => { setSort(k); setReversed(false); }}
            reversed={reversed}
            onToggleDir={() => setReversed((r) => !r)}
            rarity={rarity}
            onRarity={setRarity}
            count={shown.length}
            className="mb-4"
          />
          <div className="grid grid-cols-2 items-start gap-6 sm:grid-cols-3 lg:grid-cols-4">
            {shown.map((c) => (
              <button key={c.id} type="button" onClick={() => setSelectedId(c.id)} aria-label={a.edit(c.name)}
                className="group flex w-full flex-col text-left">
                <div className="w-full transition-transform group-hover:-translate-y-1">
                  <Card title={c.name} imageUrl={c.image_url} rarity={c.rarity} />
                </div>
                <div className="mt-2 flex h-5 w-full items-center justify-between gap-1.5 text-xs text-zinc-400 sm:text-[13px]">
                  <span className="min-w-0 truncate font-mono">{cardNo(c.card_number)} · {t.rarity[c.rarity]}</span>
                  {dupes(c) > 0 && <span className="shrink-0 font-bold tabular-nums text-amber-400">+{dupes(c)}</span>}
                </div>
              </button>
            ))}
          </div>
          </>
        )
      ) : (
        <div className="space-y-4">
          <button type="button" onClick={() => setSelectedId("")} className="rounded-lg bg-zinc-800 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-700">
            {a.backToCards}
          </button>
          <AdminCardForm key={`${selected.id}-${selected.image_url}`} cardNumber={selected.card_number} card={selected} images={images}
            onDeleted={() => setSelectedId("")} />
        </div>
      )}
    </section>
  );
}
