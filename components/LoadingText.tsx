"use client";

import { useT } from "./I18nProvider";

export default function LoadingText() {
  return <p className="p-8 text-center text-sm text-zinc-500">{useT().loading}</p>;
}
