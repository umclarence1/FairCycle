import { NextResponse } from "next/server";
import en from "@/locales/en.json";
import { entries } from "@/lib/translations";
import { isRecorded } from "@/lib/voice/tts";
import { speechPieces, splitSentences } from "@/lib/voice/sentences";

export const dynamic = "force-dynamic";

const LANGS = ["dag", "gur", "kus", "twi"];
const KEYS = Object.keys(en).filter((k) => /^(voice|check)\./.test(k));

// How much of each phone-line language can be heard right now: a sentence counts if its newest
// (number-free) recording, an older whole-sentence recording, or an older whole-prompt recording exists.
// Only checks files on disk, so it never uses Khaya's allowance.
export async function GET() {
  const out: Record<string, { sentences: number; audible: number; newest: number }> = {};
  for (const lang of LANGS) {
    const tr = await entries(lang);
    let sentences = 0, audible = 0, newest = 0;
    for (const k of KEYS) {
      const text = tr[k]?.text;
      if (!text) continue;
      const whole = await isRecorded(text, lang);
      for (const part of splitSentences(text)) {
        sentences++;
        const locals = speechPieces(part).filter((p) => p.kind === "local");
        const fresh = locals.length > 0 && (await Promise.all(locals.map((p) => isRecorded(p.text, lang)))).every(Boolean);
        if (fresh) newest++;
        if (fresh || whole || (await isRecorded(part, lang))) audible++;
      }
    }
    out[lang] = { sentences, audible, newest };
  }
  return NextResponse.json(out);
}
