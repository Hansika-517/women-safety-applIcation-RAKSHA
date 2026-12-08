"use client";
import { NextIntlClientProvider } from "next-intl";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import en from "@/messages/en.json";
import kn from "@/messages/kn.json";
import hi from "@/messages/hi.json";

export type Lang = "en" | "kn" | "hi";
export const LANGS: { id: Lang; label: string }[] = [
  { id: "en", label: "English" },
  { id: "kn", label: "ಕನ್ನಡ" },
  { id: "hi", label: "हिन्दी" },
];

type Msgs = Record<string, unknown>;
// Missing Kannada/Hindi strings fall back to English so no key is ever shown raw.
function merge(base: Msgs, over: Msgs): Msgs {
  const out: Msgs = { ...base };
  for (const [k, v] of Object.entries(over)) {
    out[k] = v && typeof v === "object" && !Array.isArray(v) && typeof base[k] === "object" ? merge(base[k] as Msgs, v as Msgs) : v;
  }
  return out;
}
const MESSAGES: Record<Lang, Msgs> = { en, kn: merge(en, kn), hi: merge(en, hi) };

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: "en", setLang: () => undefined });
export const useLang = () => useContext(Ctx);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  useEffect(() => {
    const s = localStorage.getItem("raksha.lang") as Lang | null;
    if (s && s in MESSAGES) setLangState(s);
  }, []);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const setLang = useCallback((l: Lang) => { localStorage.setItem("raksha.lang", l); setLangState(l); }, []);
  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
  return (
    <Ctx.Provider value={value}>
      <NextIntlClientProvider locale={lang} messages={MESSAGES[lang]} timeZone="Asia/Kolkata"
        onError={() => undefined} getMessageFallback={({ key }) => key}>
        {children}
      </NextIntlClientProvider>
    </Ctx.Provider>
  );
}
