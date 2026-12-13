"use client";

import { useState } from "react";
import { cardNo, RARITY_LABEL, type Card } from "@/lib/types";
import AdminCardForm from "./AdminCardForm";

const input = "w-full rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2 text-sm outline-none focus:border-amber-400";

export default function AdminCards({ cards, nextNumber }: { cards: Card[]; nextNumber: number }) {
  const [tab, setTab] = useState<"create" | "edit">("create");
  const [selectedId, setSelectedId] = useState("");
  const selected = cards.find((c) => c.id === selectedId);

  return (
    <section>
      <div className="mb-4 grid max-w-sm grid-cols-2 rounded-lg bg-zinc-900 p-1 text-sm">
        {([["create", "Créer une carte"], ["edit", `Modifier (${cards.length})`]] as const).map(([k, label]) => (
          <button key={k} type="button" onClick={() => setTab(k)}
            className={`rounded-md py-2 ${tab === k ? "bg-zinc-700 text-white" : "text-zinc-400"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "create" ? (
        <AdminCardForm key={`new-${nextNumber}`} cardNumber={nextNumber} />
      ) : (
        <div className="space-y-4">
          <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)} className={input} aria-label="Choisir une carte">
            <option value="">{cards.length ? "Choisir une carte…" : "Aucune carte pour l'instant"}</option>
            {cards.map((c) => (
              <option key={c.id} value={c.id}>{cardNo(c.card_number)} — {c.name} ({RARITY_LABEL[c.rarity]})</option>
            ))}
          </select>
          {selected && (
            <AdminCardForm key={`${selected.id}-${selected.image_url}`} cardNumber={selected.card_number} card={selected}
              onDeleted={() => setSelectedId("")} />
          )}
        </div>
      )}
    </section>
  );
}
