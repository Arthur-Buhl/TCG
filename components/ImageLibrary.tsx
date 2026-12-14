"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { compressForLibrary } from "@/lib/compressImage";
import { putCachedBlob, removeCachedBlob } from "@/lib/imageCache";
import type { AdminImage } from "@/lib/types";
import CachedImage from "./CachedImage";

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
  await putCachedBlob(path, blob); // déjà en cache : pas de re-téléchargement
  const signed = await supabase.storage.from("admin-images").createSignedUrl(path, 3600);
  if (signed.error) throw signed.error;
  return { id: data.id, path, url: signed.data.signedUrl, done: false };
}

type ImageFilter = "todo" | "done" | "all";

function FilterBar({
  filter,
  onChange,
  todoCount,
  doneCount,
  totalCount,
}: {
  filter: ImageFilter;
  onChange: (f: ImageFilter) => void;
  todoCount: number;
  doneCount: number;
  totalCount: number;
}) {
  const options: { key: ImageFilter; label: string }[] = [
    { key: "todo", label: `À faire (${todoCount})` },
    { key: "done", label: `Déjà faites (${doneCount})` },
    { key: "all", label: `Toutes (${totalCount})` },
  ];
  return (
    <div className="inline-flex rounded-lg bg-zinc-900 p-1 text-xs">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          onClick={() => onChange(o.key)}
          className={`rounded-md px-2.5 py-1 transition-colors ${
            filter === o.key ? "bg-zinc-700 font-medium text-white" : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Grille de miniatures cliquables (sélection pour une carte). */
export function ImageGrid({ images, onPick, selectedId }: { images: AdminImage[]; onPick: (i: AdminImage) => void; selectedId?: string }) {
  const [filter, setFilter] = useState<ImageFilter>("todo");

  if (!images.length) return <p className="text-sm text-zinc-500">Aucune image dans la bibliothèque.</p>;

  const todoCount = images.filter((i) => !i.done).length;
  const doneCount = images.length - todoCount;
  const filtered = images.filter((i) => (filter === "todo" ? !i.done : filter === "done" ? i.done : true));

  return (
    <div className="space-y-2">
      <FilterBar filter={filter} onChange={setFilter} todoCount={todoCount} doneCount={doneCount} totalCount={images.length} />
      {filtered.length ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {filtered.map((i) => (
            <button key={i.id} type="button" onClick={() => onPick(i)}
              className={`relative aspect-square overflow-hidden rounded-md border-2 ${selectedId === i.id ? "border-amber-400" : "border-transparent hover:border-zinc-600"}`}>
              <CachedImage path={i.path} url={i.url} className={`h-full w-full object-cover ${i.done ? "opacity-40" : ""}`} />
              {i.done && <span className="absolute left-1 top-1 rounded bg-emerald-500 px-1 text-[10px] font-semibold text-zinc-950">Fait</span>}
            </button>
          ))}
        </div>
      ) : (
        <p className="text-sm text-zinc-500">
          {filter === "todo" ? "Aucune image à faire." : "Aucune image marquée comme faite."}
        </p>
      )}
    </div>
  );
}

/** Onglet « Images » : import multiple + suppression. Ces images ne sont pas des cartes. */
export default function ImageLibrary({ images }: { images: AdminImage[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<ImageFilter>("todo");
  const [removedIds, setRemovedIds] = useState<Record<string, boolean>>({});
  const [deletingId, setDeletingId] = useState<string | null>(null);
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
    setDeletingId(i.id);
    setStatus(null);
    const supabase = createClient();
    const { data, error } = await supabase.from("admin_images").delete().eq("id", i.id).select("id");
    if (error || !data?.length) {
      setDeletingId(null);
      return setStatus(`Erreur : ${error?.message ?? "suppression refusée"}`);
    }
    await supabase.storage.from("admin-images").remove([i.path]);
    await removeCachedBlob(i.path);
    setRemovedIds((r) => ({ ...r, [i.id]: true }));
    setDeletingId(null);
    setStatus("Image supprimée ✓");
    router.refresh();
  }

  const visibleImages = images.filter((i) => !removedIds[i.id]);
  const todoCount = visibleImages.filter((i) => !isDone(i)).length;
  const doneCount = visibleImages.length - todoCount;
  const filteredImages = visibleImages.filter((i) => (filter === "todo" ? !isDone(i) : filter === "done" ? isDone(i) : true));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="cursor-pointer rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 has-[:disabled]:opacity-50">
          {busy ? "Envoi…" : "Ajouter des images"}
          <input ref={input} type="file" accept="image/*" multiple disabled={busy} className="hidden" onChange={(e) => upload(e.target.files)} />
        </label>
        {status && <span className="text-sm text-zinc-400">{status}</span>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-zinc-500">Visibles par les admins uniquement. Une image passe en « Déjà fait » dès qu&apos;une carte est créée avec.</p>
        {visibleImages.length > 0 && (
          <FilterBar filter={filter} onChange={setFilter} todoCount={todoCount} doneCount={doneCount} totalCount={visibleImages.length} />
        )}
      </div>
      {visibleImages.length ? (
        filteredImages.length ? (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {filteredImages.map((i) => (
              <div key={i.id} className="group relative aspect-square overflow-hidden rounded-md bg-zinc-900">
                <CachedImage path={i.path} url={i.url} className={`h-full w-full object-cover ${isDone(i) ? "opacity-40" : ""}`} />
                <label className="absolute bottom-1 left-1 flex cursor-pointer items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-xs text-zinc-100">
                  <input type="checkbox" checked={isDone(i)} onChange={(e) => toggleDone(i, e.target.checked)} className="accent-emerald-500" />
                  Déjà fait
                </label>
                <button type="button" onClick={() => remove(i)} disabled={deletingId === i.id} aria-label="Supprimer l'image"
                  className="absolute right-1 top-1 rounded bg-black/75 px-2 py-0.5 text-xs font-semibold text-red-400 hover:bg-red-500 hover:text-white disabled:opacity-50">
                  ✕
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-zinc-500">
            {filter === "todo" ? "Aucune image à faire." : "Aucune image marquée comme faite."}
          </p>
        )
      ) : (
        <p className="text-sm text-zinc-500">Aucune image pour l&apos;instant.</p>
      )}
    </div>
  );
}
