"use client";

import { useState } from "react";
import { cardNo, type AdminImage, type Card as CardT } from "@/lib/types";
import AdminCardForm from "./AdminCardForm";
import Card from "./Card";
import CollectionGrid from "./CollectionGrid";
import ImageLibrary from "./ImageLibrary";
import { useT } from "./I18nProvider";

export default function AdminCards({ cards, nextNumber, images }: { cards: CardT[]; nextNumber: number; images: AdminImage[] }) {
  const t = useT();
  const a = t.admin;
  const [tab, setTab] = useState<"create" | "edit" | "collection" | "images">("create");
  const [selectedId, setSelectedId] = useState("");
  const selected = cards.find((c) => c.id === selectedId);

  return (
    <section>
      <div className="mb-4 grid max-w-2xl grid-cols-2 gap-1 rounded-lg bg-zinc-900 p-1 text-sm sm:grid-cols-4">
        {([["create", a.tabCreate], ["edit", a.tabEdit(cards.length)], ["collection", a.tabCollection(cards.length)], ["images", a.tabImages(images.length)]] as const).map(([k, label]) => (
          <button key={k} type="button" onClick={() => { setTab(k); setSelectedId(""); }}
            className={`rounded-md py-2 ${tab === k ? "bg-zinc-700 text-white" : "text-zinc-400"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "images" ? (
        <ImageLibrary images={images} />
      ) : tab === "collection" ? (
        <CollectionGrid entries={cards.map((card) => ({ card, discoverer: null, quantity: 1, holoQuantity: 1 }))} />
      ) : tab === "create" ? (
        <AdminCardForm key={`new-${nextNumber}`} cardNumber={nextNumber} images={images} />
      ) : !selected ? (
        !cards.length ? (
          <p className="text-sm text-zinc-400">{a.noCards}</p>
        ) : (
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
            {cards.map((c) => (
              <button key={c.id} type="button" onClick={() => setSelectedId(c.id)} aria-label={a.edit(c.name)}
                className="group text-left">
                <div className="transition-transform group-hover:-translate-y-1">
                  <Card title={c.name} imageUrl={c.image_url} rarity={c.rarity} />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 text-sm text-zinc-400">
                  <span className="font-mono">{cardNo(c.card_number)} · {t.rarity[c.rarity]}</span>
                </div>
              </button>
            ))}
          </div>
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
