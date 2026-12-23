"use client";

import { useState } from "react";
import { invalidateClientRoutes } from "@/app/cache-actions";
import { createClient } from "@/lib/supabase/client";
import { imageExt } from "@/lib/compressImage";
import { DEFAULT_CROP, renderCrop, type Crop } from "@/lib/cropImage";
import { cardNo, RARITIES, type CardProposal, type Rarity } from "@/lib/types";
import Card from "./Card";
import CropEditor from "./CropEditor";
import { useT } from "./I18nProvider";

const MAX_NAME = 80;
const MAX_NOTE = 300;
const input = "field";

function isMissingRpc(err: { code?: string; message?: string }) {
  return err.code === "PGRST202" || err.code === "42883";
}

function PendingProposalItem({
  proposal,
  onUpdated,
  onFeedback,
}: {
  proposal: CardProposal;
  onUpdated: (next: CardProposal) => void;
  onFeedback: (msg: string) => void;
}) {
  const t = useT();
  const a = t.admin;
  const p = t.proposals;

  const [name, setName] = useState(proposal.name);
  const [rarity, setRarity] = useState<Rarity>(proposal.rarity);
  const [editingCrop, setEditingCrop] = useState(false);
  const [crop, setCrop] = useState<Crop>(DEFAULT_CROP);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [showReject, setShowReject] = useState(false);
  const [reviewNote, setReviewNote] = useState("");
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function approve() {
    const cleanName = name.trim();
    if (cleanName.length < 1 || cleanName.length > MAX_NAME) {
      setError(p.errNameLength);
      return;
    }
    if (!proposal.image_path) {
      setError(a.proposalsMissingImage);
      return;
    }
    if (editingCrop && !img) {
      setError(p.errImageNotLoaded);
      return;
    }

    setBusy("approve");
    setError(null);
    const supabase = createClient();
    let uploadedPath: string | null = null;

    try {
      let blob: Blob;
      if (editingCrop && img) {
        blob = await renderCrop(img, crop);
      } else {
        const { data: dl, error: dlErr } = await supabase.storage
          .from("card-proposals")
          .download(proposal.image_path);
        if (dlErr || !dl) throw dlErr ?? new Error(a.proposalsMissingImage);
        blob = dl;
      }

      const cardPath = `card-prop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${imageExt(blob)}`;
      const { error: uploadErr } = await supabase.storage
        .from("cards")
        .upload(cardPath, blob, {
          cacheControl: "31536000",
          contentType: blob.type,
        });
      if (uploadErr) throw uploadErr;
      uploadedPath = cardPath;

      const publicUrl = supabase.storage.from("cards").getPublicUrl(cardPath).data.publicUrl;

      const { data: res, error: rpcErr } = await supabase.rpc("approve_card_proposal", {
        p_proposal_id: proposal.id,
        p_name: cleanName,
        p_rarity: rarity,
        p_image_url: publicUrl,
      });

      if (rpcErr) {
        await supabase.storage.from("cards").remove([cardPath]).catch(() => {});
        uploadedPath = null;
        if (rpcErr.message.includes("PROPOSAL_NOT_PENDING")) throw new Error(a.proposalsNotPending);
        if (rpcErr.message.includes("PROPOSAL_NAME_LENGTH")) throw new Error(p.errNameLength);
        if (isMissingRpc(rpcErr)) throw new Error(a.proposalsSql);
        throw rpcErr;
      }

      uploadedPath = null; // la carte existe et utilise la photo : ne plus la supprimer en cas d'erreur
      const payload = (res ?? {}) as { card_id?: string; card_number?: number; old_image_path?: string | null };
      const oldPath = payload.old_image_path ?? proposal.image_path;
      if (oldPath) {
        await supabase.storage.from("card-proposals").remove([oldPath]).catch(() => {});
      }

      const createdNo = typeof payload.card_number === "number" ? payload.card_number : null;
      onUpdated({
        ...proposal,
        name: cleanName,
        rarity,
        status: "approved",
        image_path: null,
        image_url: publicUrl,
        created_card_id: payload.card_id ?? null,
        created_card_number: createdNo,
        created_card_image_url: publicUrl,
        reviewed_at: new Date().toISOString(),
      });
      onFeedback(a.proposalsApproved(createdNo != null ? cardNo(createdNo) : ""));
      await invalidateClientRoutes("admin-cards");
    } catch (err) {
      if (uploadedPath) {
        await supabase.storage.from("cards").remove([uploadedPath]).catch(() => {});
      }
      const msg = err instanceof Error ? err.message : String(err);
      setError(
        msg === a.proposalsNotPending || msg === p.errNameLength || msg === a.proposalsSql || msg === a.proposalsMissingImage
          ? msg
          : a.error(msg),
      );
    } finally {
      setBusy(null);
    }
  }

  async function reject() {
    const cleanNote = reviewNote.trim();
    if (cleanNote.length > MAX_NOTE) {
      setError(p.errNoteLength);
      return;
    }

    setBusy("reject");
    setError(null);
    const supabase = createClient();

    try {
      const { data: oldPathData, error: rpcErr } = await supabase.rpc("reject_card_proposal", {
        p_proposal_id: proposal.id,
        p_review_note: cleanNote,
      });

      if (rpcErr) {
        if (rpcErr.message.includes("PROPOSAL_NOT_PENDING")) throw new Error(a.proposalsNotPending);
        if (rpcErr.message.includes("PROPOSAL_NOTE_LENGTH")) throw new Error(p.errNoteLength);
        if (isMissingRpc(rpcErr)) throw new Error(a.proposalsSql);
        throw rpcErr;
      }

      const oldPath = (typeof oldPathData === "string" ? oldPathData : null) ?? proposal.image_path;
      if (oldPath) {
        await supabase.storage.from("card-proposals").remove([oldPath]).catch(() => {});
      }

      onUpdated({
        ...proposal,
        status: "rejected",
        review_note: cleanNote,
        image_path: null,
        image_url: null,
        reviewed_at: new Date().toISOString(),
      });
      await invalidateClientRoutes("admin-proposals");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(
        msg === a.proposalsNotPending || msg === p.errNoteLength || msg === a.proposalsSql
          ? msg
          : a.error(msg),
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <article className="grid gap-6 rounded-2xl border border-amber-400/35 bg-amber-950/10 p-4 md:grid-cols-[260px_1fr]">
      <div className="mx-auto w-full max-w-[260px] space-y-2">
        {editingCrop && proposal.image_url ? (
          <CropEditor
            key={proposal.image_url}
            src={proposal.image_url}
            crop={crop}
            onCrop={setCrop}
            onReady={setImg}
            title={name || a.cardNamePlaceholder}
            rarity={rarity}
          />
        ) : (
          <Card title={name || a.cardNamePlaceholder} imageUrl={proposal.image_url} rarity={rarity} />
        )}
        {proposal.image_url && (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => {
              setEditingCrop((v) => !v);
              setCrop(DEFAULT_CROP);
              setImg(null);
            }}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-amber-400/50 hover:text-amber-300 disabled:opacity-50"
          >
            {editingCrop ? a.proposalsCloseCrop : a.proposalsEditCrop}
          </button>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-950">
              {p.statusPending}
            </span>
            <span className="text-sm font-semibold text-zinc-100">{a.proposalsBy(proposal.proposer_username)}</span>
          </div>
          <time className="text-xs text-zinc-500" dateTime={proposal.created_at}>
            {new Date(proposal.created_at).toLocaleString(t.locale, {
              dateStyle: "short",
              timeStyle: "short",
              timeZone: "Europe/Paris",
            })}
          </time>
        </div>

        {proposal.note && (
          <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2 text-xs">
            <p className="font-semibold text-zinc-400">{a.proposalsNoteLabel}</p>
            <p className="mt-0.5 whitespace-pre-wrap break-words text-zinc-200">{proposal.note}</p>
          </div>
        )}

        <label className="block text-sm">
          {p.titleLabel}
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_NAME}
            required
            className={`${input} mt-1`}
          />
        </label>

        <label className="block text-sm">
          {a.rarityLabel}
          <select
            value={rarity}
            onChange={(e) => setRarity(e.target.value as Rarity)}
            className={`${input} mt-1`}
          >
            {RARITIES.map((r) => (
              <option key={r} value={r}>
                {t.rarity[r]}
              </option>
            ))}
          </select>
        </label>

        {showReject && (
          <div className="space-y-2 rounded-xl border border-red-900/60 bg-red-950/20 p-3">
            <label className="block text-xs text-red-200">
              {a.proposalsRejectNoteLabel}
              <textarea
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder={a.proposalsRejectNotePlaceholder}
                maxLength={MAX_NOTE}
                rows={2}
                className={`${input} mt-1 resize-y border-red-900/60`}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy !== null}
                onClick={reject}
                className="rounded-lg bg-red-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-400 disabled:opacity-50"
              >
                {busy === "reject" ? a.proposalsRejecting : a.proposalsRejectConfirm}
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => {
                  setShowReject(false);
                  setReviewNote("");
                }}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"
              >
                {a.proposalsCancelReject}
              </button>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}

        <div className="mt-auto flex flex-wrap gap-2 border-t border-zinc-800/70 pt-3">
          <button
            type="button"
            disabled={busy !== null}
            onClick={approve}
            className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
          >
            {busy === "approve" ? a.proposalsApproving : a.proposalsApprove}
          </button>
          {!showReject && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => setShowReject(true)}
              className="rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-2 text-sm font-medium text-red-300 transition-colors hover:border-red-500 hover:bg-red-900/40 disabled:opacity-50"
            >
              {a.proposalsReject}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export default function AdminProposals({ proposals: initial }: { proposals: CardProposal[] | null }) {
  const t = useT();
  const a = t.admin;
  const p = t.proposals;

  const [items, setItems] = useState<CardProposal[] | null>(initial);
  const [prevInitial, setPrevInitial] = useState(initial);
  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setItems(initial);
  }

  const [filter, setFilter] = useState<"pending" | "all">(() =>
    initial?.some((x) => x.status === "pending") ? "pending" : "all",
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  if (items === null) {
    return (
      <p className="rounded-xl border border-amber-900/60 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">
        {a.proposalsSql}
      </p>
    );
  }

  const pendingCount = items.filter((x) => x.status === "pending").length;
  const shown = filter === "pending" ? items.filter((x) => x.status === "pending") : items;

  function handleUpdated(next: CardProposal) {
    setItems((cur) => cur?.map((x) => (x.id === next.id ? next : x)) ?? null);
  }

  async function remove(item: CardProposal) {
    if (!window.confirm(a.proposalsDeleteConfirm)) return;
    setDeletingId(item.id);
    setError(null);
    const snapshot = items;
    setItems((cur) => cur?.filter((x) => x.id !== item.id) ?? null);
    try {
      const supabase = createClient();
      const { error: delErr } = await supabase.from("card_proposals").delete().eq("id", item.id);
      if (delErr) {
        setItems(snapshot);
        setError(a.error(delErr.message));
        return;
      }
      if (item.image_path) {
        await supabase.storage.from("card-proposals").remove([item.image_path]).catch(() => {});
      }
      await invalidateClientRoutes("admin-proposals");
    } catch (err) {
      setItems(snapshot);
      setError(a.error(err instanceof Error ? err.message : String(err)));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-zinc-100">{a.proposalsTitle}</h3>
          <p className="text-xs text-zinc-400">{a.proposalsHint}</p>
        </div>

        <div className="inline-flex rounded-xl bg-zinc-900 p-1 text-xs">
          <button
            type="button"
            onClick={() => setFilter("pending")}
            className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
              filter === "pending" ? "bg-zinc-700 text-white" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {a.proposalsFilterPending(pendingCount)}
          </button>
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
              filter === "all" ? "bg-zinc-700 text-white" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {a.proposalsFilterAll(items.length)}
          </button>
        </div>
      </div>

      {feedback && (
        <p role="status" className="rounded-lg border border-emerald-500/40 bg-emerald-950/20 px-3 py-2 text-sm text-emerald-300">
          {feedback}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}

      {shown.length === 0 ? (
        <p className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 px-4 py-6 text-center text-sm text-zinc-500">
          {filter === "pending" && items.length > 0 ? a.proposalsNoPending : a.proposalsEmpty}
        </p>
      ) : (
        <div className="space-y-4">
          {shown.map((item) => {
            if (item.status === "pending") {
              return (
                <PendingProposalItem
                  key={item.id}
                  proposal={item}
                  onUpdated={handleUpdated}
                  onFeedback={setFeedback}
                />
              );
            }

            const badgeClass =
              item.status === "approved"
                ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-300"
                : "border-red-500/40 bg-red-950/40 text-red-300";
            const badgeText =
              item.status === "approved"
                ? p.statusApproved(item.created_card_number != null ? cardNo(item.created_card_number) : "")
                : p.statusRejected;

            return (
              <article
                key={item.id}
                className="flex flex-wrap items-start gap-4 rounded-2xl border border-zinc-800/80 bg-zinc-950/60 p-4"
              >
                <div className="w-24 shrink-0 sm:w-28">
                  <Card title={item.name} imageUrl={item.image_url} rarity={item.rarity} />
                </div>

                <div className="min-w-0 flex-1 space-y-1.5 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeClass}`}>
                      {badgeText}
                    </span>
                    <span className="font-semibold text-zinc-100">{item.name}</span>
                    <span className="text-xs text-zinc-400">· {t.rarity[item.rarity]}</span>
                  </div>
                  <p className="text-xs text-zinc-400">
                    {a.proposalsBy(item.proposer_username)}
                    {item.reviewed_by_username && ` · ${p.reviewedBy(item.reviewed_by_username)}`}
                    {" · "}
                    <time dateTime={item.reviewed_at ?? item.created_at}>
                      {new Date(item.reviewed_at ?? item.created_at).toLocaleString(t.locale, {
                        dateStyle: "short",
                        timeStyle: "short",
                        timeZone: "Europe/Paris",
                      })}
                    </time>
                  </p>
                  {item.note && (
                    <p className="whitespace-pre-wrap break-words text-xs text-zinc-300">{item.note}</p>
                  )}
                  {item.review_note && (
                    <p className="whitespace-pre-wrap break-words rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200">
                      <span className="font-semibold text-zinc-400">{p.reviewNoteLabel}: </span>
                      {item.review_note}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  disabled={deletingId === item.id}
                  onClick={() => remove(item)}
                  className="shrink-0 rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-1 text-xs font-medium text-red-300 transition-colors hover:border-red-500 hover:bg-red-900/40 disabled:opacity-50"
                >
                  {a.proposalsDelete}
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
