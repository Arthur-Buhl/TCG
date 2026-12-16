"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { useT } from "./I18nProvider";

/** Liens de la barre du haut ; le lien de la page courante a un trait or qui glisse de l'un à l'autre. */
export default function NavLinks({ isAdmin, pendingTrades }: { isAdmin: boolean; pendingTrades: number }) {
  const path = usePathname();
  const t = useT();
  const links: { href: string; label: string; badge?: number }[] = [
    { href: "/open", label: t.nav.booster },
    { href: "/collection", label: t.nav.collection },
    { href: "/trades", label: t.nav.trades, badge: pendingTrades },
    { href: "/leaderboard", label: t.nav.leaderboard },
    ...(isAdmin ? [{ href: "/admin", label: t.nav.admin }] : []),
  ];

  return (
    // Défile horizontalement si la place manque : l'engrenage et la déconnexion restent visibles
    <div className="flex min-w-0 items-center gap-0 overflow-x-auto [scrollbar-width:none] sm:gap-1">
      {links.map((l) => {
        const active = path === l.href || path.startsWith(`${l.href}/`);
        return (
          <Link key={l.href} href={l.href} prefetch={false} aria-current={active ? "page" : undefined}
            className={`relative shrink-0 px-2 py-4 text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors sm:px-3 sm:text-xs sm:tracking-[0.18em] ${
              active ? "text-amber-300" : "text-zinc-400 hover:text-zinc-100"
            }`}>
            {l.label}
            {!!l.badge && (
              <span aria-label={t.nav.pendingTrades(l.badge)} title={t.nav.pendingTrades(l.badge)}
                className="ml-1 inline-grid h-4 min-w-4 place-items-center rounded-full bg-amber-400 px-1 align-[1px] text-[10px] font-bold leading-none tracking-normal text-zinc-950">
                {l.badge}
              </span>
            )}
            {active && (
              <motion.span layoutId="nav-underline" className="absolute inset-x-2 bottom-0 h-0.5 bg-amber-400 sm:inset-x-3"
                transition={{ type: "spring", stiffness: 380, damping: 32 }} />
            )}
          </Link>
        );
      })}
    </div>
  );
}
