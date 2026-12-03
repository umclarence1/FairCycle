// Server side: the text for each language = machine translation in locales/<lang>.json (status "machine")
// overlaid with native-speaker corrections saved from the /review page (status "checked").
import en from "@/locales/en.json";
import dag from "@/locales/dag.json";
import gur from "@/locales/gur.json";
import kus from "@/locales/kus.json";
import twi from "@/locales/twi.json";
import { getKV, setKV } from "./store";
import { LANGUAGES, type TrEntry } from "./languages";

const EN = en as Record<string, string>;
export const EN_KEYS = Object.keys(EN);

// Machine translations are built into the app (not read from disk), so they are there on Vercel too.
const MACHINE: Record<string, Record<string, string>> = { dag, gur, kus, twi };
async function machineFile(lang: string): Promise<Record<string, string>> {
  return MACHINE[lang] ?? {};
}

export async function reviewed(lang: string): Promise<Record<string, TrEntry>> {
  return (await getKV<Record<string, TrEntry>>(`tr:${lang}`)) ?? {};
}

// Every English sentence with its current text in this language.
export async function entries(lang: string): Promise<Record<string, TrEntry>> {
  const [machine, rev] = await Promise.all([machineFile(lang), reviewed(lang)]);
  const out: Record<string, TrEntry> = {};
  for (const k of EN_KEYS) {
    if (rev[k]?.text) out[k] = rev[k];
    else if (machine[k]) out[k] = { text: machine[k], status: "machine" };
  }
  return out;
}

export async function saveReviewed(lang: string, updates: Record<string, string>, status: "checked" | "machine" = "checked") {
  const rev = await reviewed(lang);
  const at = new Date().toISOString();
  for (const [k, text] of Object.entries(updates)) {
    if (!(k in EN)) continue;
    const t = String(text).trim().slice(0, 600);
    if (t) rev[k] = { text: t, status, at };
    else delete rev[k];
  }
  await setKV(`tr:${lang}`, rev);
}

export async function summary() {
  const out: Record<string, { coverage: number; checked: number }> = {};
  for (const l of LANGUAGES) {
    if (l.code === "en") continue;
    const e = await entries(l.code);
    const vals = Object.values(e);
    out[l.code] = { coverage: vals.length / EN_KEYS.length, checked: vals.filter((v) => v.status === "checked").length / EN_KEYS.length };
  }
  return out;
}
