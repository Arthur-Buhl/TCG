"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  changePassword,
  changeUsername,
  deleteAccount,
  sendAdminMessage,
  type DeleteState,
  type MessageState,
  type PasswordState,
  type UsernameState,
} from "@/app/settings/actions";
import { LANGS } from "@/lib/i18n";
import { getVolume, isMuted, setMuted, setVolume, sfxSwish, subscribeMuted, unlockAudio } from "@/lib/sfx";
import { useLang, useT } from "./I18nProvider";

const LANG_NAME = { fr: "Français", en: "English" } as const;
const MAX_MESSAGE_LEN = 1000;

const cardCls = "rounded-2xl border border-zinc-800/90 bg-zinc-950/75 p-5 shadow-lg shadow-black/30 sm:p-6";
const inputCls = "w-full rounded-xl border border-zinc-700/90 bg-zinc-900/90 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none transition-colors focus:border-amber-400";
const btnGoldCls = "inline-flex items-center justify-center rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-300 disabled:opacity-50";

export default function AccountSettings({
  username,
  email,
  isAdmin,
}: {
  username: string;
  email: string;
  isAdmin: boolean;
}) {
  const t = useT();
  const s = t.settings;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800/80 pb-5">
        <div className="space-y-1">
          <Link href="/open" className="inline-block text-xs font-medium text-zinc-400 transition-colors hover:text-amber-300">
            {s.backToGame}
          </Link>
          <h1 className="font-serif text-2xl font-bold tracking-wide text-amber-200 sm:text-3xl">{s.pageTitle}</h1>
          <p className="text-sm text-zinc-400">{s.pageSubtitle}</p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 px-3.5 py-2 text-right">
          <p className="text-sm font-semibold text-zinc-100">{username}</p>
          {email && <p className="text-xs text-zinc-500">{email}</p>}
        </div>
      </header>

      <PreferencesCard />
      <UsernameCard initialUsername={username} />
      <PasswordCard />
      <AdminMessageCard />
      <DangerZoneCard username={username} isAdmin={isAdmin} />
    </div>
  );
}

function SectionTitle({ icon, title, hint, badge }: {
  icon: React.ReactNode;
  title: string;
  hint: string;
  badge?: string;
}) {
  return (
    <div className="mb-4 space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-amber-400/25 bg-amber-400/10 text-amber-300">
            {icon}
          </span>
          <h2 className="text-base font-semibold text-zinc-100">{title}</h2>
        </div>
        {badge && (
          <span className="rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-0.5 text-[11px] text-zinc-400">
            {badge}
          </span>
        )}
      </div>
      <p className="text-xs text-zinc-400">{hint}</p>
    </div>
  );
}

function PreferencesCard() {
  const s = useT().settings;
  const { lang, setLang } = useLang();
  const muted = useSyncExternalStore(subscribeMuted, isMuted, () => false);
  const volume = useSyncExternalStore(subscribeMuted, getVolume, () => 0.7);

  return (
    <section className={cardCls}>
      <SectionTitle
        title={s.prefsTitle}
        hint={s.prefsHint}
        icon={
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
          </svg>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-zinc-200">{s.sound}</span>
            <button
              type="button"
              role="switch"
              aria-checked={!muted}
              aria-label={s.sound}
              onClick={() => { unlockAudio(); setMuted(!muted); }}
              className={`relative h-6 w-11 rounded-full border transition-colors ${muted ? "border-zinc-700 bg-zinc-900" : "border-amber-400/60 bg-amber-400/25"}`}
            >
              <span className={`absolute top-0.5 h-[18px] w-[18px] rounded-full transition-all ${muted ? "left-0.5 bg-zinc-500" : "left-[22px] bg-amber-300"}`} />
            </button>
          </div>
          <label className={`block transition-opacity ${muted ? "opacity-40" : ""}`}>
            <span className="mb-1 flex justify-between text-xs text-zinc-500">
              <span>{s.volume}</span>
              <span className="tabular-nums">{Math.round(volume * 100)} %</span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              disabled={muted}
              onChange={(e) => setVolume(Number(e.target.value))}
              onPointerUp={() => sfxSwish()}
              onKeyUp={() => sfxSwish()}
              className="w-full accent-amber-400"
            />
          </label>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3.5">
          <p className="mb-2 text-sm text-zinc-200">{s.language}</p>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-950 p-1 text-xs">
            {LANGS.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                aria-pressed={lang === l}
                className={`rounded-md py-2 transition-colors ${lang === l ? "bg-zinc-700 font-medium text-white" : "text-zinc-400 hover:text-zinc-200"}`}
              >
                {LANG_NAME[l]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function UsernameCard({ initialUsername }: { initialUsername: string }) {
  const s = useT().settings;
  const [state, action, pending] = useActionState<UsernameState, FormData>(changeUsername, {});
  const [value, setValue] = useState(initialUsername);

  const errorText = state.error === "length" ? s.errUsernameLength
    : state.error === "taken" ? s.errUsernameTaken
      : state.error === "sql" ? s.errUsernameSql
        : state.error === "unknown" ? s.errUnknown(state.raw ?? "?")
          : null;

  return (
    <section className={cardCls}>
      <SectionTitle
        title={s.usernameTitle}
        hint={s.usernameHint}
        icon={
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
        }
      />

      <form action={action} className="space-y-3">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-zinc-400">{s.usernameNew}</span>
          <input
            name="username"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={s.usernamePlaceholder}
            required
            minLength={2}
            maxLength={24}
            autoComplete="username"
            className={inputCls}
          />
        </label>

        {errorText && <p role="alert" className="text-sm text-red-400">{errorText}</p>}
        {state.ok && <p role="status" className="text-sm text-emerald-400">{s.usernameSaved(state.username ?? value)}</p>}

        <button type="submit" disabled={pending || value.trim().length < 2} className={btnGoldCls}>
          {pending ? s.saving : s.usernameSave}
        </button>
      </form>
    </section>
  );
}

function PasswordCard() {
  const s = useT().settings;
  const [state, action, pending] = useActionState<PasswordState, FormData>(changePassword, {});
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  const errorText = state.error === "current" ? s.errPasswordCurrent
    : state.error === "short" ? s.errPasswordShort
      : state.error === "mismatch" ? s.errPasswordMismatch
        : state.error === "same" ? s.errPasswordSame
          : state.error === "unknown" ? s.errUnknown(state.raw ?? "?")
            : null;

  return (
    <section className={cardCls}>
      <SectionTitle
        title={s.passwordTitle}
        hint={s.passwordHint}
        icon={
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        }
      />

      <form ref={formRef} action={action} className="space-y-3">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-zinc-400">{s.passwordCurrent}</span>
          <input
            name="current_password"
            type="password"
            required
            autoComplete="current-password"
            className={inputCls}
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-zinc-400">{s.passwordNew}</span>
            <input
              name="new_password"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              className={inputCls}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-zinc-400">{s.passwordConfirm}</span>
            <input
              name="confirm_password"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              className={inputCls}
            />
          </label>
        </div>

        {errorText && <p role="alert" className="text-sm text-red-400">{errorText}</p>}
        {state.ok && <p role="status" className="text-sm text-emerald-400">{s.passwordSaved}</p>}

        <button type="submit" disabled={pending} className={btnGoldCls}>
          {pending ? s.saving : s.passwordSave}
        </button>
      </form>
    </section>
  );
}

function AdminMessageCard() {
  const s = useT().settings;
  const [state, action, pending] = useActionState<MessageState, FormData>(sendAdminMessage, {});
  const [text, setText] = useState("");
  const lastSentRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (state.ok && state.sentAt && state.sentAt !== lastSentRef.current) {
      lastSentRef.current = state.sentAt;
      setText("");
    }
  }, [state]);

  const errorText = state.error === "length" ? s.errMessageLength
    : state.error === "cooldown" ? s.errMessageCooldown
      : state.error === "sql" ? s.errMessageSql
        : state.error === "unknown" ? s.errUnknown(state.raw ?? "?")
          : null;

  return (
    <section className={cardCls}>
      <SectionTitle
        title={s.messageTitle}
        hint={s.messageHint}
        badge={s.messageOneWayBadge}
        icon={
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        }
      />

      <form action={action} className="space-y-3">
        <div>
          <textarea
            name="content"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={s.messagePlaceholder}
            required
            minLength={3}
            maxLength={MAX_MESSAGE_LEN}
            rows={4}
            className={`${inputCls} resize-y`}
          />
          <p className="mt-1 text-right text-[11px] tabular-nums text-zinc-500">
            {s.messageChars(text.trim().length, MAX_MESSAGE_LEN)}
          </p>
        </div>

        {errorText && <p role="alert" className="text-sm text-red-400">{errorText}</p>}
        {state.ok && <p role="status" className="text-sm text-emerald-400">{s.messageSent}</p>}

        <button type="submit" disabled={pending || text.trim().length < 3} className={btnGoldCls}>
          {pending ? s.sending : s.messageSend}
        </button>
      </form>
    </section>
  );
}

function DangerZoneCard({ username, isAdmin }: { username: string; isAdmin: boolean }) {
  const s = useT().settings;
  const [expanded, setExpanded] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [state, action, pending] = useActionState<DeleteState, FormData>(deleteAccount, {});

  const errorText = state.error === "username" ? s.errDeleteUsername
    : state.error === "password" ? s.errDeletePassword
      : state.error === "last_admin" ? s.errDeleteLastAdmin
        : state.error === "sql" ? s.errDeleteSql
          : state.error === "unknown" ? s.errUnknown(state.raw ?? "?")
            : null;

  return (
    <section className="rounded-2xl border border-red-900/60 bg-red-950/15 p-5 shadow-lg shadow-black/30 sm:p-6">
      <div className="mb-3 space-y-1">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-red-500/30 bg-red-500/10 text-red-400">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </span>
          <h2 className="text-base font-semibold text-red-300">{s.dangerTitle}</h2>
        </div>
        <p className="text-xs text-zinc-400">{s.dangerHint}</p>
        {isAdmin && <p className="text-xs text-amber-300/90">{s.dangerAdminNote}</p>}
      </div>

      {!expanded ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="rounded-xl border border-red-800/80 bg-red-950/40 px-4 py-2 text-sm font-medium text-red-300 transition-colors hover:border-red-500 hover:bg-red-900/50"
        >
          {s.deleteOpen}
        </button>
      ) : (
        <form action={action} className="mt-4 space-y-3 border-t border-red-900/40 pt-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-zinc-300">{s.deleteConfirmLabel(username)}</span>
            <input
              name="confirm_username"
              value={confirmName}
              onChange={(e) => setConfirmName(e.target.value)}
              required
              autoComplete="off"
              className="w-full rounded-xl border border-red-900/70 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-red-400"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-zinc-300">{s.deletePasswordLabel}</span>
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className="w-full rounded-xl border border-red-900/70 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-red-400"
            />
          </label>

          {errorText && <p role="alert" className="text-sm text-red-400">{errorText}</p>}

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => { setExpanded(false); setConfirmName(""); }}
              className="rounded-xl bg-zinc-800 px-4 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-700"
            >
              {s.deleteCancel}
            </button>
            <button
              type="submit"
              disabled={pending || confirmName.trim() !== username.trim()}
              className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-500 disabled:opacity-50"
            >
              {pending ? s.deleting : s.deleteSubmit}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
