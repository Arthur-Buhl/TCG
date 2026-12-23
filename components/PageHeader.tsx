import type { ReactNode } from "react";

/** En-tête commun des pages : titre, sous-titre et, à droite, un chiffre ou une info clé. */
export default function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <header className="page-header">
      <div className="min-w-0">
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-zinc-400">{subtitle}</p>}
      </div>
      {children}
    </header>
  );
}
