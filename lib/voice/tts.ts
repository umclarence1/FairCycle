// Server side: turns text into speech with Khaya, using the phone line's own key (KHAYA_VOICE_API_KEY),
// and keeps every recording on disk so each sentence is generated only once.
import { promises as fs } from "fs";
import path from "path";
import { createHash } from "crypto";
import { normaliseWavBuffer } from "./wav";

const TTS_URL = process.env.KHAYA_TTS_URL || "https://api.khaya.ai/tts/v1/synthesize";
const DIR = process.env.VERCEL ? "/tmp/faircycle-tts" : path.join(process.cwd(), ".data", "tts");
const inFlight = new Map<string, Promise<Buffer | null>>();

// Keys in order of preference: the phone line's own key, then the backup key, then the website key.
// A key that hits Khaya's limit is rested for as long as Khaya asks, and the next key is used meanwhile.
const keys = () => Array.from(new Set([process.env.KHAYA_VOICE_API_KEY, process.env.KHAYA_BACKUP_API_KEY, process.env.KHAYA_API_KEY].filter(Boolean))) as string[];
const restUntil = new Map<string, number>();
export const voiceKey = () => keys()[0];

export class TtsBusy extends Error {}

const fileFor = (text: string, fileLang: string) => path.join(DIR, `${fileLang}-${createHash("sha1").update(text).digest("hex").slice(0, 16)}.wav`);
export async function isRecorded(text: string, fileLang: string) {
  return fs.access(fileFor(text, fileLang)).then(() => true, () => false);
}

export async function speech(text: string, ttsLang: string, fileLang: string, cachedOnly = false): Promise<Buffer | null> {
  const file = path.join(DIR, `${fileLang}-${createHash("sha1").update(text).digest("hex").slice(0, 16)}.wav`);
  try {
    return await fs.readFile(file);
  } catch {
    /* not recorded yet */
  }
  if (!keys().length || cachedOnly) return null;
  // two people asking for the same sentence at once share one Khaya request
  if (inFlight.has(file)) return inFlight.get(file)!;
  const job = (async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      let res: Response | null = null;
      for (const key of keys()) {
        if ((restUntil.get(key) ?? 0) > Date.now()) continue;
        res = await fetch(TTS_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
          body: JSON.stringify({ text, language: ttsLang }),
          signal: ctrl.signal,
        });
        if (res.status !== 429) break;
        let after = 60;
        try {
          after = (await res.clone().json()).detail.retry_after_seconds || after;
        } catch {}
        restUntil.set(key, Date.now() + after * 1000);
      }
      if (!res || res.status === 429) throw new TtsBusy("Khaya busy on every key");
      if (!res.ok || !(res.headers.get("content-type") || "").startsWith("audio")) return null;
      // even out loudness so local-language voices are as clear as the English voice
      const audio = fileLang === "en" ? Buffer.from(await res.arrayBuffer()) : normaliseWavBuffer(Buffer.from(await res.arrayBuffer()));
      await fs.mkdir(DIR, { recursive: true }).catch(() => {});
      await fs.writeFile(file, audio).catch(() => {});
      return audio;
    } finally {
      clearTimeout(timer);
      inFlight.delete(file);
    }
  })();
  inFlight.set(file, job);
  return job;
}

export const wav = (audio: Buffer) =>
  new Response(new Uint8Array(audio), { headers: { "Content-Type": "audio/wav", "Cache-Control": "public, max-age=86400" } });
