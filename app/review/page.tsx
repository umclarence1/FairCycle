"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Download, Upload, Volume2 } from "lucide-react";
import en from "@/locales/en.json";
import { Logo } from "@/components/Header";
import { LANGUAGES, type TrEntry } from "@/lib/languages";

// Translation review for native speakers (e.g. UDS students, AppCyclers agents).
// Each English sentence sits next to its translation: fix it, listen to it, mark it checked.
// Machine translations (Khaya) are only a starting point; checked sentences always win.
// Can also be done offline: download the sheet, fill it in (Excel, Google Sheets), upload it back.

const EN = en as Record<string, string>;
const KEYS = Object.keys(EN);
const LANGS = LANGUAGES.filter((l) => l.code !== "en");
type Filter = "todo" | "missing" | "all";

function toCSV(rows: string[][]) {
  return rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
}

function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export default function ReviewPage() {
  const router = useRouter();
  const [lang, setLang] = useState("dag");
  const [data, setData] = useState<Record<string, TrEntry>>({});
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<Filter>("todo");
  const [query, setQuery] = useState("");
  const [msg, setMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const language = LANGS.find((l) => l.code === lang)!;

  const load = async (code: string) => {
    const r = await fetch(`/api/translations?lang=${code}`, { cache: "no-store" });
    setData(r.ok ? await r.json() : {});
    setEdits({});
  };
  useEffect(() => {
    load(lang);
  }, [lang]);

  const checked = KEYS.filter((k) => data[k]?.status === "checked").length;
  const translated = KEYS.filter((k) => data[k]?.text).length;

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return KEYS.filter((k) => {
      if (filter === "todo" && data[k]?.status === "checked") return false;
      if (filter === "missing" && data[k]?.text) return false;
      return !q || EN[k].toLowerCase().includes(q) || (data[k]?.text || "").toLowerCase().includes(q);
    });
  }, [data, filter, query]);

  const save = async (texts: Record<string, string>, note: string) => {
    const r = await fetch("/api/translations", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lang, texts }) });
    if (!r.ok) {
      setMsg("Could not save. Please sign in again.");
      return;
    }
    setData(await r.json());
    setEdits((e) => {
      const next = { ...e };
      for (const k of Object.keys(texts)) delete next[k];
      return next;
    });
    setMsg(note);
  };

  const download = () => {
    const csv = toCSV([["key", "english", language.name, "status"], ...KEYS.map((k) => [k, EN[k], data[k]?.text ?? "", data[k]?.status ?? ""])]);
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `faircycle-${lang}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const upload = async (file: File) => {
    const rows = parseCSV((await file.text()).replace(/^﻿/, ""));
    const texts: Record<string, string> = {};
    for (const r of rows.slice(1)) {
      const [key, , text] = r;
      if (key in EN && text?.trim() && text.trim() !== data[key]?.text) texts[key] = text.trim();
    }
    if (!Object.keys(texts).length) return setMsg("No new translations found in that file.");
    await save(texts, `Imported ${Object.keys(texts).length} sentences from the sheet and marked them checked.`);
  };

  const listen = (k: string) => {
    audio.current?.pause();
    audio.current = new Audio(`/api/speak?lang=${lang}&key=${encodeURIComponent(k)}&v=${encodeURIComponent(data[k]?.text || "")}`);
    audio.current.play().catch(() => setMsg("Could not play this sentence. Khaya may be busy; try again in a minute."));
  };

  return (
    <div className="min-h-screen bg-paper">
      <header className="sticky top-0 z-30 border-b border-black/5 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4">
          <Link href="/"><Logo small /></Link>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm font-semibold sm:block">Translation review</span>
            <button
              className="rounded px-3 py-2 text-sm font-semibold text-ink/70 ring-1 ring-[#e0e0e0] hover:bg-paper"
              onClick={async () => {
                await fetch("/api/staff/login", { method: "DELETE" });
                router.replace("/staff/login?next=/review");
              }}
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
        <h1 className="text-2xl font-bold sm:text-3xl">Help translate FairCycle</h1>
        <p className="mt-2 max-w-3xl text-ink/70">
          FairCycle is for people across Northern Ghana. Please read each sentence, correct the translation so it sounds natural, and press
          <b> Save as checked</b>. Keep the meaning simple. Names like FairCycle, AppCyclers and Mobile Money stay as they are.
        </p>

        <div className="mt-6 flex flex-wrap gap-2">
          {LANGS.map((l) => (
            <button key={l.code} onClick={() => setLang(l.code)} className={`rounded-full px-4 py-2 text-sm font-semibold ${lang === l.code ? "bg-brand-800 text-white" : "bg-white text-ink ring-1 ring-[#e0e0e0] hover:bg-sun-100"}`}>
              {l.name}
            </button>
          ))}
        </div>

        <div className="panel mt-5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-lg font-bold">{language.name} <span className="font-normal text-ink/70">({language.native})</span></p>
              <p className="text-sm text-ink/70">
                {checked} of {KEYS.length} checked · {translated} have text
                {language.mt ? " · first draft from Khaya machine translation" : " · no machine translation exists, so every sentence needs a native speaker"}
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={download} className="inline-flex items-center gap-2 rounded px-4 py-2.5 text-sm font-semibold ring-1 ring-[#e0e0e0] hover:bg-paper"><Download size={16} /> Download sheet</button>
              <button onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-2 rounded bg-sun-400 px-4 py-2.5 text-sm font-semibold text-ink hover:bg-sun-300"><Upload size={16} /> Upload sheet</button>
              <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
            </div>
          </div>
          <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-ink/10">
            <div className="h-full bg-brand-700" style={{ width: `${(checked / KEYS.length) * 100}%` }} />
          </div>
          <p className="mt-2 text-xs text-ink/70">Customers see this language once 60% of sentences have text. It is marked &quot;Beta&quot; until native speakers have checked them all.</p>
        </div>

        {msg && <p className="mt-4 rounded bg-sun-100 px-4 py-2.5 text-sm" role="status">{msg}</p>}

        <div className="mt-5 flex flex-wrap items-center gap-2">
          {(["todo", "missing", "all"] as Filter[]).map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={`rounded px-3 py-2 text-sm font-semibold ${filter === f ? "bg-ink text-white" : "bg-white ring-1 ring-[#e0e0e0]"}`}>
              {f === "todo" ? "Needs checking" : f === "missing" ? "Not translated" : "All"}
            </button>
          ))}
          <input className="input ml-auto max-w-xs" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>

        <ul className="mt-4 space-y-3">
          {rows.map((k) => {
            const value = edits[k] ?? data[k]?.text ?? "";
            const changed = k in edits;
            const status = data[k]?.status;
            return (
              <li key={k} className="panel p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-medium">{EN[k]}</p>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${status === "checked" ? "bg-brand-50 text-brand-800" : status === "machine" ? "bg-sun-100 text-ink/70" : "bg-clay-50 text-clay-600"}`}>
                    {status === "checked" ? "Checked" : status === "machine" ? "Machine draft" : "Not translated"}
                  </span>
                </div>
                <textarea
                  lang={lang}
                  rows={Math.max(1, Math.ceil(value.length / 70))}
                  className="input mt-3 py-2.5"
                  placeholder={`Write this in ${language.name}`}
                  value={value}
                  onChange={(e) => setEdits((ed) => ({ ...ed, [k]: e.target.value }))}
                />
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button disabled={!value.trim()} onClick={() => save({ [k]: value }, "Saved as checked.")} className="inline-flex items-center gap-1.5 rounded bg-brand-800 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-900 disabled:opacity-40">
                    <Check size={16} /> {changed ? "Save as checked" : "Correct, mark checked"}
                  </button>
                  {language.tts && data[k]?.text && !changed && (
                    <button onClick={() => listen(k)} className="inline-flex items-center gap-1.5 rounded px-3 py-2 text-sm font-semibold ring-1 ring-[#e0e0e0] hover:bg-paper">
                      <Volume2 size={16} /> Listen
                    </button>
                  )}
                  <code className="ml-auto text-[11px] text-ink/70">{k}</code>
                </div>
              </li>
            );
          })}
          {!rows.length && <li className="panel p-8 text-center text-ink/70">Nothing here. Well done!</li>}
        </ul>
      </main>
    </div>
  );
}
