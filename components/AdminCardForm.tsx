"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { compressImage } from "@/lib/compressImage";
import { cardNo, RARITIES, RARITY_LABEL, type Card as CardT, type Rarity } from "@/lib/types";
import Card from "./Card";

const input = "w-full rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2 text-sm outline-none focus:border-amber-400";

export default function AdminCardForm({ cardNumber, card, onDeleted }: { cardNumber: number; card?: CardT; onDeleted?: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(card?.name ?? "");
  const [rarity, setRarity] = useState<Rarity>(card?.rarity ?? "commun");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function pickFile(f: File | null) {
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(f ? URL.createObjectURL(f) : null);
  }

  async function remove() {
    if (!card) return;
    if (!window.confirm(`Supprimer définitivement ${cardNo(cardNumber)} « ${card.name} » ?\nElle disparaîtra aussi des collections des joueurs.`)) return;
    setSaving(true);
    setStatus(null);
    const { data, error } = await createClient().from("cards").delete().eq("id", card.id).select("id");
    setSaving(false);
    if (error || !data?.length) return setStatus(`Erreur : ${error?.message ?? "suppression refusée (droits admin ?)"}`);
    onDeleted?.();
    router.refresh();
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      const supabase = createClient();
      let image_url = card?.image_url ?? null;

      if (file) {
        const blob = await compressImage(file);
        // Nom unique à chaque upload : avec un cache d'1 an, réutiliser le même nom servirait l'ancienne photo.
        const path = `card-${String(cardNumber).padStart(3, "0")}-${Date.now()}.webp`;
        const { error } = await supabase.storage.from("cards").upload(path, blob, {
          cacheControl: "31536000",
          contentType: "image/webp",
        });
        if (error) throw error;
        image_url = supabase.storage.from("cards").getPublicUrl(path).data.publicUrl;
      }

      const { error } = await supabase.from("cards").upsert(
        { card_number: cardNumber, name: name.trim(), rarity, image_url },
        { onConflict: "card_number" },
      );
      if (error) throw error;

      pickFile(null);
      setStatus("Enregistré ✓");
      router.refresh();
    } catch (err) {
      setStatus(`Erreur : ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="grid gap-6 rounded-xl border border-zinc-800 p-4 sm:grid-cols-[1fr_220px]">
      <div className="space-y-3">
        <h2 className="font-mono text-lg font-semibold">{cardNo(cardNumber)}</h2>
        <label className="block text-sm">Titre (1-2 lignes)
          <input value={name} onChange={(e) => setName(e.target.value)} required className={input} />
        </label>
        <label className="block text-sm">Type de carte (cadre)
          <select value={rarity} onChange={(e) => setRarity(e.target.value as Rarity)} className={input}>
            {RARITIES.map((r) => <option key={r} value={r}>{RARITY_LABEL[r]}</option>)}
          </select>
        </label>
        <label className="block text-sm">Photo
          <input type="file" accept="image/*" onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
            className="mt-1 block w-full text-sm text-zinc-400 file:mr-3 file:rounded-md file:border-0 file:bg-zinc-800 file:px-3 file:py-1.5 file:text-zinc-200" />
        </label>
        <div className="flex items-center gap-3">
          <button disabled={saving} className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 disabled:opacity-50">
            {saving ? "Enregistrement…" : card ? "Enregistrer" : "Créer la carte"}
          </button>
          {card && (
            <button type="button" onClick={remove} disabled={saving}
              className="rounded-lg border border-red-500/60 px-4 py-2 text-sm text-red-400 hover:bg-red-500/10 disabled:opacity-50">
              Supprimer
            </button>
          )}
          {status && <span className="text-sm text-zinc-400">{status}</span>}
        </div>
      </div>
      <div>
        <p className="mb-2 text-xs text-zinc-500">Aperçu</p>
        <Card title={name || "Nom de la carte"} imageUrl={preview ?? card?.image_url} rarity={rarity} />
      </div>
    </form>
  );
}
