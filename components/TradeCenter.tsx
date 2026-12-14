"use client";

import { useCallback, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cardNo, type Card as CardT } from "@/lib/types";
import { cancelTrade, proposeTrade, respondTrade, type TradeResult } from "@/app/trades/actions";
import Card from "./Card";
import CardInspector from "./CardInspector";
import { useT } from "./I18nProvider";

type Entry = { card: CardT; spare: number };
type Other = Entry & { user_id: string; username: string; owned: boolean };
type Offer = { id: string; username: string; created_at: string; expires_at: string; give: CardT; want: CardT };
export type TradeOverview = {
  is_admin: boolean;
  next_trade_at: string | null;
  mine: Entry[];
  others: Other[];
  incoming: Offer[];
  outgoing: Offer[];
};

// Heure courante arrondie à 30 s : suffit pour les comptes à rebours, et rien côté serveur (pas d'écart à l'hydratation).
const subscribeClock = (cb: () => void) => {
  const id = setInterval(cb, 30_000);
  return () => clearInterval(id);
};
const clockSnapshot = () => Math.floor(Date.now() / 30_000) * 30_000;
const useNow = () => useSyncExternalStore(subscribeClock, clockSnapshot, () => null);

/** Petite carte cliquable (inspection) avec une légende dessous. */
function MiniCard({ card, caption, onInspect }: { card: CardT; caption?: React.ReactNode; onInspect: (c: CardT) => void }) {
  const t = useT();
  return (
    <div className="w-20 shrink-0 sm:w-28">
      <button type="button" onClick={() => onInspect(card)} aria-label={t.collection.inspect(card.name)}
        className="block w-full transition-transform hover:-translate-y-0.5">
        <Card title={card.name} imageUrl={card.image_url} rarity={card.rarity} />
      </button>
      <p className="mt-1 truncate text-center text-[11px] text-zinc-400 sm:text-xs">{caption ?? cardNo(card.card_number)}</p>
    </div>
  );
}

export default function TradeCenter({ data }: { data: TradeOverview }) {
  const t = useT();
  const tr = t.trades;
  const router = useRouter();
  const now = useNow();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [giveId, setGiveId] = useState<string | null>(null);
  const [pick, setPick] = useState<{ user: string; card: string } | null>(null);
  const [inspect, setInspect] = useState<CardT | null>(null);
  const closeInspect = useCallback(() => setInspect(null), []);

  const left = (iso: string) => {
    if (now === null) return "…"; // avant l'hydratation : pas d'heure côté serveur
    const ms = Math.max(0, Date.parse(iso) - now);
    const min = Math.ceil(ms / 60_000);
    return tr.hours(Math.floor(min / 60), min % 60);
  };

  const give = data.mine.find((e) => e.card.id === giveId) ?? null;
  const matches = useMemo(() => {
    if (!give) return [];
    return data.others
      .filter((o) => o.card.rarity === give.card.rarity && o.card.id !== give.card.id)
      // Les cartes qui te manquent d'abord
      .sort((a, b) => Number(a.owned) - Number(b.owned) || a.card.card_number - b.card.card_number);
  }, [data.others, give]);
  const target = matches.find((o) => o.user_id === pick?.user && o.card.id === pick?.card) ?? null;

  const errorText = (r: TradeResult) => {
    if (r.error === "TRADE_COOLDOWN") {
      const time = r.until ? left(r.until) : "?";
      return r.who === "them" ? tr.err.TRADE_COOLDOWN_them(time) : tr.err.TRADE_COOLDOWN_me(time);
    }
    if (r.error === "sql") return tr.err.sql;
    const known = tr.err[r.error as keyof typeof tr.err];
    return typeof known === "string" ? known : tr.err.unknown(r.raw ?? r.error ?? "?");
  };

  const run = (action: () => Promise<TradeResult>, okText: string, after?: () => void) => {
    setMsg(null);
    start(async () => {
      const r = await action();
      setMsg(r.ok ? { ok: true, text: okText } : { ok: false, text: errorText(r) });
      if (r.ok) after?.();
      router.refresh();
    });
  };

  const cooldown = !data.is_admin && data.next_trade_at && (now === null || Date.parse(data.next_trade_at) > now);

  return (
    <div className="space-y-10">
      <p className={`rounded-xl border px-4 py-3 text-sm ${
        data.is_admin ? "border-sky-900 bg-sky-950/30 text-sky-200"
          : cooldown ? "border-zinc-800 bg-zinc-900/60 text-zinc-300" : "border-amber-900/70 bg-amber-950/20 text-amber-200"
      }`}>
        {data.is_admin ? tr.adminPool : cooldown && data.next_trade_at ? tr.cooldown(left(data.next_trade_at)) : tr.ready}
      </p>

      {msg && (
        <p role="status" className={`text-sm ${msg.ok ? "text-emerald-400" : "text-red-400"}`}>{msg.text}</p>
      )}

      {/* Propositions reçues */}
      <section>
        <h2 className="mb-3 text-lg font-semibold">
          {tr.incoming}
          {data.incoming.length > 0 && <span className="ml-2 rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-zinc-950">{data.incoming.length}</span>}
        </h2>
        {data.incoming.length === 0 ? <p className="text-sm text-zinc-500">{tr.noIncoming}</p> : (
          <ul className="space-y-3">
            {data.incoming.map((o) => (
              <li key={o.id} className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 sm:p-4">
                <p className="mb-3 text-sm"><b>{tr.offersYou(o.username)}</b> <span className="text-zinc-500">· {tr.expiresIn(left(o.expires_at))}</span></p>
                <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                  <MiniCard card={o.give} caption={o.give.name} onInspect={setInspect} />
                  <span className="text-xs uppercase tracking-widest text-zinc-500">{tr.against}</span>
                  <MiniCard card={o.want} caption={`${tr.yourCard} · ${cardNo(o.want.card_number)}`} onInspect={setInspect} />
                  <div className="flex w-full gap-2 sm:ml-auto sm:w-auto sm:flex-col">
                    <button type="button" disabled={pending} onClick={() => run(() => respondTrade(o.id, true), tr.accepted)}
                      className="flex-1 rounded-lg bg-amber-400 px-4 py-2 text-sm font-bold text-zinc-950 hover:bg-amber-300 disabled:opacity-50">
                      {tr.accept}
                    </button>
                    <button type="button" disabled={pending} onClick={() => run(() => respondTrade(o.id, false), tr.refused)}
                      className="flex-1 rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:border-zinc-500 disabled:opacity-50">
                      {tr.refuse}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Nouvel échange */}
      <section>
        <h2 className="mb-1 text-lg font-semibold">{tr.newTrade}</h2>
        <h3 className="mb-3 text-sm text-zinc-400">{tr.step1}</h3>
        {data.mine.length === 0 ? <p className="text-sm text-zinc-500">{tr.noDuplicates}</p> : (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-6">
            {data.mine.map((e) => {
              const on = e.card.id === giveId;
              return (
                <button key={e.card.id} type="button" aria-pressed={on}
                  onClick={() => { setGiveId(on ? null : e.card.id); setPick(null); setMsg(null); }}
                  className={`rounded-xl p-1.5 text-left transition ${on ? "bg-amber-400/15 ring-2 ring-amber-400" : "hover:bg-zinc-900"}`}>
                  <Card title={e.card.name} imageUrl={e.card.image_url} rarity={e.card.rarity} />
                  <span className="mt-1 flex justify-between gap-1 text-[11px] text-zinc-400 sm:text-xs">
                    <span className="truncate">{t.rarity[e.card.rarity]}</span>
                    <span className="shrink-0 font-bold text-amber-400">{tr.spare(e.spare)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {give && (
          <>
            <h3 className="mb-3 mt-6 text-sm text-zinc-400">{tr.step2(t.rarity[give.card.rarity])}</h3>
            {matches.length === 0 ? <p className="text-sm text-zinc-500">{tr.noMatch}</p> : (
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-6">
                {matches.map((o) => {
                  const on = o.user_id === pick?.user && o.card.id === pick?.card;
                  return (
                    <button key={`${o.user_id}-${o.card.id}`} type="button" aria-pressed={on}
                      onClick={() => setPick(on ? null : { user: o.user_id, card: o.card.id })}
                      className={`rounded-xl p-1.5 text-left transition ${on ? "bg-amber-400/15 ring-2 ring-amber-400" : "hover:bg-zinc-900"}`}>
                      <Card title={o.card.name} imageUrl={o.card.image_url} rarity={o.card.rarity} />
                      <span className="mt-1 block truncate text-[11px] font-semibold text-zinc-200 sm:text-xs">{o.username}</span>
                      <span className={`block text-[10px] sm:text-[11px] ${o.owned ? "text-zinc-500" : "text-emerald-400"}`}>
                        {o.owned ? tr.owned : tr.missing}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        {give && target && (
          <div className="sticky bottom-3 z-10 mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-amber-900/70 bg-zinc-950/95 p-3 shadow-xl backdrop-blur">
            <p className="w-full text-sm sm:w-auto sm:min-w-0 sm:flex-1">{tr.confirm(give.card.name, target.card.name, target.username)}</p>
            <div className="flex w-full gap-2 sm:w-auto">
              <button type="button" disabled={pending} onClick={() => setPick(null)}
                className="flex-1 rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 hover:border-zinc-500 disabled:opacity-50">
                {tr.back}
              </button>
              <button type="button" disabled={pending}
                onClick={() => run(() => proposeTrade(target.user_id, give.card.id, target.card.id), tr.sent, () => { setPick(null); setGiveId(null); })}
                className="flex-[2] rounded-lg bg-amber-400 px-4 py-2 text-sm font-bold text-zinc-950 hover:bg-amber-300 disabled:opacity-50">
                {pending ? tr.sending : tr.send}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Mes propositions */}
      <section>
        <h2 className="mb-3 text-lg font-semibold">{tr.outgoing}</h2>
        {data.outgoing.length === 0 ? <p className="text-sm text-zinc-500">{tr.noOutgoing}</p> : (
          <ul className="space-y-3">
            {data.outgoing.map((o) => (
              <li key={o.id} className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 sm:p-4">
                <p className="mb-3 text-sm"><b>{tr.youOffer(o.username)}</b> <span className="text-zinc-500">· {tr.expiresIn(left(o.expires_at))}</span></p>
                <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                  <MiniCard card={o.give} caption={`${tr.yourCard} · ${cardNo(o.give.card_number)}`} onInspect={setInspect} />
                  <span className="text-xs uppercase tracking-widest text-zinc-500">{tr.against}</span>
                  <MiniCard card={o.want} caption={o.want.name} onInspect={setInspect} />
                  <button type="button" disabled={pending} onClick={() => run(() => cancelTrade(o.id), tr.cancelled)}
                    className="w-full rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:border-zinc-500 disabled:opacity-50 sm:ml-auto sm:w-auto">
                    {tr.cancel}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {inspect && <CardInspector key={inspect.id} card={inspect} onClose={closeInspect} />}
    </div>
  );
}
