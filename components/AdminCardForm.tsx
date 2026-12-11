"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { compressImage } from "@/lib/compressImage";
import { cardNo, type Card } from "@/lib/types";
import TradingCard from "./TradingCard";

const input = "w-full rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2 text-sm outline-none focus:border-amber-400";

export default function AdminCardForm({ cardNumber, card }: { cardNumber: number; card?: Card }) {
  const router = useRouter();
  const [name, setName] = useState(card?.name ?? "");
  const [flavor, setFlavor] = useState(card?.flavor_text ?? "");
  const [frame, setFrame] = useState(card?.frame_style ?? "default");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function pickFile(f: File | null) {
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(f ? URL.createObjectURL(f) : null);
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
        { card_number: cardNumber, name: name.trim(), flavor_text: flavor.trim(), frame_style: frame.trim() || "default", rarity: "legendary", image_url },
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
        <label className="block text-sm">Nom
          <input value={name} onChange={(e) => setName(e.target.value)} required className={input} />
        </label>
        <label className="block text-sm">Description
          <textarea value={flavor} onChange={(e) => setFlavor(e.target.value)} rows={3} className={input} />
        </label>
        <label className="block text-sm">Style de cadre
          <input value={frame} onChange={(e) => setFrame(e.target.value)} placeholder="default" className={input} />
        </label>
        <label className="block text-sm">Photo
          <input type="file" accept="image/*" onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
            className="mt-1 block w-full text-sm text-zinc-400 file:mr-3 file:rounded-md file:border-0 file:bg-zinc-800 file:px-3 file:py-1.5 file:text-zinc-200" />
        </label>
        <div className="flex items-center gap-3">
          <button disabled={saving} className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 disabled:opacity-50">
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
          {status && <span className="text-sm text-zinc-400">{status}</span>}
        </div>
      </div>
      <div>
        <p className="mb-2 text-xs text-zinc-500">Aperçu</p>
        <TradingCard name={name || "Nom de la carte"} cardNumber={cardNumber} flavorText={flavor || "Description…"}
          imageUrl={preview ?? card?.image_url} frameStyle={frame || "default"} />
      </div>
    </form>
  );
}
