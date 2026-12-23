"use client";

import { useState } from "react";
import { invalidateClientRoutes } from "@/app/cache-actions";
import { createClient } from "@/lib/supabase/client";
import { imageExt } from "@/lib/compressImage";
import { DEFAULT_CROP, renderCrop, type Crop } from "@/lib/cropImage";
import { cardNo, RARITIES, type AdminImage, type Card as CardT, type Rarity } from "@/lib/types";
import Card from "./Card";
import CropEditor from "./CropEditor";
import { ImageGrid, uploadToLibrary } from "./ImageLibrary";
import { useT } from "./I18nProvider";

const CARDS_PUBLIC_MARKER = "/storage/v1/object/public/cards/";
const ADMIN_IMG_PREFIX = "admin-img:";

function cardsStoragePath(url: string | null | undefined): string | null {
  if (!url) return null;
  const idx = url.indexOf(CARDS_PUBLIC_MARKER);
  if (idx === -1) return null;
  const path = decodeURIComponent(url.slice(idx + CARDS_PUBLIC_MARKER.length).split("?")[0]);
  return path || null;
}

const input = "field";

export default function AdminCardForm({ cardNumber, card, images, onDeleted }: { cardNumber: number; card?: CardT; images: AdminImage[]; onDeleted?: () => void }) {
  const t = useT();
  const a = t.admin;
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
    setSrc(i ? (i.url ?? `${ADMIN_IMG_PREFIX}${i.path}`) : null);
    setSrcId(i?.id);
    setSrcPath(i?.path);
    setCrop(DEFAULT_CROP);
    setImg(null);
    setImageDirty(Boolean(i));
    setShowLibrary(false);
  }

  async function importFile(f: File | undefined) {
    if (!f) return;
    setStatus(a.importing);
    try {
      pickImage(await uploadToLibrary(f));
      setStatus(null);
      await invalidateClientRoutes("admin-cards");
    } catch (err) {
      setStatus(a.error(err instanceof Error ? err.message : String(err)));
    }
  }

  async function remove() {
    if (!card) return;
    if (!window.confirm(a.deleteConfirm(cardNo(cardNumber), card.name))) return;
    setSaving(true);
    setStatus(null);
    const supabase = createClient();
    const oldPath = cardsStoragePath(card.image_url);
    const { data, error } = await supabase.from("cards").delete().eq("id", card.id).select("id");
    setSaving(false);
    if (error || !data?.length) return setStatus(a.error(error?.message ?? a.deleteRefused));
    if (oldPath) {
      await supabase.storage.from("cards").remove([oldPath]).catch(() => {});
    }
    onDeleted?.();
    await invalidateClientRoutes("admin-cards");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    const supabase = createClient();
    let uploadedPath: string | null = null;
    try {
      const prevPath = cardsStoragePath(card?.image_url);
      let image_url = card?.image_url ?? null;

      if (src && imageDirty) {
        if (!img) throw new Error(a.imageNotLoaded);
        const blob = await renderCrop(img, crop);
        // Nom unique à chaque upload : avec un cache d'1 an, réutiliser le même nom servirait l'ancienne photo.
        const path = `card-${String(cardNumber).padStart(3, "0")}-${Date.now()}.${imageExt(blob)}`;
        const { error } = await supabase.storage.from("cards").upload(path, blob, {
          cacheControl: "31536000",
          contentType: blob.type,
        });
        if (error) throw error;
        uploadedPath = path;
        image_url = supabase.storage.from("cards").getPublicUrl(path).data.publicUrl;
      }

      const source_image_id = srcId ?? card?.source_image_id ?? null;

      const fields = { name: name.trim(), rarity, image_url, source_image_id };
      // Jamais d'upsert sur le numéro : il écraserait la carte d'un autre admin.
      const { data, error } = await (card
        ? supabase.from("cards").update(fields).eq("id", card.id).select("id")
        : supabase.from("cards").insert({ card_number: cardNumber, ...fields }).select("id"));
      if (error?.code === "23505") {
        await invalidateClientRoutes("admin-cards"); // récupère le prochain numéro libre
        throw new Error(a.numberTaken(cardNo(cardNumber)));
      }
      if (error) throw error;
      if (!data?.length) throw new Error(a.saveRefused);

      const saved = uploadedPath;
      uploadedPath = null; // la carte utilise la photo : ne plus la supprimer en cas d'erreur
      if (saved && prevPath && prevPath !== saved) {
        await supabase.storage.from("cards").remove([prevPath]).catch(() => {});
      }

      if (!card) pickImage(null);
      else setImageDirty(false);
      setStatus(a.saved);
      await invalidateClientRoutes("admin-cards");
    } catch (err) {
      if (uploadedPath) await supabase.storage.from("cards").remove([uploadedPath]).catch(() => {});
      setStatus(a.error(err instanceof Error ? err.message : String((err as { message?: string })?.message ?? err)));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="grid gap-6 rounded-xl border border-zinc-800 p-4 md:grid-cols-[1fr_340px]">
      <div className="space-y-3">
        <h2 className="font-mono text-lg font-semibold">{cardNo(cardNumber)}</h2>
        <label className="block text-sm">{a.title}
          <input value={name} onChange={(e) => setName(e.target.value)} required className={input} />
        </label>
        <label className="block text-sm">{a.rarityLabel}
          <select value={rarity} onChange={(e) => setRarity(e.target.value as Rarity)} className={input}>
            {RARITIES.map((r) => <option key={r} value={r}>{t.rarity[r]}</option>)}
          </select>
        </label>
        <div className="space-y-2 text-sm">
          <p>{a.photo}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setShowLibrary((v) => !v)} className="rounded-md bg-zinc-800 px-3 py-1.5 text-zinc-200">
              {showLibrary ? a.closeLibrary : a.pickFromLibrary(images.filter((i) => !i.done).length)}
            </button>
            <label className="cursor-pointer rounded-md bg-zinc-800 px-3 py-1.5 text-zinc-200">
              {a.importPhoto}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            {sourceImage && srcPath !== sourceImage.path && (!sourceImage.url || src !== sourceImage.url) && (
              <button type="button" onClick={() => pickImage(sourceImage)} className="rounded-md bg-zinc-800 px-3 py-1.5 text-zinc-200">
                {a.sourceImage}
              </button>
            )}
          </div>
          {showLibrary && <ImageGrid images={images} selectedId={srcId} onPick={pickImage} />}
        </div>
        <div className="flex items-center gap-3">
          <button disabled={saving} className="btn-main">
            {saving ? a.saving : card ? a.save : a.create}
          </button>
          {card && (
            <button type="button" onClick={remove} disabled={saving}
              className="rounded-lg border border-red-500/60 px-4 py-2 text-sm text-red-400 hover:bg-red-500/10 disabled:opacity-50">
              {a.delete}
            </button>
          )}
          {status && <span className="text-sm text-zinc-400">{status}</span>}
        </div>
      </div>
      <div className="mx-auto w-full max-w-[340px]">
        <p className="mb-2 text-xs text-zinc-500">{src ? a.directEdit : a.preview}</p>
        {src ? (
          <CropEditor key={src} src={src} cacheKey={srcPath} crop={crop} onCrop={handleCrop} onReady={setImg} title={name || a.cardNamePlaceholder} rarity={rarity} />
        ) : (
          <Card title={name || a.cardNamePlaceholder} imageUrl={card?.image_url} rarity={rarity} />
        )}
      </div>
    </form>
  );
}
