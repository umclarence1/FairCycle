// Voice clean-up for the phone line. Khaya's local-language voices sometimes drag out or repeat the end of a
// recording, and each request gives a different take. This script measures every recording against how long
// its words should take, and for the ones that are clearly too long it asks Khaya for new takes and keeps the
// one closest to a natural length. Run after scripts/record-voice.mjs (the app does not need to be running):
//   node scripts/clean-voice.mjs            (dag, gur, kus, twi)    or    node scripts/clean-voice.mjs dag
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).map((l) => l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map((m) => [m[1], m[2]]));
const KEYS = [...new Set([env.KHAYA_VOICE_API_KEY, env.KHAYA_BACKUP_API_KEY, env.KHAYA_API_KEY].filter(Boolean))];
const TTS = { dag: "dag", gur: "gur", kus: "kus", twi: "twi" };
const en = JSON.parse(fs.readFileSync("locales/en.json", "utf8"));
const langs = process.argv[2] ? [process.argv[2]] : Object.keys(TTS);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// same cutting as lib/voice/sentences.ts: sentences, then the words between numbers
const sentences = (t) => t.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter((x) => /[^\s.!?,;:'"“”‘’-]/.test(x));
const pieces = (s) => s.split(/(\d+)/).filter((x) => x && !/^\d+$/.test(x)).map((x) => x.replace(/^[\s,.;:]+|[\s,;:]+$/g, "")).filter((x) => /[^\s.!?,;:'"“”‘’-]/.test(x));
const fileFor = (lang, text) => path.join(".data", "tts", `${lang}-${crypto.createHash("sha1").update(text).digest("hex").slice(0, 16)}.wav`);

// seconds of actual speech in a WAV (from first to last voiced 25 ms frame)
function speechSeconds(buf) {
  let i = 12, fmt, data;
  while (i + 8 <= buf.length) {
    const id = buf.toString("ascii", i, i + 4), size = buf.readUInt32LE(i + 4);
    if (id === "fmt ") fmt = { tag: buf.readUInt16LE(i + 8), ch: buf.readUInt16LE(i + 10), rate: buf.readUInt32LE(i + 12), bits: buf.readUInt16LE(i + 22) };
    if (id === "data") data = buf.subarray(i + 8, i + 8 + size);
    i += 8 + size + (size & 1);
  }
  if (!fmt || !data) return null;
  const n = fmt.tag === 3 ? data.length / 4 : data.length / 2;
  const sample = (k) => (fmt.tag === 3 ? data.readFloatLE(k * 4) : data.readInt16LE(k * 2) / 32768);
  const frame = Math.floor(fmt.rate * 0.025), frames = Math.floor(n / fmt.ch / frame), env = [];
  for (let f = 0; f < frames; f++) {
    let s = 0;
    for (let k = 0; k < frame; k++) s += sample((f * frame + k) * fmt.ch) ** 2;
    env.push(Math.sqrt(s / frame));
  }
  const thr = Math.max(Math.max(...env) * 0.06, 1e-3);
  const first = env.findIndex((e) => e > thr), last = env.length - 1 - [...env].reverse().findIndex((e) => e > thr);
  return first < 0 ? 0 : (last - first + 1) * 0.025;
}

const rest = new Map();
async function take(text, lang) {
  for (let attempt = 0; attempt < 15; attempt++) {
    const key = KEYS.find((k) => (rest.get(k) ?? 0) < Date.now());
    if (!key) {
      await sleep(5000);
      continue;
    }
    const res = await fetch("https://api.khaya.ai/tts/v1/synthesize", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ text, language: TTS[lang] }),
    });
    if (res.status === 429) {
      const after = (await res.json().catch(() => ({})))?.detail?.retry_after_seconds ?? 20;
      rest.set(key, Date.now() + (after + 1) * 1000);
      continue;
    }
    if (!res.ok) return null;
    await sleep(1500);
    return Buffer.from(await res.arrayBuffer());
  }
  return null;
}

for (const lang of langs) {
  if (!fs.existsSync(`locales/${lang}.json`)) continue;
  const d = JSON.parse(fs.readFileSync(`locales/${lang}.json`, "utf8"));
  const items = [];
  for (const k of Object.keys(en)) {
    if (!/^(voice|check)\./.test(k) || !d[k]) continue;
    for (const s of sentences(d[k])) for (const p of pieces(s)) {
      const f = fileFor(lang, p);
      if (fs.existsSync(f)) items.push({ key: k, text: p, file: f, secs: speechSeconds(fs.readFileSync(f)) });
    }
  }
  const rates = items.filter((x) => x.secs).map((x) => x.secs / x.text.length).sort((a, b) => a - b);
  if (!rates.length) continue;
  const perLetter = rates[Math.floor(rates.length / 2)];
  const expected = (t) => Math.max(0.5, t.length * perLetter);
  const tooLong = (x) => x.secs > Math.max(expected(x.text) * 1.6, expected(x.text) + 0.6);
  const bad = items.filter(tooLong);
  console.log(`\n${lang}: ${items.length} recordings checked, ${bad.length} drawn out`);
  for (const x of bad) {
    let best = { buf: fs.readFileSync(x.file), secs: x.secs };
    for (let t = 0; t < 4 && best.secs > Math.max(expected(x.text) * 1.3, expected(x.text) + 0.3); t++) {
      const buf = await take(x.text, lang);
      const secs = buf && speechSeconds(buf);
      if (secs && Math.abs(secs - expected(x.text)) < Math.abs(best.secs - expected(x.text))) best = { buf, secs };
    }
    if (best.secs < x.secs) fs.writeFileSync(x.file, best.buf);
    console.log(`  ${best.secs < x.secs ? "fixed" : "kept "} ${x.secs.toFixed(1)}s -> ${best.secs.toFixed(1)}s  ${x.text}`);
  }
}
console.log("\nDone.");
