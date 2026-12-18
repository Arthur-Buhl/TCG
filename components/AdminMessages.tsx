"use client";

import { useState, useTransition } from "react";
import { invalidateClientRoutes } from "@/app/cache-actions";
import { createClient } from "@/lib/supabase/client";
import type { AdminMessage } from "@/lib/types";
import { useT } from "./I18nProvider";

export default function AdminMessages({ messages: initial }: { messages: AdminMessage[] | null }) {
  const t = useT();
  const a = t.admin;
  const [items, setItems] = useState<AdminMessage[] | null>(initial);
  const [prevInitial, setPrevInitial] = useState(initial);
  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setItems(initial);
  }

  const [filter, setFilter] = useState<"unread" | "all">(() =>
    initial?.some((m) => !m.is_read) ? "unread" : "all",
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (items === null) {
    return (
      <p className="rounded-xl border border-amber-900/60 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">
        {a.messagesSql}
      </p>
    );
  }

  const unreadCount = items.filter((m) => !m.is_read).length;
  const shown = filter === "unread" ? items.filter((m) => !m.is_read) : items;

  function toggleRead(m: AdminMessage) {
    setError(null);
    const next = !m.is_read;
    setItems((cur) => cur?.map((x) => (x.id === m.id ? { ...x, is_read: next } : x)) ?? null);
    start(async () => {
      const { error: err } = await createClient()
        .from("admin_messages")
        .update({ is_read: next })
        .eq("id", m.id);
      if (err) {
        setItems((cur) => cur?.map((x) => (x.id === m.id ? { ...x, is_read: m.is_read } : x)) ?? null);
        setError(a.error(err.message));
        return;
      }
      await invalidateClientRoutes("admin-messages");
    });
  }

  function remove(m: AdminMessage) {
    if (!window.confirm(a.messagesDeleteConfirm)) return;
    setError(null);
    const snapshot = items;
    setItems((cur) => cur?.filter((x) => x.id !== m.id) ?? null);
    start(async () => {
      const { error: err } = await createClient()
        .from("admin_messages")
        .delete()
        .eq("id", m.id);
      if (err) {
        setItems(snapshot);
        setError(a.error(err.message));
        return;
      }
      await invalidateClientRoutes("admin-messages");
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-zinc-100">{a.messagesTitle}</h3>
          <p className="text-xs text-zinc-400">{a.messagesHint}</p>
        </div>

        <div className="inline-flex rounded-xl bg-zinc-900 p-1 text-xs">
          <button
            type="button"
            onClick={() => setFilter("unread")}
            className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
              filter === "unread" ? "bg-zinc-700 text-white" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {a.messagesFilterUnread(unreadCount)}
          </button>
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
              filter === "all" ? "bg-zinc-700 text-white" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {a.messagesFilterAll(items.length)}
          </button>
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

      {shown.length === 0 ? (
        <p className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 px-4 py-6 text-center text-sm text-zinc-500">
          {filter === "unread" && items.length > 0 ? a.messagesNoUnread : a.messagesEmpty}
        </p>
      ) : (
        <ul className="space-y-3">
          {shown.map((m) => (
            <li
              key={m.id}
              className={`rounded-2xl border p-4 transition-colors ${
                m.is_read
                  ? "border-zinc-800/80 bg-zinc-950/60"
                  : "border-amber-400/35 bg-amber-950/15"
              }`}
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {!m.is_read && (
                    <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-950">
                      {a.messagesUnreadBadge}
                    </span>
                  )}
                  <span className="text-sm font-semibold text-zinc-100">{m.sender_username}</span>
                </div>
                <time className="text-xs text-zinc-500" dateTime={m.created_at}>
                  {new Date(m.created_at).toLocaleString(t.locale, {
                    dateStyle: "short",
                    timeStyle: "short",
                    timeZone: "Europe/Paris",
                  })}
                </time>
              </div>

              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-200">
                {m.content}
              </p>

              <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-zinc-800/60 pt-2.5 text-xs">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => toggleRead(m)}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1 font-medium text-zinc-200 transition-colors hover:border-amber-400/50 hover:text-amber-300 disabled:opacity-50"
                >
                  {m.is_read ? a.messagesMarkUnread : a.messagesMarkRead}
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => remove(m)}
                  className="rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-1 font-medium text-red-300 transition-colors hover:border-red-500 hover:bg-red-900/40 disabled:opacity-50"
                >
                  {a.messagesDelete}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
