"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";

/** Liens de la barre du haut ; le lien de la page courante a un trait or qui glisse de l'un à l'autre. */
export default function NavLinks({ isAdmin }: { isAdmin: boolean }) {
  const path = usePathname();
  const links = [
    { href: "/open", label: "Booster" },
    { href: "/collection", label: "Collection" },
    ...(isAdmin ? [{ href: "/admin", label: "Admin" }] : []),
  ];

  return (
    <div className="flex items-center gap-1">
      {links.map((l) => {
        const active = path === l.href || path.startsWith(`${l.href}/`);
        return (
          <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}
            className={`relative px-3 py-4 text-xs font-semibold uppercase tracking-[0.18em] transition-colors ${
              active ? "text-amber-300" : "text-zinc-400 hover:text-zinc-100"
            }`}>
            {l.label}
            {active && (
              <motion.span layoutId="nav-underline" className="absolute inset-x-3 bottom-0 h-0.5 bg-amber-400"
                transition={{ type: "spring", stiffness: 380, damping: 32 }} />
            )}
          </Link>
        );
      })}
    </div>
  );
}
