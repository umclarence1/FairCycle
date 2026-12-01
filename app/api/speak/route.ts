import en from "@/locales/en.json";
import { entries } from "@/lib/translations";
import { getLanguage } from "@/lib/languages";
import { TtsBusy, speech, wav } from "@/lib/voice/tts";
import { speechPieces, splitSentences } from "@/lib/voice/sentences";

export const dynamic = "force-dynamic";

// Speaks one sentence of the app in a language (phone line and translators' review page).
// Only sentences that exist in the app can be spoken (?lang=dag&key=voice.item), so the key cannot be used for other text.
// ?part=2 speaks only the third sentence, so the phone line can pause between options.
// &piece=0 speaks only the words before the first number (numbers are said by the English voice, never by Khaya).
// 404 = no translation yet (or no such sentence): the phone line then uses English.
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const lang = getLanguage(params.get("lang") || "");
  const key = params.get("key") || "";
  if (!lang?.tts || !(key in en)) return new Response("Unknown sentence", { status: 400 });
  const full = lang.code === "en" ? (en as Record<string, string>)[key] : (await entries(lang.code))[key]?.text;
  if (!full) return new Response("Not translated yet", { status: 404 });
  const partParam = params.get("part");
  const pieceParam = params.get("piece");
  let text = partParam === null ? full : splitSentences(full)[Number(partParam)];
  if (!text) return new Response("No such sentence", { status: 404 });
  if (pieceParam !== null) {
    const piece = speechPieces(text)[Number(pieceParam)];
    if (!piece) return new Response("No such piece", { status: 404 });
    if (piece.kind === "num") return new Response("Numbers are spoken by the English voice", { status: 422 });
    text = piece.text;
  }
  try {
    // ?cached=1: only play what is already recorded (test calls never use Khaya's hourly allowance)
    const audio = await speech(text, lang.tts, lang.code, params.get("cached") === "1");
    if (!audio && params.get("cached") === "1") return new Response("Not recorded yet", { status: 404 });
    return audio ? wav(audio) : new Response("Speech not available", { status: 502 });
  } catch (e) {
    return new Response("Speech busy", { status: e instanceof TtsBusy ? 429 : 502 });
  }
}
