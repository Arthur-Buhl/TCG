"use client";

import { useCallback, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BOOSTER_COIN_PRICE, cardNo, PUBLIC_RARITIES, RARITIES, type Card as CardT, type Rarity, type RouletteTier } from "@/lib/types";
import {
  buyBoosters, cancelListing, cancelPrivateTrade, cancelTrade, counterPrivateTrade,
  createPrivateTrade, listCard, offerOnListing, respondPrivateTrade, respondTrade, type TradeResult,
} from "@/app/trades/actions";
import { dbTime } from "@/lib/dbTime";
import { sortCards, type SortKey } from "@/lib/sortCards";
import Card from "./Card";
import SortSelect from "./SortSelect";
import CardInspector from "./CardInspector";
import CoinIcon from "./CoinIcon";
import Roulette from "./Roulette";
import { useT } from "./I18nProvider";

type Entry = { card: CardT; spare: number };
type Player = { id: string; username: string };
type Offer = { id: string; username: string; created_at: string; expires_at: string; give: CardT; want: CardT; listing_id?: string | null };
type Listing = { id: string; user_id: string; username: string; card: CardT; created_at: string; expires_at?: string; owned: boolean; offered: boolean };
type MyListing = { id: string; card: CardT; created_at: string; expires_at?: string; offers: number };
type PrivateTrade = {
  id: string;
  role: "sender" | "recipient";
  other_username: string;
  status: "awaiting_counter" | "awaiting_confirm";
  give: CardT;
  want: CardT | null;
  created_at: string;
  expires_at: string;
};

export type TradeOverview = {
  is_admin: boolean;
  next_trade_at: string | null;
  mine: Entry[];
  players?: Player[];
  market?: Listing[];
  my_listings?: MyListing[];
  incoming: Offer[];
  outgoing: Offer[];
  private_trades?: PrivateTrade[];
};

type Tab = "public" | "private" | "market";

// Heure courante arrondie à 30 s : suffit pour les comptes à rebours, et rien côté serveur (pas d'écart à l'hydratation).
const subscribeClock = (cb: () => void) => {
  const id = setInterval(cb, 30_000);
  return () => clearInterval(id);
};
const clockSnapshot = () => Math.floor(Date.now() / 30_000) * 30_000;
const useNow = () => useSyncExternalStore(subscribeClock, clockSnapshot, () => null);

const tile = (on: boolean) => `rounded-xl p-1.5 text-left transition ${on ? "bg-amber-400/15 ring-2 ring-amber-400" : "hover:bg-zinc-900"}`;
const gridCls = "grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-6";
const btnMain = "btn-main";
const btnGhost = "btn-ghost";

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

export default function TradeCenter({
  data,
  coins = 0,
  bonusPacks = 0,
  coinsEnabled = true,
  roulette,
}: {
  data: TradeOverview;
  coins?: number;
  bonusPacks?: number;
  coinsEnabled?: boolean;
  /** Paliers de la roulette, ou message à afficher si elle est indisponible. */
  roulette: RouletteTier[] | string;
}) {
  const t = useT();
  const tr = t.trades;
  const router = useRouter();
  const now = useNow();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [inspect, setInspect] = useState<CardT | null>(null);
  const closeInspect = useCallback(() => setInspect(null), []);

  // État Market (coins & achat de boosters)
  const [coinBalance, setCoinBalance] = useState(coins);
  const [prevCoins, setPrevCoins] = useState(coins);
  if (prevCoins !== coins) {
    setPrevCoins(coins);
    setCoinBalance(coins);
  }
  const [bonusCount, setBonusCount] = useState(bonusPacks);
  const [prevBonusPacks, setPrevBonusPacks] = useState(bonusPacks);
  if (prevBonusPacks !== bonusPacks) {
    setPrevBonusPacks(bonusPacks);
    setBonusCount(bonusPacks);
  }
  const [buyQty, setBuyQty] = useState<number | "">(1); // "" pendant la saisie
  const [boughtOk, setBoughtOk] = useState(false);
  const [marketView, setMarketView] = useState<"shop" | "roulette">("shop");

  // Onglets : Marché public (24 h) vs Échange privé (recherche par pseudo)
  const privateTrades = useMemo(() => data.private_trades ?? [], [data.private_trades]);
  const privateActionCount = privateTrades.filter(
    (pt) => (pt.role === "recipient" && pt.status === "awaiting_counter") || (pt.role === "sender" && pt.status === "awaiting_confirm"),
  ).length;
  const publicActionCount = data.incoming.length;

  const [tab, setTab] = useState<Tab>(() => (privateActionCount > 0 && publicActionCount === 0 ? "private" : "public"));

  // État Marché public
  const [sort, setSort] = useState<SortKey>("number");
  const [reversed, setReversed] = useState(false);
  const [rarity, setRarity] = useState<Rarity | "">("");
  const [publishCardId, setPublishCardId] = useState<string | null>(null);
  const [armList, setArmList] = useState(false);
  const [listingId, setListingId] = useState<string | null>(null);
  const [offerGive, setOfferGive] = useState<string | null>(null);

  // État Échange privé
  const [query, setQuery] = useState("");
  const [pickedPlayer, setPickedPlayer] = useState<Player | null>(null);
  const [privateGiveId, setPrivateGiveId] = useState<string | null>(null);
  const [counterTradeId, setCounterTradeId] = useState<string | null>(null);
  const [counterCardId, setCounterCardId] = useState<string | null>(null);

  const byRarity = (c: CardT) => !rarity || c.rarity === rarity;
  const market = sortCards((data.market ?? []).filter((l) => byRarity(l.card)), sort, (l) => l.card, undefined, reversed);
  const mineFiltered = sortCards(data.mine.filter((e) => byRarity(e.card)), sort, (e) => e.card, (e) => e.spare, reversed);
  const myListings = data.my_listings ?? [];
  const players = useMemo(() => data.players ?? [], [data.players]);
  const hasSecret =
    data.is_admin ||
    data.mine.some((e) => e.card.rarity === "unique") ||
    (data.market ?? []).some((l) => l.card.rarity === "unique");

  const filteredPlayers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return players.slice(0, 12);
    return players.filter((p) => p.username.toLowerCase().includes(q)).slice(0, 12);
  }, [players, query]);

  const left = (iso: string) => {
    if (now === null) return "…";
    const ms = Math.max(0, dbTime(iso) - now);
    const min = Math.ceil(ms / 60_000);
    return tr.hours(Math.floor(min / 60), min % 60);
  };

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
      const r = await action().catch(() => null);
      if (!r) return setMsg({ ok: false, text: t.collection.networkError });
      setMsg(r.ok ? { ok: true, text: okText } : { ok: false, text: errorText(r) });
      if (r.ok) after?.();
      else router.refresh();
    });
  };

  const cooldown = !data.is_admin && data.next_trade_at && (now === null || dbTime(data.next_trade_at) > now);

  // Sélections Marché public
  const publishCard = data.mine.find((e) => e.card.id === publishCardId) ?? null;
  const alreadyListed = !!publishCard && myListings.some((l) => l.card.id === publishCard.card.id);
  const listing = market.find((l) => l.id === listingId) ?? null;
  const offerChoices = listing ? data.mine.filter((e) => e.card.rarity === listing.card.rarity && e.card.id !== listing.card.id) : [];
  const offerCard = offerChoices.find((e) => e.card.id === offerGive) ?? null;

  // Sélections Échange privé
  const privateGive = data.mine.find((e) => e.card.id === privateGiveId) ?? null;
  const privateActions = privateTrades.filter(
    (pt) => (pt.role === "recipient" && pt.status === "awaiting_counter") || (pt.role === "sender" && pt.status === "awaiting_confirm"),
  );
  const privateWaiting = privateTrades.filter(
    (pt) => (pt.role === "sender" && pt.status === "awaiting_counter") || (pt.role === "recipient" && pt.status === "awaiting_confirm"),
  );

  return (
    <div className="space-y-8">
      {cooldown && data.next_trade_at && (
        <p className="rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3 text-sm text-zinc-300">
          {tr.cooldown(left(data.next_trade_at))}
        </p>
      )}

      {/* Navigation entre les 3 modes d'échange / boutique */}
      <div className="tabs">
        {([
          ["public", tr.tabPublic, publicActionCount],
          ["private", tr.tabPrivate, privateActionCount],
          ["market", tr.tabMarket, 0],
        ] as const).map(([k, label, count]) => (
          <button key={k} type="button" aria-pressed={tab === k} className="tab gap-1 px-1 text-xs sm:gap-2 sm:px-3 sm:text-sm"
            onClick={() => { setTab(k); setMsg(null); setBoughtOk(false); }}>
            <span className="truncate">{label}</span>
            {count > 0 && <span className="count">{count}</span>}
          </button>
        ))}
      </div>

      {msg && (
        // Collé sous la barre du haut : on agit souvent bien plus bas dans la page
        <div role="status" className={`sticky top-16 z-10 flex items-center gap-3 rounded-xl border bg-zinc-950 py-1 pl-4 pr-1 text-sm shadow-xl ${msg.ok ? "border-emerald-800 text-emerald-300" : "border-red-900 text-red-300"}`}>
          <p className="min-w-0 flex-1 py-2">{msg.text}</p>
          <button type="button" onClick={() => setMsg(null)} aria-label={t.collection.close} className="grid h-11 w-11 shrink-0 place-items-center text-zinc-400 hover:text-zinc-100">✕</button>
        </div>
      )}

      {/* ====================================================================
          PAGE 1 : MARCHÉ PUBLIC (24 h max)
          ==================================================================== */}
      {tab === "public" && (
        <div className="space-y-10">
          {/* Offres reçues sur mes annonces publiques */}
          {data.incoming.length > 0 && (
            <section>
              <h2 className="mb-3 text-xl font-semibold">
                {tr.incoming}
                <span className="count ml-2 inline-block align-middle">{data.incoming.length}</span>
              </h2>
              <ul className="space-y-3">
                {data.incoming.map((o) => (
                  <li key={o.id} className="rounded-xl border border-amber-900/50 bg-zinc-900/50 p-3 sm:p-4">
                    <p className="mb-3 text-sm">
                      <b>{tr.offersYou(o.username)}</b>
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
            </section>
          )}

          {/* Tri & filtre rareté */}
          <SortSelect
            value={sort}
            onChange={(k) => { setSort(k); setReversed(false); }}
            reversed={reversed}
            onToggleDir={() => setReversed((r) => !r)}
            rarity={rarity}
            onRarity={(r) => { setRarity(r); setListingId(null); setOfferGive(null); setPublishCardId(null); setArmList(false); }}
            rarities={hasSecret ? RARITIES : PUBLIC_RARITIES}
            count={market.length}
          />

          {/* Annonces des autres joueurs */}
          <section>
            {market.length === 0 ? (
              <p className="empty">{tr.marketEmpty}</p>
            ) : (
              <div className={gridCls}>
                {market.map((l) => {
                  const on = l.id === listingId;
                  return (
                    <button key={l.id} type="button" aria-pressed={on}
                      onClick={() => { setListingId(on ? null : l.id); setOfferGive(null); setMsg(null); }}
                      className={tile(on)}>
                      <Card title={l.card.name} imageUrl={l.card.image_url} rarity={l.card.rarity} />
                      <span className="mt-1 block truncate text-[11px] font-semibold text-zinc-200 sm:text-xs">{l.username}</span>
                      <span className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px]">
                        <span className={l.offered ? "text-amber-300" : l.owned ? "text-zinc-500" : "text-emerald-400"}>
                          {l.offered ? tr.offerSent : l.owned ? tr.owned : tr.missing}
                        </span>
                        {l.expires_at && <span className="text-zinc-500">{left(l.expires_at)}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {listing && (
              <>
                <h3 className="mb-3 mt-6 text-sm text-zinc-400">{tr.pickYourCard(t.rarity[listing.card.rarity], listing.username)}</h3>
                {offerChoices.length === 0 ? (
                  <p className="empty">{tr.noSameRarity}</p>
                ) : (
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
                  <ConfirmBar
                    text={tr.confirm(offerCard.card.name, listing.card.name, listing.username)}
                    pending={pending}
                    onCancel={() => setOfferGive(null)}
                    onSend={() => run(() => offerOnListing(listing.id, offerCard.card.id), tr.sent, () => { setListingId(null); setOfferGive(null); })}
                  />
                )}
              </>
            )}
          </section>

          {/* Mettre un de mes doublons au marché public (24 h) */}
          <section>
            <h2 className="mb-3 text-xl font-semibold">{tr.publishTitle}</h2>
            {data.mine.length === 0 ? (
              <p className="empty">{tr.noDuplicates}</p>
            ) : (
              <>
                <div className={gridCls}>
                  {mineFiltered.map((e) => {
                    const on = e.card.id === publishCardId;
                    const listed = myListings.some((l) => l.card.id === e.card.id);
                    return (
                      <button key={e.card.id} type="button" aria-pressed={on}
                        onClick={() => { setPublishCardId(on ? null : e.card.id); setArmList(false); setMsg(null); }}
                        className={tile(on)}>
                        <Card title={e.card.name} imageUrl={e.card.image_url} rarity={e.card.rarity} />
                        <span className="mt-1 flex justify-between gap-1 text-[11px] text-zinc-400 sm:text-xs">
                          <span className={`truncate ${listed ? "text-amber-300" : ""}`}>{listed ? tr.onListing : t.rarity[e.card.rarity]}</span>
                          <span className="shrink-0 font-bold text-amber-400">{tr.spare(e.spare)}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                {publishCard && (
                  <div className="mt-4">
                    {alreadyListed ? (
                      <p className="text-sm text-amber-300">{tr.alreadyListed}</p>
                    ) : (
                      <button type="button" disabled={pending}
                        onClick={() => armList
                          ? run(() => listCard(publishCard.card.id), tr.listed, () => { setArmList(false); setPublishCardId(null); })
                          : setArmList(true)}
                        className={`btn-main w-full sm:w-auto ${armList ? "bg-emerald-400" : ""}`}>
                        {pending && armList ? tr.sending : armList ? tr.listConfirm(publishCard.card.name) : tr.listButton}
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </section>

          {/* Mes annonces publiques actives & mes offres envoyées */}
          {(myListings.length > 0 || data.outgoing.length > 0) && (
            <section>
              <h2 className="mb-3 text-xl font-semibold">{tr.myListingsTitle}</h2>
              <ul className="space-y-3">
                {myListings.map((l) => (
                  <li key={l.id} className="rounded-xl border border-amber-900/50 bg-zinc-900/50 p-3 sm:p-4">
                    <p className="mb-3 text-sm">
                      <b>{tr.myListing}</b>
                      <span className="text-zinc-500"> · {tr.offersCount(l.offers)}</span>
                      {l.expires_at && <span className="text-zinc-500"> · {tr.expiresIn(left(l.expires_at))}</span>}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                      <MiniCard card={l.card} caption={l.card.name} onInspect={setInspect} />
                      <button type="button" disabled={pending} onClick={() => run(() => cancelListing(l.id), tr.unlisted)}
                        className={`w-full sm:ml-auto sm:w-auto ${btnGhost}`}>
                        {tr.unlist}
                      </button>
                    </div>
                  </li>
                ))}
                {data.outgoing.map((o) => (
                  <li key={o.id} className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 sm:p-4">
                    <p className="mb-3 text-sm">
                      <b>{tr.youOffer(o.username)}</b>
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
            </section>
          )}
        </div>
      )}

      {/* ====================================================================
          PAGE 2 : ÉCHANGE PRIVÉ (recherche par pseudo, 2 étapes, 24 h max)
          ==================================================================== */}
      {tab === "private" && (
        <div className="space-y-10">
          {/* Demandes privées nécessitant une action de ma part */}
          {privateActions.length > 0 && (
            <section>
              <h2 className="mb-3 text-xl font-semibold">
                {tr.privateAction}
                <span className="count ml-2 inline-block align-middle">{privateActions.length}</span>
              </h2>
              <ul className="space-y-4">
                {privateActions.map((pt) => {
                  // Cas 1 : J'ai reçu une demande privée → je choisis un doublon de même rareté en retour (ou je refuse)
                  if (pt.role === "recipient" && pt.status === "awaiting_counter") {
                    const expanded = counterTradeId === pt.id;
                    const choices = data.mine.filter((e) => e.card.rarity === pt.give.rarity && e.card.id !== pt.give.id);
                    const picked = choices.find((e) => e.card.id === counterCardId) ?? null;
                    return (
                      <li key={pt.id} className="rounded-xl border border-amber-900/60 bg-zinc-900/50 p-3 sm:p-4">
                        <p className="mb-3 text-sm">
                          <b>{tr.privateReceivedFrom(pt.other_username)}</b>
                          <span className="text-zinc-500"> · {tr.expiresIn(left(pt.expires_at))}</span>
                        </p>
                        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                          <MiniCard card={pt.give} caption={pt.give.name} onInspect={setInspect} />
                          <div className="flex w-full gap-2 sm:ml-auto sm:w-auto sm:flex-col">
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() => { setCounterTradeId(expanded ? null : pt.id); setCounterCardId(null); }}
                              className={`flex-1 ${btnMain}`}
                            >
                              {tr.privateChooseReturn(t.rarity[pt.give.rarity])}
                            </button>
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() => run(() => respondPrivateTrade(pt.id, false), tr.refused)}
                              className={`flex-1 ${btnGhost}`}
                            >
                              {tr.refuse}
                            </button>
                          </div>
                        </div>

                        {expanded && (
                          <div className="mt-4 border-t border-zinc-800 pt-4">
                            {choices.length === 0 ? (
                              <p className="empty">{tr.noSameRarity}</p>
                            ) : (
                              <>
                                <div className={gridCls}>
                                  {choices.map((e) => {
                                    const on = e.card.id === counterCardId;
                                    return (
                                      <button key={e.card.id} type="button" aria-pressed={on}
                                        onClick={() => setCounterCardId(on ? null : e.card.id)}
                                        className={tile(on)}>
                                        <Card title={e.card.name} imageUrl={e.card.image_url} rarity={e.card.rarity} />
                                        <span className="mt-1 block text-right text-[11px] font-bold text-amber-400 sm:text-xs">{tr.spare(e.spare)}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                                {picked && (
                                  <div className="mt-4 flex gap-2">
                                    <button
                                      type="button"
                                      disabled={pending}
                                      onClick={() => run(() => counterPrivateTrade(pt.id, picked.card.id), tr.privateCounterSent, () => {
                                        setCounterTradeId(null);
                                        setCounterCardId(null);
                                      })}
                                      className={btnMain}
                                    >
                                      {pending ? tr.sending : tr.privateSendCounter}
                                    </button>
                                    <button type="button" disabled={pending} onClick={() => setCounterCardId(null)} className={btnGhost}>
                                      {tr.back}
                                    </button>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  }

                  // Cas 2 : Je suis l'émetteur et l'autre a proposé une carte en échange → j'accepte ou je refuse
                  return (
                    <li key={pt.id} className="rounded-xl border border-amber-900/60 bg-zinc-900/50 p-3 sm:p-4">
                      <p className="mb-3 text-sm">
                        <b>{tr.privateCounterFrom(pt.other_username)}</b>
                        <span className="text-zinc-500"> · {tr.expiresIn(left(pt.expires_at))}</span>
                      </p>
                      <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                        {pt.want && <MiniCard card={pt.want} caption={pt.want.name} onInspect={setInspect} />}
                        <span className="text-xs uppercase tracking-widest text-zinc-500">{tr.against}</span>
                        <MiniCard card={pt.give} caption={`${tr.yourCard} · ${cardNo(pt.give.card_number)}`} onInspect={setInspect} />
                        <div className="flex w-full gap-2 sm:ml-auto sm:w-auto sm:flex-col">
                          <button type="button" disabled={pending} onClick={() => run(() => respondPrivateTrade(pt.id, true), tr.accepted)}
                            className={`flex-1 ${btnMain}`}>
                            {tr.accept}
                          </button>
                          <button type="button" disabled={pending} onClick={() => run(() => respondPrivateTrade(pt.id, false), tr.refused)}
                            className={`flex-1 ${btnGhost}`}>
                            {tr.refuse}
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Nouvelle demande privée : recherche par pseudo + choix de mon doublon */}
          <section>
            {data.players === undefined ? (
              <p className="rounded-xl border border-amber-900/60 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">
                {tr.err.sql}
              </p>
            ) : pickedPlayer ? (
              <div className="mb-5 flex items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/60 bg-amber-400/15 px-3 py-1 text-sm font-semibold text-amber-200">
                  {pickedPlayer.username}
                  <button
                    type="button"
                    onClick={() => { setPickedPlayer(null); setPrivateGiveId(null); }}
                    aria-label={tr.back}
                    className="text-amber-300 hover:text-white"
                  >
                    ✕
                  </button>
                </span>
              </div>
            ) : (
              <div className="space-y-3">
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={tr.searchPlayer}
                  className="w-full max-w-md rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-amber-400"
                />
                {filteredPlayers.length === 0 ? (
                  <p className="empty">{tr.noPlayerMatch}</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {filteredPlayers.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => { setPickedPlayer(p); setPrivateGiveId(null); setMsg(null); }}
                        className="rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-1.5 text-sm text-zinc-200 transition hover:border-amber-400/60 hover:bg-zinc-900"
                      >
                        {p.username}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {pickedPlayer && (
              <>
                <h3 className="mb-3 text-sm text-zinc-400">{tr.privatePickCard(pickedPlayer.username)}</h3>
                {data.mine.length === 0 ? (
                  <p className="empty">{tr.noDuplicates}</p>
                ) : (
                  <div className={gridCls}>
                    {data.mine.map((e) => {
                      const on = e.card.id === privateGiveId;
                      return (
                        <button key={e.card.id} type="button" aria-pressed={on}
                          onClick={() => setPrivateGiveId(on ? null : e.card.id)}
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

                {privateGive && (
                  <ConfirmBar
                    text={tr.privateConfirm(privateGive.card.name, pickedPlayer.username)}
                    pending={pending}
                    onCancel={() => setPrivateGiveId(null)}
                    onSend={() => run(() => createPrivateTrade(pickedPlayer.id, privateGive.card.id), tr.privateSent, () => {
                      setPrivateGiveId(null);
                      setPickedPlayer(null);
                      setQuery("");
                    })}
                  />
                )}
              </>
            )}
          </section>

          {/* Demandes privées en attente de l'autre joueur */}
          {privateWaiting.length > 0 && (
            <section>
              <h2 className="mb-3 text-xl font-semibold">{tr.privateWaiting}</h2>
              <ul className="space-y-3">
                {privateWaiting.map((pt) => (
                  <li key={pt.id} className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 sm:p-4">
                    <p className="mb-3 text-sm">
                      <b>
                        {pt.status === "awaiting_counter"
                          ? tr.privateWaitingCounter(pt.other_username)
                          : tr.privateWaitingConfirm(pt.other_username)}
                      </b>
                      <span className="text-zinc-500"> · {tr.expiresIn(left(pt.expires_at))}</span>
                    </p>
                    <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                      <MiniCard card={pt.give} caption={pt.role === "sender" ? `${tr.yourCard} · ${cardNo(pt.give.card_number)}` : pt.give.name} onInspect={setInspect} />
                      {pt.want && (
                        <>
                          <span className="text-xs uppercase tracking-widest text-zinc-500">{tr.against}</span>
                          <MiniCard card={pt.want} caption={pt.role === "recipient" ? `${tr.yourCard} · ${cardNo(pt.want.card_number)}` : pt.want.name} onInspect={setInspect} />
                        </>
                      )}
                      {pt.role === "sender" && (
                        <button type="button" disabled={pending} onClick={() => run(() => cancelPrivateTrade(pt.id), tr.cancelled)}
                          className={`w-full sm:ml-auto sm:w-auto ${btnGhost}`}>
                          {tr.cancel}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* ====================================================================
          PAGE 3 : MARKET (achat de boosters ou roulette avec les coins)
          ==================================================================== */}
      {tab === "market" && (
        <div className="tabs mx-auto max-w-sm">
          {([["shop", tr.marketShopTab], ["roulette", t.roulette.title]] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={marketView === k} className="tab"
              onClick={() => { setMarketView(k); setMsg(null); setBoughtOk(false); }}>
              {label}
            </button>
          ))}
        </div>
      )}

      {tab === "market" && marketView === "roulette" && (
        typeof roulette === "string"
          ? <p className="rounded-xl border border-amber-900/60 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">{roulette}</p>
          : <Roulette tiers={roulette} coins={coinBalance} onCoins={setCoinBalance} />
      )}

      {tab === "market" && marketView === "shop" && (() => {
        const maxBuyable = Math.min(50, Math.floor(coinBalance / BOOSTER_COIN_PRICE));
        const clampedQty = Math.max(1, Math.min(50, buyQty || 1));
        const totalCost = clampedQty * BOOSTER_COIN_PRICE;
        const canBuy = coinsEnabled && !data.is_admin && coinBalance >= totalCost && maxBuyable >= 1;

        function handleBuy() {
          if (!canBuy || pending) return;
          setMsg(null);
          setBoughtOk(false);
          start(async () => {
            const res = await buyBoosters(clampedQty).catch(() => null);
            if (!res) return setMsg({ ok: false, text: t.collection.networkError });
            if (res.ok) {
              if (typeof res.coins === "number") setCoinBalance(res.coins);
              if (typeof res.bonusPacks === "number") setBonusCount(res.bonusPacks);
              setBuyQty(1);
              setBoughtOk(true);
              setMsg({ ok: true, text: tr.marketBought(res.bought ?? clampedQty, res.spent ?? totalCost) });
              router.refresh();
              return;
            }
            if (res.error === "insufficient") setMsg({ ok: false, text: tr.marketErrInsufficient });
            else if (res.error === "admin") setMsg({ ok: false, text: tr.marketErrAdmin });
            else if (res.error === "amount") setMsg({ ok: false, text: tr.marketErrAmount });
            else if (res.error === "sql") setMsg({ ok: false, text: tr.marketSql });
            else setMsg({ ok: false, text: tr.err.unknown(res.raw ?? res.error ?? "?") });
            router.refresh();
          });
        }

        return (
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl font-semibold">{tr.marketTitle}</h2>
                <p className="mt-1 text-sm text-zinc-400">{tr.marketSubtitle}</p>
              </div>
              <div className="flex flex-wrap gap-2 text-sm">
                <div className="rounded-xl border border-amber-400/35 bg-amber-400/10 px-3.5 py-2">
                  <p className="text-[11px] uppercase tracking-wider text-amber-200/80">{tr.marketBalance}</p>
                  <p className="flex items-center gap-1.5 font-bold tabular-nums text-amber-300"><CoinIcon /> {t.collection.coins(coinBalance)}</p>
                </div>
                {!data.is_admin && (
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 px-3.5 py-2">
                    <p className="text-[11px] uppercase tracking-wider text-zinc-500">{tr.marketBonusPacks}</p>
                    <p className="font-bold tabular-nums text-zinc-100">{bonusCount}</p>
                  </div>
                )}
              </div>
            </div>

            {!coinsEnabled && (
              <p className="rounded-xl border border-amber-900/60 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">
                {tr.marketSql}
              </p>
            )}

            <div className="panel grid gap-6 p-5 sm:grid-cols-[180px_1fr] sm:items-center">
              <div className="relative mx-auto aspect-[3/4] w-40 sm:w-full">
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full bg-amber-400/15 blur-2xl" />
                <div className="booster-css relative flex h-full w-full flex-col overflow-hidden rounded-xl border border-amber-400/30 bg-gradient-to-b from-amber-500/20 via-zinc-900/95 to-amber-500/20 shadow-xl">
                  <div className="h-[10%] border-b border-amber-300/20 bg-amber-400/15" />
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element -- logo statique WebP local */}
                    <img src="/logo.webp" alt="" draggable={false} className="h-16 w-16 select-none object-contain" />
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-amber-200/80">
                      {tr.marketCardCount}
                    </span>
                  </div>
                  <div className="h-[10%] border-t border-amber-300/20 bg-amber-400/15" />
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold text-zinc-100">{tr.marketBoosterTitle}</h3>
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-300">
                      <CoinIcon /> {tr.marketUnitPrice(BOOSTER_COIN_PRICE)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-zinc-400">{tr.marketBoosterDesc}</p>
                </div>

                {data.is_admin ? (
                  <p className="rounded-xl border border-zinc-800 bg-zinc-950/60 px-3.5 py-2.5 text-sm text-zinc-300">
                    {tr.marketAdminNote}
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-sm text-zinc-400">{tr.marketQuantity}</span>
                      <div className="inline-flex items-center rounded-lg border border-zinc-700 bg-zinc-950">
                        <button
                          type="button"
                          disabled={pending || clampedQty <= 1}
                          onClick={() => setBuyQty(Math.max(1, clampedQty - 1))}
                          aria-label={`${tr.marketQuantity} −1`}
                          className="h-11 w-11 text-sm font-bold text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={buyQty}
                          onBlur={() => setBuyQty(clampedQty)}
                          onChange={(e) => {
                            const n = parseInt(e.target.value, 10);
                            setBuyQty(Number.isFinite(n) ? Math.max(1, Math.min(50, n)) : "");
                          }}
                          className="w-14 bg-transparent text-center text-sm font-semibold tabular-nums text-zinc-100 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          aria-label={tr.marketQuantity}
                        />
                        <button
                          type="button"
                          disabled={pending || clampedQty >= Math.max(1, maxBuyable)}
                          onClick={() => setBuyQty(Math.min(50, Math.max(1, maxBuyable), clampedQty + 1))}
                          aria-label={`${tr.marketQuantity} +1`}
                          className="h-11 w-11 text-sm font-bold text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={pending || maxBuyable < 1}
                        onClick={() => setBuyQty(Math.max(1, maxBuyable))}
                        className="min-h-11 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:border-amber-400/60 hover:text-amber-300 disabled:opacity-40"
                      >
                        {tr.marketMax} ({maxBuyable})
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={!canBuy || pending}
                        onClick={handleBuy}
                        className={`w-full sm:w-auto ${btnMain}`}
                      >
                        {pending ? tr.marketBuying : tr.marketBuy(clampedQty, totalCost)}
                      </button>
                      {(boughtOk || bonusCount > 0) && (
                        <Link
                          href="/open"
                          className="text-sm font-medium text-amber-300 transition-colors hover:text-amber-200"
                        >
                          {tr.marketOpenLink}
                        </Link>
                      )}
                    </div>

                    {coinsEnabled && coinBalance < BOOSTER_COIN_PRICE && (
                      <div className="space-y-1 text-xs text-zinc-400">
                        <p>{tr.marketNotEnough(BOOSTER_COIN_PRICE)}</p>
                        <Link href="/collection" className="inline-block font-medium text-amber-300 hover:text-amber-200">
                          {tr.marketSellLink}
                        </Link>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {inspect && <CardInspector key={inspect.id} card={inspect} onClose={closeInspect} />}
    </div>
  );
}
