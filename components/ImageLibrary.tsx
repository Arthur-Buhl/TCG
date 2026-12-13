"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { compressForLibrary } from "@/lib/compressImage";
import type { AdminImage } from "@/lib/types";

/** Envoie une image dans le bucket PRIVÉ `admin-images` et renvoie sa fiche avec une URL signée. */
export async function uploadToLibrary(file: File): Promise<AdminImage> {
  const supabase = createClient();
  const blob = await compressForLibrary(file);
  const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;
  const { error } = await supabase.storage.from("admin-images").upload(path, blob, { contentType: "image/webp" });
  if (error) throw error;
  const { data, error: e2 } = await supabase.from("admin_images").insert({ path }).select("id").single();
  if (e2) {
    await supabase.storage.from("admin-images").remove([path]);
    throw e2;
  }
  const signed = await supabase.storage.from("admin-images").createSignedUrl(path, 3600);
  if (signed.error) throw signed.error;
  return { id: data.id, path, url: signed.data.signedUrl, done: false };
}

/** Grille de miniatures cliquables (sélection pour une carte). */
export function ImageGrid({ images, onPick, selectedId }: { images: AdminImage[]; onPick: (i: AdminImage) => void; selectedId?: string }) {
  if (!images.length) return <p className="text-sm text-zinc-500">Aucune image dans la bibliothèque.</p>;
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
      {images.map((i) => (
        <button key={i.id} type="button" onClick={() => onPick(i)}
          className={`relative aspect-square overflow-hidden rounded-md border-2 ${selectedId === i.id ? "border-amber-400" : "border-transparent hover:border-zinc-600"}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- URL signée du bucket privé */}
          <img src={i.url} alt="" loading="lazy" className={`h-full w-full object-cover ${i.done ? "opacity-40" : ""}`} />
          {i.done && <span className="absolute left-1 top-1 rounded bg-emerald-500 px-1 text-[10px] font-semibold text-zinc-950">Fait</span>}
        </button>
      ))}
    </div>
  );
}

/** Onglet « Images » : import multiple + suppression. Ces images ne sont pas des cartes. */
export default function ImageLibrary({ images }: { images: AdminImage[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Coche « Déjà fait » affichée tout de suite (sans recharger la page admin, lente en 4G).
  const [doneOverride, setDoneOverride] = useState<Record<string, boolean>>({});
  const isDone = (i: AdminImage) => doneOverride[i.id] ?? i.done;

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    let ok = 0;
    try {
      for (const f of Array.from(files)) {
        setStatus(`Envoi ${ok + 1}/${files.length}…`);
        await uploadToLibrary(f);
        ok++;
      }
      setStatus(`${ok} image${ok > 1 ? "s" : ""} ajoutée${ok > 1 ? "s" : ""} ✓`);
    } catch (err) {
      setStatus(`Erreur après ${ok}/${files.length} : ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
      router.refresh();
    }
  }

  async function toggleDone(i: AdminImage, done: boolean) {
    setDoneOverride((o) => ({ ...o, [i.id]: done }));
    const { data, error } = await createClient().from("admin_images").update({ done }).eq("id", i.id).select("id");
    if (error || !data?.length) {
      setDoneOverride((o) => ({ ...o, [i.id]: !done }));
      setStatus(`Erreur : ${error?.message ?? "modification refusée"} (as-tu exécuté admin_images_done.sql ?)`);
    }
  }

  async function remove(i: AdminImage) {
    if (!window.confirm("Supprimer cette image de la bibliothèque ?\n(Les cartes déjà créées avec ne changent pas.)")) return;
    const supabase = createClient();
    const { data, error } = await supabase.from("admin_images").delete().eq("id", i.id).select("id");
    if (error || !data?.length) return setStatus(`Erreur : ${error?.message ?? "suppression refusée"}`);
    await supabase.storage.from("admin-images").remove([i.path]);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="cursor-pointer rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 has-[:disabled]:opacity-50">
          {busy ? "Envoi…" : "Ajouter des images"}
          <input ref={input} type="file" accept="image/*" multiple disabled={busy} className="hidden" onChange={(e) => upload(e.target.files)} />
        </label>
        {status && <span className="text-sm text-zinc-400">{status}</span>}
      </div>
      <p className="text-xs text-zinc-500">Visibles par les admins uniquement. Une image devient une carte quand tu la choisis dans « Créer une carte ».</p>
      {images.length ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {images.map((i) => (
            <div key={i.id} className="group relative aspect-square overflow-hidden rounded-md bg-zinc-900">
              {/* eslint-disable-next-line @next/next/no-img-element -- URL signée du bucket privé */}
              <img src={i.url} alt="" loading="lazy" className={`h-full w-full object-cover ${isDone(i) ? "opacity-40" : ""}`} />
              <label className="absolute bottom-1 left-1 flex cursor-pointer items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-xs text-zinc-100">
                <input type="checkbox" checked={isDone(i)} onChange={(e) => toggleDone(i, e.target.checked)} className="accent-emerald-500" />
                Déjà fait
              </label>
              <button type="button" onClick={() => remove(i)} aria-label="Supprimer l'image"
                className="absolute right-1 top-1 rounded bg-black/70 px-1.5 py-0.5 text-xs text-red-400 opacity-0 group-hover:opacity-100 focus:opacity-100">
                ✕
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-zinc-500">Aucune image pour l&apos;instant.</p>
      )}
    </div>
  );
}
