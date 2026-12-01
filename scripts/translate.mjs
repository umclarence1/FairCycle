// Fills locales/<lang>.json from locales/en.json using the Khaya (GhanaNLP) translation API.
// Run on your own laptop (needs internet):
//   1. Put your key in .env.local as  KHAYA_API_KEY=your_key_here
//   2. node scripts/translate.mjs dag        (or gur, kus, twi, or "all")
// Khaya allows about 10 requests per minute, so this goes slowly (one sentence every ~6.5 seconds)
// and waits whenever Khaya says "too many requests". About 30 minutes per language. You can stop it
// and run it again: sentences already translated are kept, so a native speaker's corrections are never overwritten.
// Placeholders such as {price} and amounts such as GH¢250 are never sent to Khaya; the text around them is
// translated piece by piece and they are put back in place.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envFile = path.join(root, ".env.local");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

// Main key first, then the backup key: when one hits Khaya's limit it is rested and the other carries on.
const KEYS = [...new Set([process.env.KHAYA_API_KEY, process.env.KHAYA_BACKUP_API_KEY].filter(Boolean))];
const restUntil = new Map();
const KEY = KEYS[0];
const URL = process.env.KHAYA_API_URL || "https://api.khaya.ai/translate/v1/translate";
// Khaya language pair codes (English -> target)
const PAIRS = { dag: "en-dag", gur: "en-gur", kus: "en-kus", twi: "en-tw" };
const GAP_MS = 6500; // stays under 10 requests per minute

if (!KEY) {
  console.error("Missing KHAYA_API_KEY. Add it to .env.local first.");
  process.exit(1);
}

const arg = process.argv[2];
const langs = arg === "all" ? Object.keys(PAIRS) : [arg];
if (!langs.every((l) => PAIRS[l])) {
  console.error("Usage: node scripts/translate.mjs <dag|gur|kus|twi|all>");
  process.exit(1);
}

const en = JSON.parse(fs.readFileSync(path.join(root, "locales/en.json"), "utf8"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let last = 0;

async function callKhaya(text, pair) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const wait = last + GAP_MS / KEYS.length - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    const key = KEYS.find((k) => (restUntil.get(k) ?? 0) <= Date.now());
    if (!key) {
      const soonest = Math.min(...KEYS.map((k) => restUntil.get(k)));
      process.stdout.write(` (all keys resting, waiting ${Math.ceil((soonest - Date.now()) / 1000)}s)`);
      await sleep(Math.max(1000, soonest - Date.now() + 1000));
      continue;
    }
    const res = await fetch(URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ in: text, lang: pair }),
    });
    const body = await res.text();
    if (res.status === 429) {
      let after = 20;
      try {
        after = JSON.parse(body).detail.retry_after_seconds || after;
      } catch {}
      restUntil.set(key, Date.now() + (after + 2) * 1000);
      process.stdout.write(KEYS.length > 1 ? " (key resting, switching)" : ` (waiting ${after}s for Khaya)`);
      continue;
    }
    if (!res.ok) throw new Error(`${res.status} ${body.slice(0, 200)}`);
    try {
      const j = JSON.parse(body);
      return String(typeof j === "string" ? j : j.translatedText || j.out || j.translation || body).trim();
    } catch {
      return body.trim();
    }
  }
  throw new Error("Khaya kept saying too many requests");
}

// Placeholders and amounts stay untouched; only real words go to Khaya.
const KEEP = /(\{[a-z]+\}|GH¢[\d,]*)/g;
async function translate(text, pair) {
  const parts = text.split(KEEP);
  const out = [];
  for (const p of parts) {
    if (!/[A-Za-z]{2,}/.test(p) || /^\{[a-z]+\}$/.test(p) || p.startsWith("GH¢")) out.push(p);
    else {
      const lead = p.match(/^\s*/)[0];
      const trail = p.match(/\s*$/)[0];
      out.push(lead + (await callKhaya(p.trim(), pair)) + trail);
    }
  }
  let result = out.join("");
  // Khaya adds a full stop to short labels such as "Check price"; drop it when the English has none.
  if (!/[.!?:]$/.test(text.trim())) result = result.replace(/[.。]+$/, "");
  return result;
}

for (const lang of langs) {
  const file = path.join(root, `locales/${lang}.json`);
  const out = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  for (const k of Object.keys(out)) {
    if (!(k in en)) delete out[k]; // sentence removed from English
    else if (!/[.!?:]$/.test(en[k].trim())) out[k] = out[k].replace(/[.]+$/, "");
  }
  const keys = Object.keys(en)
    .filter((k) => !out[k] && !k.startsWith("app.name") && /[A-Za-z]{2,}/.test(en[k]))
    // phone-line sentences first: people who cannot read depend on them most
    .sort((a, b) => Number(!/^(voice|check)\./.test(a)) - Number(!/^(voice|check)\./.test(b)));
  console.log(`\n${lang}: translating ${keys.length} sentences (about ${Math.ceil((keys.length * GAP_MS) / 60000)} min)...`);
  for (const [i, k] of keys.entries()) {
    try {
      out[k] = await translate(en[k], PAIRS[lang]);
      fs.writeFileSync(file, JSON.stringify(out, null, 2) + "\n");
      process.stdout.write(`\n  ${i + 1}/${keys.length} ${k}`);
    } catch (e) {
      console.error(`\n  Failed on "${k}": ${e.message}`);
      if (/^40[13]/.test(String(e.message))) process.exit(1);
    }
  }
  console.log(`\n  Saved ${file}`);
}
console.log("\nDone. Ask a native speaker to read through each file before the demo.");
