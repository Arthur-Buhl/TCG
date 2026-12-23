"use client";

import { useT } from "@/components/I18nProvider";

export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  const t = useT();
  return (
    <main className="mx-auto w-full max-w-md px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold text-zinc-100">{t.errorPage.title}</h1>
      <p className="mt-2 text-sm text-zinc-400">{t.errorPage.text}</p>
      <button type="button" onClick={() => retry()} className="btn-main mt-6">{t.errorPage.retry}</button>
    </main>
  );
}
