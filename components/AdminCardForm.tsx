"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { DEFAULT_CROP, renderCrop, type Crop } from "@/lib/cropImage";
import { cardNo, RARITIES, RARITY_LABEL, type AdminImage, type Card as CardT, type Rarity } from "@/lib/types";
import Card from "./Card";
import CropEditor from "./CropEditor";
import { ImageGrid, uploadToLibrary } from "./ImageLibrary";

const input = "w-full rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2 text-sm outline-none focus:border-amber-400";

export default function AdminCardForm({ cardNumber, card, images, onDeleted }: { cardNumber: number; card?: CardT; images: AdminImage[]; onDeleted?: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(card?.name ?? "");
  const [rarity, setRarity] = useState<Rarity>(card?.rarity ?? "commun");
  const [src, setSrc] = useState<string | null>(card?.image_url ?? null); // image source à recadrer
  const [srcId, setSrcId] = useState<string | undefined>();
  const [srcPath, setSrcPath] = useState<string | undefined>();
  const [crop, setCrop] = useState<Crop>(DEFAULT_CROP);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [imageDirty, setImageDirty] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const sourceImage = card?.source_image_id ? images.find((i) => i.id === card.source_image_id) : undefined;

  function handleCrop(next: Crop) {
    setCrop(next);
    setImageDirty(true);
  }

  function pickImage(i: AdminImage | null) {
    setSrc(i?.url ?? null);
    setSrcId(i?.id);
    setSrcPath(i?.path);
    setCrop(DEFAULT_CROP);
    setImg(null);
    setImageDirty(Boolean(i));
    setShowLibrary(false);
  }

  async function importFile(f: File | undefined) {
    if (!f) return;
    setStatus("Import dans la bibliothèque…");
    try {
      pickImage(await uploadToLibrary(f));
      setStatus(null);
      router.refresh();
    } catch (err) {
      setStatus(`Erreur : ${err instanceof Error ? err.message : String(err)}`);
    }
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

      if (src && imageDirty) {
        if (!img) throw new Error("L'image n'est pas encore chargée.");
        const blob = await renderCrop(img, crop);
        // Nom unique à chaque upload : avec un cache d'1 an, réutiliser le même nom servirait l'ancienne photo.
        const path = `card-${String(cardNumber).padStart(3, "0")}-${Date.now()}.webp`;
        const { error } = await supabase.storage.from("cards").upload(path, blob, {
          cacheControl: "31536000",
          contentType: "image/webp",
        });
        if (error) throw error;
        image_url = supabase.storage.from("cards").getPublicUrl(path).data.publicUrl;
      }

      const source_image_id = srcId ?? card?.source_image_id ?? null;

      const { error } = await supabase.from("cards").upsert(
        { card_number: cardNumber, name: name.trim(), rarity, image_url, source_image_id },
        { onConflict: "card_number" },
      );
      if (error) throw error;

      if (!card) pickImage(null);
      else setImageDirty(false);
      setStatus("Enregistré ✓");
      router.refresh();
    } catch (err) {
      setStatus(`Erreur : ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="grid gap-6 rounded-xl border border-zinc-800 p-4 md:grid-cols-[1fr_340px]">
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
        <div className="space-y-2 text-sm">
          <p>Photo</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setShowLibrary((v) => !v)} className="rounded-md bg-zinc-800 px-3 py-1.5 text-zinc-200">
              {showLibrary ? "Fermer la bibliothèque" : `Choisir dans la bibliothèque (${images.filter((i) => !i.done).length} à faire)`}
            </button>
            <label className="cursor-pointer rounded-md bg-zinc-800 px-3 py-1.5 text-zinc-200">
              Importer une image
              <input type="file" accept="image/*" className="hidden" onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            {sourceImage && src !== sourceImage.url && (
              <button type="button" onClick={() => pickImage(sourceImage)} className="rounded-md bg-zinc-800 px-3 py-1.5 text-zinc-200">
                Repartir de l&apos;image d&apos;origine
              </button>
            )}
          </div>
          {showLibrary && <ImageGrid images={images} selectedId={srcId} onPick={pickImage} />}
        </div>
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
      <div className="mx-auto w-full max-w-[340px]">
        <p className="mb-2 text-xs text-zinc-500">{src ? "Édition directe sur la carte" : "Aperçu"}</p>
        {src ? (
          <CropEditor key={src} src={src} cacheKey={srcPath} crop={crop} onCrop={handleCrop} onReady={setImg} title={name || "Nom de la carte"} rarity={rarity} />
        ) : (
          <Card title={name || "Nom de la carte"} imageUrl={card?.image_url} rarity={rarity} />
        )}
      </div>
    </form>
  );
}
