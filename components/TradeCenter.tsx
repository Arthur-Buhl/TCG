"use client";

import { useCallback, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cardNo, type Card as CardT, type Rarity } from "@/lib/types";
import {
  cancelListing, cancelTrade, listCard, offerOnListing, proposeTrade, respondTrade, type TradeResult,
} from "@/app/trades/actions";
import { sortCards, type SortKey } from "@/lib/sortCards";
import Card from "./Card";
import SortSelect from "./SortSelect";
import CardInspector from "./CardInspector";
import { useT } from "./I18nProvider";

type Entry = { card: CardT; spare: number };
type Other = Entry & { user_id: string; username: string; owned: boolean };
type Offer = { id: string; username: string; created_at: string; expires_at: string; give: CardT; want: CardT; listing_id?: string | null };
type Listing = { id: string; user_id: string; username: string; card: CardT; created_at: string; owned: boolean; offered: boolean };
type MyListing = { id: string; card: CardT; created_at: string; offers: number };
export type TradeOverview = {
  is_admin: boolean;
  next_trade_at: string | null;
  mine: Entry[];
  others: Other[];
  /** Absents tant que trades_market.sql n'a pas été exécuté. */
  market?: Listing[];
  my_listings?: MyListing[];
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

const tile = (on: boolean) => `rounded-xl p-1.5 text-left transition ${on ? "bg-amber-400/15 ring-2 ring-amber-400" : "hover:bg-zinc-900"}`;
const gridCls = "grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-6";
const btnMain = "rounded-lg bg-amber-400 px-4 py-2 text-sm font-bold text-zinc-950 hover:bg-amber-300 disabled:opacity-50";
const btnGhost = "rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:border-zinc-500 disabled:opacity-50";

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

/** Barre de confirmation collée en bas de l'écran. */
function ConfirmBar({ text, pending, onCancel, onSend }: { text: string; pending: boolean; onCancel: () => void; onSend: () => void }) {
  const tr = useT().trades;
  return (
    <div className="sticky bottom-3 z-10 mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-amber-900/70 bg-zinc-950/95 p-3 shadow-xl backdrop-blur">
      <p className="w-full text-sm sm:w-auto sm:min-w-0 sm:flex-1">{text}</p>
      <div className="flex w-full gap-2 sm:w-auto">
        <button type="button" disabled={pending} onClick={onCancel} className={`flex-1 ${btnGhost} px-3`}>{tr.back}</button>
        <button type="button" disabled={pending} onClick={onSend} className={`flex-[2] ${btnMain}`}>
          {pending ? tr.sending : tr.send}
        </button>
      </div>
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
  // Nouvel échange : mon doublon, puis soit le doublon d'un joueur, soit « au marché » (2 appuis)
  const [giveId, setGiveId] = useState<string | null>(null);
  const [pick, setPick] = useState<{ user: string; card: string } | null>(null);
  const [armList, setArmList] = useState(false);
  // Marché : l'annonce choisie, puis la carte que je donne en échange
  const [listingId, setListingId] = useState<string | null>(null);
  const [offerGive, setOfferGive] = useState<string | null>(null);
  const [inspect, setInspect] = useState<CardT | null>(null);
  // Tri des grilles et filtre par joueur (marché + doublons des autres)
  const [sort, setSort] = useState<SortKey>("number");
  const [player, setPlayer] = useState("");
  const [rarity, setRarity] = useState<Rarity | "">("");
  const byRarity = (c: CardT) => !rarity || c.rarity === rarity;
  const closeInspect = useCallback(() => setInspect(null), []);

  const marketAll = data.market ?? [];
  const market = sortCards(marketAll.filter((l) => (!player || l.user_id === player) && byRarity(l.card)), sort, (l) => l.card);
  const mine = sortCards(data.mine.filter((e) => byRarity(e.card)), sort, (e) => e.card, (e) => e.spare);
  const players = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of [...data.others, ...(data.market ?? [])]) m.set(o.user_id, o.username);
    return [...m].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [data.others, data.market]);
  const myListings = data.my_listings ?? [];
  const marketOn = data.market !== undefined;

  const left = (iso: string) => {
    if (now === null) return "…"; // avant l'hydratation : pas d'heure côté serveur
    const ms = Math.max(0, Date.parse(iso) - now);
    const min = Math.ceil(ms / 60_000);
    return tr.hours(Math.floor(min / 60), min % 60);
  };

  const give = data.mine.find((e) => e.card.id === giveId) ?? null;
  const alreadyListed = !!give && myListings.some((l) => l.card.id === give.card.id);
  const matches = useMemo(() => {
    if (!give) return [];
    const list = data.others.filter((o) => o.card.rarity === give.card.rarity && o.card.id !== give.card.id && (!player || o.user_id === player));
    // Trié selon le menu, puis les cartes qui te manquent d'abord (tri stable)
    return sortCards(list, sort, (o) => o.card, (o) => o.spare).sort((a, b) => Number(a.owned) - Number(b.owned));
  }, [data.others, give, player, sort]);
  const target = matches.find((o) => o.user_id === pick?.user && o.card.id === pick?.card) ?? null;

  const listing = market.find((l) => l.id === listingId) ?? null;
  const offerChoices = listing ? mine.filter((e) => e.card.rarity === listing.card.rarity && e.card.id !== listing.card.id) : [];
  const offerCard = offerChoices.find((e) => e.card.id === offerGive) ?? null;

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

      {/* Trier les cartes et ne voir qu'un joueur */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <SortSelect value={sort} onChange={setSort} rarity={rarity} onRarity={(r) => { setRarity(r); setGiveId(null); setPick(null); setListingId(null); setOfferGive(null); }}
          count={mine.length + market.length} />
        <label className="flex items-center gap-2 text-sm text-zinc-400">
          {tr.player}
          <select value={player} onChange={(e) => { setPlayer(e.target.value); setPick(null); setListingId(null); setOfferGive(null); }}
            className="max-w-[12rem] rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-200">
            <option value="">{tr.allPlayers}</option>
            {players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      </div>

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
                <p className="mb-3 text-sm">
                  <b>{tr.offersYou(o.username)}</b>
                  {o.listing_id && <span className="ml-2 rounded-full border border-amber-700 px-2 py-0.5 text-[10px] uppercase tracking-wider text-amber-300">{tr.onListing}</span>}
                  <span className="text-zinc-500"> · {tr.expiresIn(left(o.expires_at))}</span>
                </p>
                <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                  <MiniCard card={o.give} caption={o.give.name} onInspect={setInspect} />
                  <span className="text-xs uppercase tracking-widest text-zinc-500">{tr.against}</span>
                  <MiniCard card={o.want} caption={`${tr.yourCard} · ${cardNo(o.want.card_number)}`} onInspect={setInspect} />
                  <div className="flex w-full gap-2 sm:ml-auto sm:w-auto sm:flex-col">
                    <button type="button" disabled={pending} onClick={() => run(() => respondTrade(o.id, true), tr.accepted)}
                      className={`flex-1 ${btnMain}`}>
                      {tr.accept}
                    </button>
                    <button type="button" disabled={pending} onClick={() => run(() => respondTrade(o.id, false), tr.refused)}
                      className={`flex-1 ${btnGhost}`}>
                      {tr.refuse}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Marché : les doublons que les autres proposent à tout le monde */}
      {marketOn && (
        <section>
          <h2 className="mb-1 text-lg font-semibold">{tr.market}</h2>
          <p className="mb-3 text-sm text-zinc-400">{tr.marketHint}</p>
          {market.length === 0 ? <p className="text-sm text-zinc-500">{player ? tr.nothingFromPlayer : tr.marketEmpty}</p> : (
            <div className={gridCls}>
              {market.map((l) => {
                const on = l.id === listingId;
                return (
                  <button key={l.id} type="button" aria-pressed={on}
                    onClick={() => { setListingId(on ? null : l.id); setOfferGive(null); setMsg(null); }}
                    className={tile(on)}>
                    <Card title={l.card.name} imageUrl={l.card.image_url} rarity={l.card.rarity} />
                    <span className="mt-1 block truncate text-[11px] font-semibold text-zinc-200 sm:text-xs">{l.username}</span>
                    <span className={`block text-[10px] sm:text-[11px] ${l.offered ? "text-amber-300" : l.owned ? "text-zinc-500" : "text-emerald-400"}`}>
                      {l.offered ? tr.offerSent : l.owned ? tr.owned : tr.missing}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {listing && (
            <>
              <h3 className="mb-3 mt-6 text-sm text-zinc-400">{tr.pickYourCard(t.rarity[listing.card.rarity], listing.username)}</h3>
              {offerChoices.length === 0 ? <p className="text-sm text-zinc-500">{tr.noSameRarity}</p> : (
                <div className={gridCls}>
                  {offerChoices.map((e) => {
                    const on = e.card.id === offerGive;
                    return (
                      <button key={e.card.id} type="button" aria-pressed={on} onClick={() => setOfferGive(on ? null : e.card.id)} className={tile(on)}>
                        <Card title={e.card.name} imageUrl={e.card.image_url} rarity={e.card.rarity} />
                        <span className="mt-1 block text-right text-[11px] font-bold text-amber-400 sm:text-xs">{tr.spare(e.spare)}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              {offerCard && (
                <ConfirmBar text={tr.confirm(offerCard.card.name, listing.card.name, listing.username)} pending={pending}
                  onCancel={() => setOfferGive(null)}
                  onSend={() => run(() => offerOnListing(listing.id, offerCard.card.id), tr.sent, () => { setListingId(null); setOfferGive(null); })} />
              )}
            </>
          )}
        </section>
      )}

      {/* Nouvel échange */}
      <section>
        <h2 className="mb-1 text-lg font-semibold">{tr.newTrade}</h2>
        <h3 className="mb-3 text-sm text-zinc-400">{tr.step1}</h3>
        {data.mine.length === 0 ? <p className="text-sm text-zinc-500">{tr.noDuplicates}</p> : (
          <div className={gridCls}>
            {mine.map((e) => {
              const on = e.card.id === giveId;
              return (
                <button key={e.card.id} type="button" aria-pressed={on}
                  onClick={() => { setGiveId(on ? null : e.card.id); setPick(null); setArmList(false); setMsg(null); }}
                  className={tile(on)}>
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

        {give && marketOn && (
          <div className="mt-5 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 sm:p-4">
            <p className="mb-3 text-sm text-zinc-300">{tr.listHint}</p>
            {alreadyListed ? <p className="text-sm text-amber-300">{tr.alreadyListed}</p> : (
              // Premier appui : la carte est « armée » ; deuxième appui : elle part au marché
              <button type="button" disabled={pending}
                onClick={() => armList
                  ? run(() => listCard(give.card.id), tr.listed, () => { setArmList(false); setGiveId(null); })
                  : setArmList(true)}
                className={`w-full sm:w-auto ${armList ? "bg-emerald-400 hover:bg-emerald-300" : "bg-amber-400 hover:bg-amber-300"} rounded-lg px-4 py-2 text-sm font-bold text-zinc-950 transition-colors disabled:opacity-50`}>
                {pending && armList ? tr.sending : armList ? tr.listConfirm(give.card.name) : tr.listButton}
              </button>
            )}
          </div>
        )}

        {give && (
          <>
            <h3 className="mb-3 mt-6 text-sm text-zinc-400">{tr.step2(t.rarity[give.card.rarity])}</h3>
            {matches.length === 0 ? <p className="text-sm text-zinc-500">{player ? tr.nothingFromPlayer : tr.noMatch}</p> : (
              <div className={gridCls}>
                {matches.map((o) => {
                  const on = o.user_id === pick?.user && o.card.id === pick?.card;
                  return (
                    <button key={`${o.user_id}-${o.card.id}`} type="button" aria-pressed={on}
                      onClick={() => setPick(on ? null : { user: o.user_id, card: o.card.id })}
                      className={tile(on)}>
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
          <ConfirmBar text={tr.confirm(give.card.name, target.card.name, target.username)} pending={pending}
            onCancel={() => setPick(null)}
            onSend={() => run(() => proposeTrade(target.user_id, give.card.id, target.card.id), tr.sent, () => { setPick(null); setGiveId(null); })} />
        )}
      </section>

      {/* Mes propositions : mes annonces au marché + mes offres envoyées */}
      <section>
        <h2 className="mb-3 text-lg font-semibold">{tr.outgoing}</h2>
        {data.outgoing.length === 0 && myListings.length === 0 ? <p className="text-sm text-zinc-500">{tr.noOutgoing}</p> : (
          <ul className="space-y-3">
            {myListings.map((l) => (
              <li key={l.id} className="rounded-xl border border-amber-900/50 bg-zinc-900/50 p-3 sm:p-4">
                <p className="mb-3 text-sm">
                  <b>{tr.myListing}</b> <span className="text-zinc-500">· {tr.offersCount(l.offers)}</span>
                </p>
                <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                  <MiniCard card={l.card} caption={l.card.name} onInspect={setInspect} />
                  <p className="min-w-0 flex-1 text-xs text-zinc-500">{tr.myListingHint}</p>
                  <button type="button" disabled={pending} onClick={() => run(() => cancelListing(l.id), tr.unlisted)}
                    className={`w-full sm:w-auto ${btnGhost}`}>
                    {tr.unlist}
                  </button>
                </div>
              </li>
            ))}
            {data.outgoing.map((o) => (
              <li key={o.id} className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 sm:p-4">
                <p className="mb-3 text-sm">
                  <b>{tr.youOffer(o.username)}</b>
                  {o.listing_id && <span className="ml-2 rounded-full border border-amber-700 px-2 py-0.5 text-[10px] uppercase tracking-wider text-amber-300">{tr.onListing}</span>}
                  <span className="text-zinc-500"> · {tr.expiresIn(left(o.expires_at))}</span>
                </p>
                <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                  <MiniCard card={o.give} caption={`${tr.yourCard} · ${cardNo(o.give.card_number)}`} onInspect={setInspect} />
                  <span className="text-xs uppercase tracking-widest text-zinc-500">{tr.against}</span>
                  <MiniCard card={o.want} caption={o.want.name} onInspect={setInspect} />
                  <button type="button" disabled={pending} onClick={() => run(() => cancelTrade(o.id), tr.cancelled)}
                    className={`w-full sm:ml-auto sm:w-auto ${btnGhost}`}>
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
