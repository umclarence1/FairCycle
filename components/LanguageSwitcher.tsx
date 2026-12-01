"use client";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { LANGUAGES } from "@/lib/languages";

export default function LanguageSwitcher({ dark = false }: { dark?: boolean }) {
  const { lang, setLang, t, checked, summary, available } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0];

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, []);

  const shown = LANGUAGES.filter((l) => available.includes(l.code) || l.code === lang);
  const status = (code: string) => {
    if (code === "en") return "";
    const s = summary[code];
    if (!s) return "";
    return s.checked >= 0.95 ? t("lang.checked") : `${t("lang.betaShort")} · ${Math.round(s.checked * 100)}% ${t("lang.pctChecked")}`;
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className={`flex min-h-[42px] items-center gap-2 rounded px-3 text-[13px] font-semibold uppercase tracking-wider ${dark ? "text-white ring-1 ring-white/40 hover:bg-white/10" : "text-ink/80 ring-1 ring-black/15 hover:bg-sun-100"}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${t("lang.button")}: ${current.name}`}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <circle cx="12" cy="12" r="9.5" />
          <path d="M2.5 12h19M12 2.5c2.8 2.6 4.2 5.8 4.2 9.5s-1.4 6.9-4.2 9.5c-2.8-2.6-4.2-5.8-4.2-9.5S9.2 5.1 12 2.5z" />
        </svg>
        <span className="max-w-[88px] truncate sm:max-w-none">{current.native}</span>
      </button>
      {open && (
        <div className="rise absolute right-0 z-50 mt-2 w-72 overflow-hidden rounded-lg bg-white shadow-xl ring-1 ring-ink/10" role="listbox">
          <div className="max-h-[60vh] overflow-y-auto p-1.5">
            {shown.map((l) => (
              <button
                key={l.code}
                role="option"
                aria-selected={l.code === lang}
                onClick={() => {
                  setLang(l.code);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-3 rounded px-3 py-2.5 text-left ${l.code === lang ? "bg-sun-100 text-brand-800" : "text-ink hover:bg-paper"}`}
              >
                <span>
                  <span className="block font-bold">{l.native}</span>
                  {status(l.code) && <span className="block text-[11px] font-medium text-ink/70">{status(l.code)}</span>}
                </span>
                <span className="text-sm text-ink/70">{l.code === lang ? "✓" : l.name}</span>
              </button>
            ))}
          </div>
          {lang !== "en" && <p className="bg-paper px-4 py-2.5 text-xs text-ink/70">{checked >= 0.95 ? t("lang.checked") : t("lang.beta")}</p>}
        </div>
      )}
    </div>
  );
}
