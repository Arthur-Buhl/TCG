import { cookies } from "next/headers";
import { DICTS, LANG_COOKIE, parseLang, type Lang } from "./i18n";

/** Langue de la requête (cookie `lang`, français par défaut). À appeler sous un <Suspense>. */
export async function getLang(): Promise<Lang> {
  return parseLang((await cookies()).get(LANG_COOKIE)?.value);
}

/** Textes de l'interface dans la langue de la requête. */
export async function getT() {
  return DICTS[await getLang()];
}
