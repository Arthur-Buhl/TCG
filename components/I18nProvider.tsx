"use client";

import { createContext, useCallback, useContext, useEffect, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { DICTS, LANG_COOKIE, type Lang } from "@/lib/i18n";

type Ctx = { lang: Lang; setLang: (l: Lang) => void };
const I18nContext = createContext<Ctx>({ lang: "fr", setLang: () => {} });

/** Langue de l'interface côté navigateur ; changer de langue réécrit le cookie et rafraîchit les pages serveur. */
export default function I18nProvider({ lang: serverLang, children }: { lang: Lang; children: ReactNode }) {
  const router = useRouter();
  const [lang, setLocal] = useState(serverLang);
  const [, startTransition] = useTransition();

  // Le serveur fait foi après un rafraîchissement
  const [prev, setPrev] = useState(serverLang);
  if (prev !== serverLang) {
    setPrev(serverLang);
    setLocal(serverLang);
  }

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
    setLocal(l);
    startTransition(() => router.refresh());
  }, [router]);

  return <I18nContext.Provider value={{ lang, setLang }}>{children}</I18nContext.Provider>;
}

export function useLang() {
  return useContext(I18nContext);
}

/** Textes de l'interface dans la langue choisie. */
export function useT() {
  return DICTS[useContext(I18nContext).lang];
}
