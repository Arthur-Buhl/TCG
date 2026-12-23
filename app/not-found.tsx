"use client";

import Link from "next/link";
import { useT } from "@/components/I18nProvider";

export default function NotFound() {
  const t = useT();
  return (
    <main className="mx-auto w-full max-w-md px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold text-zinc-100">{t.errorPage.notFound}</h1>
      <Link href="/collection" className="btn-main mt-6">{t.errorPage.home}</Link>
    </main>
  );
}
