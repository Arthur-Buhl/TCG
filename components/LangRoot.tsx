import type { ReactNode } from "react";
import { getLang } from "@/lib/i18n-server";
import I18nProvider from "./I18nProvider";

/** Lit la langue (cookie) côté serveur et la transmet aux composants navigateur. */
export default async function LangRoot({ children }: { children: ReactNode }) {
  return <I18nProvider lang={await getLang()}>{children}</I18nProvider>;
}
