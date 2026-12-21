"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import { useT } from "./I18nProvider";
import { preloadBoosterScene } from "./booster/BoosterPack";

/** Liens de la barre du haut ; le lien de la page courante a un trait or qui glisse de l'un à l'autre. */
export default function NavLinks({
  isAdmin,
  pendingTrades,
  unreadMessages = 0,
  pendingProposals = 0,
}: {
  isAdmin: boolean;
  pendingTrades: number;
  unreadMessages?: number;
  pendingProposals?: number;
}) {
  const path = usePathname();
  const router = useRouter();
  const t = useT();
  const adminBadge = unreadMessages + pendingProposals;
  const links: { href: string; label: string; badge?: number; badgeLabel?: string }[] = [
    { href: "/open", label: t.nav.booster },
    { href: "/collection", label: t.nav.collection },
    { href: "/trades", label: t.nav.trades, badge: pendingTrades, badgeLabel: t.nav.pendingTrades(pendingTrades) },
    ...(!isAdmin ? [{ href: "/proposals", label: t.nav.proposals }] : []),
    { href: "/leaderboard", label: t.nav.leaderboard },
    ...(isAdmin ? [{ href: "/admin", label: t.nav.admin, badge: adminBadge, badgeLabel: t.nav.adminAlerts(unreadMessages, pendingProposals) }] : []),
  ];

  // Précharge Three.js pendant le temps mort du navigateur pour un retour instantané sur /open
  useEffect(() => {
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === "function") {
      const id = w.requestIdleCallback(() => { void preloadBoosterScene(); }, { timeout: 1500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = setTimeout(() => { void preloadBoosterScene(); }, 600);
    return () => clearTimeout(timer);
  }, []);

  const warm = (href: string, active: boolean) => {
    if (active) return;
    router.prefetch(href, { kind: "full" });
    if (href === "/open") void preloadBoosterScene();
  };

  return (
    // Défile horizontalement si la place manque : l'engrenage et la déconnexion restent visibles
    <div className="flex min-w-0 items-center gap-0 overflow-x-auto [scrollbar-width:none] sm:gap-1">
      {links.map((l) => {
        const active = path === l.href || path.startsWith(`${l.href}/`);
        return (
          <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}
            onPointerEnter={() => warm(l.href, active)}
            onFocus={() => warm(l.href, active)}
            onTouchStart={() => warm(l.href, active)}
            className={`relative shrink-0 px-2 py-4 text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors sm:px-3 sm:text-xs sm:tracking-[0.18em] ${
              active ? "text-amber-300" : "text-zinc-400 hover:text-zinc-100"
            }`}>
            {l.label}
            {!!l.badge && (
              <span aria-label={l.badgeLabel} title={l.badgeLabel}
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
