"use client";
// Translation system: every English sentence lives in locales/en.json.
// Other languages come from the server (/api/translations): a machine translation made ahead of time with Khaya,
// overlaid with native-speaker corrections from the /review page. Missing sentences show in English,
// so the app always works while translations are being checked.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import en from "@/locales/en.json";
import { LANGUAGES, SHOW_AT, type TrEntry } from "./languages";

type Dict = Record<string, string>;
export type Summary = Record<string, { coverage: number; checked: number }>;

interface I18n {
  lang: string;
  setLang: (l: string) => void;
  t: (key: string, fallback?: string) => string;
  has: (key: string) => boolean; // true when this sentence exists in the chosen language
  checked: number; // share of sentences checked by native speakers
  summary: Summary;
  available: string[]; // languages ready for customers
}

const Ctx = createContext<I18n | null>(null);
const EN = en as Dict;

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState("en");
  const [dict, setDict] = useState<Dict>({});
  const [checked, setChecked] = useState(1);
  const [summary, setSummary] = useState<Summary>({});

  useEffect(() => {
    try {
      const saved = localStorage.getItem("fc-lang");
      if (saved && LANGUAGES.some((l) => l.code === saved)) setLangState(saved);
    } catch {
      /* storage not available */
    }
    fetch("/api/translations")
      .then((r) => (r.ok ? r.json() : {}))
      .then(setSummary)
      .catch(() => {});
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    if (lang === "en") {
      setDict({});
      setChecked(1);
      return;
    }
    let cancelled = false;
    try {
      const cached = JSON.parse(localStorage.getItem(`fc-tr2-${lang}`) || "null");
      if (cached) setDict(cached);
    } catch {
      /* storage not available */
    }
    fetch(`/api/translations?lang=${lang}`)
      .then((r) => (r.ok ? r.json() : {}))
      .then((data: Record<string, TrEntry>) => {
        if (cancelled) return;
        const d: Dict = {};
        let ok = 0;
        for (const [k, v] of Object.entries(data)) {
          d[k] = v.text;
          if (v.status === "checked") ok++;
        }
        setDict(d);
        setChecked(ok / Object.keys(EN).length);
        try {
          localStorage.setItem(`fc-tr2-${lang}`, JSON.stringify(d));
        } catch {
          /* storage full */
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [lang]);

  const setLang = useCallback((l: string) => {
    setLangState(l);
    try {
      localStorage.setItem("fc-lang", l);
    } catch {
      /* storage not available */
    }
  }, []);

  const t = useCallback((key: string, fallback?: string) => dict[key] ?? EN[key] ?? fallback ?? key, [dict]);
  const has = useCallback((key: string) => (lang === "en" ? key in EN : key in dict), [lang, dict]);
  const available = ["en", ...LANGUAGES.filter((l) => l.code !== "en" && (summary[l.code]?.coverage ?? 0) >= SHOW_AT).map((l) => l.code)];

  return <Ctx.Provider value={{ lang, setLang, t, has, checked, summary, available }}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}
