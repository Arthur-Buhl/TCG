"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { sellCard } from "@/app/collection/actions";
import { DUPLICATE_SELL_PRICE, sellableDuplicates, type Card as CardT } from "@/lib/types";
import CoinIcon from "./CoinIcon";
import { useT } from "./I18nProvider";

/** Vente d'un doublon à l'unité, sous la carte inspectée. Rien ne s'affiche s'il n'y a pas de doublon vendable. */
export default function SellCard({ card, quantity, holoQuantity }: { card: CardT; quantity: number; holoQuantity: number }) {
  const c = useT().collection;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const spare = sellableDuplicates(quantity, holoQuantity, card.rarity);
  if (card.rarity === "unique" || (spare === 0 && !msg)) return null;
  const price = DUPLICATE_SELL_PRICE[card.rarity];

  function sell() {
    if (!window.confirm(c.sellOneConfirm(card.name, price))) return;
    setMsg(null);
    start(async () => {
      const res = await sellCard(card.id).catch(() => null);
      if (!res) return setMsg({ ok: false, text: c.networkError });
      if (res.ok) setMsg({ ok: true, text: c.sellSuccess(res.sold ?? 1, res.earned ?? price) });
      else if (res.error === "nothing") setMsg({ ok: false, text: c.sellNothing });
      else if (res.error === "sql") setMsg({ ok: false, text: c.sellOneSql });
      else setMsg({ ok: false, text: c.sellError(res.raw ?? res.error ?? "?") });
      router.refresh();
    });
  }

  return (
    <div className="mt-3 flex flex-col items-center gap-1.5">
      {spare > 0 && (
        <button type="button" disabled={pending} onClick={sell} className="btn-main">
          <CoinIcon />
          {pending ? c.selling : c.sellOne(price)}
        </button>
      )}
      <p role="status" className={`text-xs ${!msg ? "text-zinc-400" : msg.ok ? "text-emerald-400" : "text-red-400"}`}>
        {msg?.text ?? c.sellOneLeft(spare)}
      </p>
    </div>
  );
}
