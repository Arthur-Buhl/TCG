"use client";

import { useEffect, useRef, useState } from "react";
import { invalidateClientRoutes } from "@/app/cache-actions";
import { createClient } from "@/lib/supabase/client";
import { DEFAULT_CROP, renderCrop, type Crop } from "@/lib/cropImage";
import { cardNo, PUBLIC_RARITIES, RARITIES, type CardProposal, type Rarity } from "@/lib/types";
import Card from "./Card";
import CropEditor from "./CropEditor";
import { useT } from "./I18nProvider";

const MAX_PENDING = 5;
const MAX_NAME = 80;
const MAX_NOTE = 300;
const input = "w-full rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2 text-sm outline-none focus:border-amber-400";

function isMissingRpc(err: { code?: string; message?: string }) {
  return err.code === "PGRST202" || err.code === "42883";
}

export default function CardProposals({
  proposals: initial,
  userId,
  isAdmin,
}: {
  proposals: CardProposal[] | null;
  userId: string;
  isAdmin: boolean;
}) {
  const t = useT();
  const p = t.proposals;
  const a = t.admin;
  const rarities = isAdmin ? RARITIES : PUBLIC_RARITIES;

  const [items, setItems] = useState<CardProposal[] | null>(initial);
  const [prevInitial, setPrevInitial] = useState(initial);
  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setItems(initial);
  }

  const [name, setName] = useState("");
  const [rarity, setRarity] = useState<Rarity>("commun");
  const [note, setNote] = useState("");
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [crop, setCrop] = useState<Crop>(DEFAULT_CROP);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [status, setStatus] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  function setLocalFile(file: File | undefined) {
    if (!file) return;
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const nextUrl = URL.createObjectURL(file);
    objectUrlRef.current = nextUrl;
    setFileUrl(nextUrl);
    setCrop(DEFAULT_CROP);
    setImg(null);
    setStatus(null);
  }

  function resetPhoto() {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setFileUrl(null);
    setCrop(DEFAULT_CROP);
    setImg(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  if (items === null) {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold">{p.pageTitle}</h1>
          <p className="mt-1 text-sm text-zinc-400">{p.pageSubtitle}</p>
        </div>
        <p className="rounded-xl border border-amber-900/60 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">
          {p.sql}
        </p>
      </div>
    );
  }

  const pendingCount = items.filter((item) => item.status === "pending").length;
  const quotaReached = !isAdmin && pendingCount >= MAX_PENDING;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanNote = note.trim();

    if (cleanName.length < 1 || cleanName.length > MAX_NAME) {
      setStatus({ kind: "err", text: p.errNameLength });
      return;
    }
    if (cleanNote.length > MAX_NOTE) {
      setStatus({ kind: "err", text: p.errNoteLength });
      return;
    }
    if (!fileUrl) {
      setStatus({ kind: "err", text: p.errNoPhoto });
      return;
    }
    if (!img) {
      setStatus({ kind: "err", text: p.errImageNotLoaded });
      return;
    }
    if (quotaReached) {
      setStatus({ kind: "err", text: p.errLimit(MAX_PENDING) });
      return;
    }

    setSubmitting(true);
    setStatus(null);
    const supabase = createClient();
    let uploadedPath: string | null = null;
    try {
      const blob = await renderCrop(img, crop);
      const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;
      const { error: uploadErr } = await supabase.storage
        .from("card-proposals")
        .upload(path, blob, { contentType: "image/webp" });
      if (uploadErr) throw uploadErr;
      uploadedPath = path;

      const { error: rpcErr } = await supabase.rpc("submit_card_proposal", {
        p_name: cleanName,
        p_rarity: rarity,
        p_image_path: path,
        p_note: cleanNote,
      });
      if (rpcErr) {
        await supabase.storage.from("card-proposals").remove([path]).catch(() => {});
        uploadedPath = null;
        if (rpcErr.message.includes("PROPOSAL_LIMIT")) throw new Error(p.errLimit(MAX_PENDING));
        if (rpcErr.message.includes("PROPOSAL_NAME_LENGTH")) throw new Error(p.errNameLength);
        if (rpcErr.message.includes("PROPOSAL_NOTE_LENGTH")) throw new Error(p.errNoteLength);
        if (rpcErr.message.includes("PROPOSAL_INVALID_RARITY")) throw new Error(p.errRarity);
        if (isMissingRpc(rpcErr)) throw new Error(p.sql);
        throw rpcErr;
      }

      setName("");
      setRarity("commun");
      setNote("");
      resetPhoto();
      setStatus({ kind: "ok", text: p.submitted });
      await invalidateClientRoutes("proposals");
    } catch (err) {
      if (uploadedPath) {
        await supabase.storage.from("card-proposals").remove([uploadedPath]).catch(() => {});
      }
      const msg = err instanceof Error ? err.message : String(err);
      const isAlreadyFormatted =
        msg === p.sql ||
        msg === p.errLimit(MAX_PENDING) ||
        msg === p.errNameLength ||
        msg === p.errNoteLength ||
        msg === p.errRarity;
      setStatus({ kind: "err", text: isAlreadyFormatted ? msg : p.errUnknown(msg) });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel(item: CardProposal) {
    if (!window.confirm(p.cancelConfirm)) return;
    setCancellingId(item.id);
    setStatus(null);
    const snapshot = items;
    setItems((cur) => cur?.filter((x) => x.id !== item.id) ?? null);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("card_proposals")
        .delete()
        .eq("id", item.id)
        .eq("status", "pending")
        .select("id, image_path");
      if (error || !data?.length) {
        setItems(snapshot);
        setStatus({ kind: "err", text: p.errUnknown(error?.message ?? p.statusRejected) });
        return;
      }
      const imgPath = (data[0].image_path as string | null) ?? item.image_path;
      if (imgPath) {
        await supabase.storage.from("card-proposals").remove([imgPath]).catch(() => {});
      }
      setStatus({ kind: "ok", text: p.cancelled });
      await invalidateClientRoutes("proposals");
    } catch (err) {
      setItems(snapshot);
      setStatus({ kind: "err", text: p.errUnknown(err instanceof Error ? err.message : String(err)) });
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{p.pageTitle}</h1>
          <p className="mt-1 text-sm text-zinc-400">{p.pageSubtitle}</p>
        </div>
        {!isAdmin && (
          <span
            className={`rounded-full border px-3 py-1 text-xs font-medium ${
              quotaReached
                ? "border-amber-500/50 bg-amber-950/30 text-amber-300"
                : "border-zinc-700 bg-zinc-900 text-zinc-300"
            }`}
          >
            {p.quota(pendingCount, MAX_PENDING)}
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="grid gap-6 rounded-xl border border-zinc-800 p-4 md:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <h2 className="text-base font-semibold text-zinc-100">{p.formTitle}</h2>

          <label className="block text-sm">
            {p.titleLabel}
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={p.titlePlaceholder}
              maxLength={MAX_NAME}
              required
              className={`${input} mt-1`}
            />
          </label>

          <label className="block text-sm">
            {p.rarityLabel}
            <select
              value={rarity}
              onChange={(e) => setRarity(e.target.value as Rarity)}
              className={`${input} mt-1`}
            >
              {rarities.map((r) => (
                <option key={r} value={r}>
                  {t.rarity[r]}
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-1.5 text-sm">
            <p>{p.photoLabel}</p>
            <label className="inline-flex cursor-pointer items-center rounded-md bg-zinc-800 px-3 py-1.5 text-zinc-200 transition-colors hover:bg-zinc-700">
              {fileUrl ? p.changePhoto : p.pickPhoto}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  setLocalFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          </div>

          <label className="block text-sm">
            <div className="flex items-center justify-between gap-2">
              <span>{p.noteLabel}</span>
              <span className="text-xs text-zinc-500">{p.noteChars(note.length, MAX_NOTE)}</span>
            </div>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={p.notePlaceholder}
              maxLength={MAX_NOTE}
              rows={3}
              className={`${input} mt-1 resize-y`}
            />
          </label>

          {quotaReached && (
            <p className="rounded-lg border border-amber-500/40 bg-amber-950/20 px-3 py-2 text-xs text-amber-200">
              {p.quotaReached(MAX_PENDING)}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={submitting || quotaReached}
              className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-300 disabled:opacity-50"
            >
              {submitting ? p.submitting : p.submit}
            </button>
            {status && (
              <span
                role={status.kind === "err" ? "alert" : "status"}
                className={`text-sm ${status.kind === "ok" ? "text-emerald-400" : "text-red-400"}`}
              >
                {status.text}
              </span>
            )}
          </div>
        </div>

        <div className="mx-auto w-full max-w-[340px]">
          <p className="mb-2 text-xs text-zinc-500">{fileUrl ? a.directEdit : a.preview}</p>
          {fileUrl ? (
            <CropEditor
              key={fileUrl}
              src={fileUrl}
              crop={crop}
              onCrop={setCrop}
              onReady={setImg}
              title={name || p.titlePlaceholder}
              rarity={rarity}
            />
          ) : (
            <Card title={name || p.titlePlaceholder} rarity={rarity} />
          )}
        </div>
      </form>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">{p.mineTitle}</h2>
        {items.length === 0 ? (
          <p className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 px-4 py-6 text-center text-sm text-zinc-500">
            {p.mineEmpty}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => {
              const badgeClass =
                item.status === "approved"
                  ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-300"
                  : item.status === "rejected"
                    ? "border-red-500/40 bg-red-950/40 text-red-300"
                    : "border-amber-500/40 bg-amber-950/40 text-amber-300";
              const badgeText =
                item.status === "approved"
                  ? p.statusApproved(item.created_card_number != null ? cardNo(item.created_card_number) : "")
                  : item.status === "rejected"
                    ? p.statusRejected
                    : p.statusPending;

              return (
                <article
                  key={item.id}
                  className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}>
                      {badgeText}
                    </span>
                    <time className="text-xs text-zinc-500" dateTime={item.created_at}>
                      {new Date(item.created_at).toLocaleString(t.locale, {
                        dateStyle: "short",
                        timeStyle: "short",
                        timeZone: "Europe/Paris",
                      })}
                    </time>
                  </div>

                  <div className="mx-auto w-full max-w-[200px]">
                    <Card title={item.name} imageUrl={item.image_url} rarity={item.rarity} />
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <p className="text-zinc-400">
                      {t.rarity[item.rarity]}
                      {item.reviewed_by_username && ` · ${p.reviewedBy(item.reviewed_by_username)}`}
                    </p>
                    {item.note && (
                      <p className="whitespace-pre-wrap break-words rounded-lg bg-zinc-900/70 px-2.5 py-1.5 text-zinc-300">
                        {item.note}
                      </p>
                    )}
                    {item.review_note && (
                      <div className="rounded-lg border border-zinc-800 bg-zinc-900/90 px-2.5 py-1.5">
                        <p className="font-semibold text-zinc-400">{p.reviewNoteLabel}</p>
                        <p className="whitespace-pre-wrap break-words text-zinc-200">{item.review_note}</p>
                      </div>
                    )}
                  </div>

                  {item.status === "pending" && (
                    <div className="mt-auto border-t border-zinc-800/70 pt-2.5">
                      <button
                        type="button"
                        disabled={cancellingId === item.id}
                        onClick={() => handleCancel(item)}
                        className="w-full rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-1.5 text-xs font-medium text-red-300 transition-colors hover:border-red-500 hover:bg-red-900/40 disabled:opacity-50"
                      >
                        {cancellingId === item.id ? p.cancelling : p.cancel}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
