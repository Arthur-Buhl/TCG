import { createClient } from "@/lib/supabase/client";

// Cache navigateur des images de la bibliothèque admin (bucket privé).
// Les URL signées changent à chaque chargement de page : on indexe donc par `path`, pas par URL.
// Utilisé uniquement dans les composants admin ; chaque image n'est téléchargée qu'une fois par appareil.
const CACHE = "admin-images-v1";
const key = (path: string) => `/__admin-img/${encodeURIComponent(path)}`;
const urls = new Map<string, string>();      // path → blob: URL (session en cours)
const pending = new Map<string, Promise<Blob>>();

// Batching des demandes d'URL signées (fenêtre 16 ms) pour ne faire qu'un seul appel Storage par vague visible.
type SignJob = { path: string; resolve: (url: string) => void; reject: (err: unknown) => void };
let signQueue: SignJob[] = [];
let signTimer: ReturnType<typeof setTimeout> | null = null;

async function flushSignedUrls() {
  const jobs = signQueue;
  signQueue = [];
  signTimer = null;
  if (!jobs.length) return;

  const uniquePaths = Array.from(new Set(jobs.map((j) => j.path)));
  try {
    const { data, error } = await createClient()
      .storage.from("admin-images")
      .createSignedUrls(uniquePaths, 3600);
    if (error) throw error;
    const byPath = new Map<string, string>();
    uniquePaths.forEach((p, i) => {
      const signedUrl = data?.[i]?.signedUrl;
      if (signedUrl) byPath.set(p, signedUrl);
    });
    for (const j of jobs) {
      const u = byPath.get(j.path);
      if (u) j.resolve(u);
      else j.reject(new Error("URL signée indisponible"));
    }
  } catch (err) {
    for (const j of jobs) j.reject(err);
  }
}

function requestSignedUrl(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    signQueue.push({ path, resolve, reject });
    if (!signTimer) {
      signTimer = setTimeout(flushSignedUrls, 16);
    }
  });
}

async function open() {
  return typeof caches === "undefined" ? null : caches.open(CACHE);
}

export async function putCachedBlob(path: string, blob: Blob) {
  try { await (await open())?.put(key(path), new Response(blob)); } catch { /* cache indisponible : on s'en passe */ }
}

export async function removeCachedBlob(path: string) {
  const url = urls.get(path);
  if (url) URL.revokeObjectURL(url);
  urls.delete(path);
  pending.delete(path);
  try { await (await open())?.delete(key(path)); } catch { /* idem */ }
}

/** Image depuis le cache, sinon téléchargée via l'URL signée (résolue à la demande) puis mise en cache. */
export function getCachedBlob(path: string, signedUrl?: string): Promise<Blob> {
  const p = pending.get(path) ?? (async () => {
    const cache = await open().catch(() => null);
    const hit = await cache?.match(key(path)).catch(() => undefined);
    if (hit) return hit.blob();
    const url = signedUrl || (await requestSignedUrl(path));
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Image indisponible (${res.status})`);
    const blob = await res.blob();
    await putCachedBlob(path, blob);
    return blob;
  })();
  pending.set(path, p);
  p.catch(() => pending.delete(path));
  return p;
}

export async function getCachedObjectUrl(path: string, signedUrl?: string): Promise<string> {
  const known = urls.get(path);
  if (known) return known;
  const url = URL.createObjectURL(await getCachedBlob(path, signedUrl));
  urls.set(path, url);
  return url;
}
