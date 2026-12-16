"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { compressForLibrary } from "@/lib/compressImage";
import { putCachedBlob, removeCachedBlob } from "@/lib/imageCache";
import type { AdminImage } from "@/lib/types";
import CachedImage from "./CachedImage";
import { useT } from "./I18nProvider";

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
  const a = useT().admin;
  const options: { key: ImageFilter; label: string }[] = [
    { key: "todo", label: a.filterTodo(todoCount) },
    { key: "done", label: a.filterDone(doneCount) },
    { key: "all", label: a.filterAll(totalCount) },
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
  const a = useT().admin;

  if (!images.length) return <p className="text-sm text-zinc-500">{a.libEmpty}</p>;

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
              {i.done && <span className="absolute left-1 top-1 rounded bg-emerald-500 px-1 text-[10px] font-semibold text-zinc-950">{a.done}</span>}
            </button>
          ))}
        </div>
      ) : (
        <p className="text-sm text-zinc-500">
          {filter === "todo" ? a.noTodo : a.noDone}
        </p>
      )}
    </div>
  );
}

/** Onglet « Images » : import multiple + suppression. Ces images ne sont pas des cartes. */
export default function ImageLibrary({ images }: { images: AdminImage[] }) {
  const router = useRouter();
  const a = useT().admin;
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
        setStatus(a.uploading(ok + 1, files.length));
        await uploadToLibrary(f);
        ok++;
      }
      setStatus(a.added(ok));
    } catch (err) {
      setStatus(a.errorAfter(ok, files.length, err instanceof Error ? err.message : String(err)));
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
      setStatus(a.error(error?.message ?? a.editRefused) + a.runDoneSql);
    }
  }

  async function remove(i: AdminImage) {
    if (!window.confirm(a.deleteImageConfirm)) return;
    setDeletingId(i.id);
    setStatus(null);
    const supabase = createClient();
    const { data, error } = await supabase.from("admin_images").delete().eq("id", i.id).select("id");
    if (error || !data?.length) {
      setDeletingId(null);
      return setStatus(a.error(error?.message ?? a.deleteRefused));
    }
    await supabase.storage.from("admin-images").remove([i.path]);
    await removeCachedBlob(i.path);
    setRemovedIds((r) => ({ ...r, [i.id]: true }));
    setDeletingId(null);
    setStatus(a.imageDeleted);
    router.refresh();
  }

  const visibleImages = images.filter((i) => !removedIds[i.id]);
  const todoCount = visibleImages.filter((i) => !isDone(i)).length;
  const doneCount = visibleImages.length - todoCount;
  const filteredImages = visibleImages.filter((i) => (filter === "todo" ? !isDone(i) : filter === "done" ? isDone(i) : true));

  async function purgeDone() {
    const targets = visibleImages.filter((i) => isDone(i));
    if (!targets.length || !window.confirm(a.purgeDoneConfirm(targets.length))) return;
    setBusy(true);
    setStatus(null);
    const supabase = createClient();
    const { data, error } = await supabase.from("admin_images").delete().in("id", targets.map((t) => t.id)).select("id, path");
    if (error || !data?.length) {
      setBusy(false);
      return setStatus(a.error(error?.message ?? a.deleteRefused));
    }
    const paths = data.map((d) => d.path as string);
    await supabase.storage.from("admin-images").remove(paths).catch(() => {});
    await Promise.all(paths.map((p) => removeCachedBlob(p)));
    const deleted = Object.fromEntries(data.map((d) => [d.id as string, true]));
    setRemovedIds((r) => ({ ...r, ...deleted }));
    setBusy(false);
    setStatus(a.purged(data.length));
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="cursor-pointer rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 has-[:disabled]:opacity-50">
          {busy ? a.sending : a.addImages}
          <input ref={input} type="file" accept="image/*" multiple disabled={busy} className="hidden" onChange={(e) => upload(e.target.files)} />
        </label>
        {doneCount > 0 && (
          <button
            type="button"
            onClick={purgeDone}
            disabled={busy}
            className="rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 hover:border-red-500/60 hover:text-red-300 disabled:opacity-50"
          >
            {a.purgeDone(doneCount)}
          </button>
        )}
        {status && <span className="text-sm text-zinc-400">{status}</span>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-zinc-500">{a.libInfo}</p>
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
                  {a.alreadyDone}
                </label>
                <button type="button" onClick={() => remove(i)} disabled={deletingId === i.id} aria-label={a.deleteImage}
                  className="absolute right-1 top-1 rounded bg-black/75 px-2 py-0.5 text-xs font-semibold text-red-400 hover:bg-red-500 hover:text-white disabled:opacity-50">
                  ✕
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-zinc-500">
            {filter === "todo" ? a.noTodo : a.noDone}
          </p>
        )
      ) : (
        <p className="text-sm text-zinc-500">{a.noImages}</p>
      )}
    </div>
  );
}
