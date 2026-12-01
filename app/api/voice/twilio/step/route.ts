import { baseUrl, validSignature, xml } from "@/lib/voice/twilio";
import { decodeState, encodeState, start, step, type CallState, type Say, type Turn } from "@/lib/voice/flow";
import { speechPieces, splitSentences } from "@/lib/voice/sentences";
import en from "@/locales/en.json";

const EN = en as Record<string, string>;
import { getPriceContext } from "@/lib/pricing";
import { saveCall } from "@/lib/voice/save";
import { entries } from "@/lib/translations";
import { account, redeem } from "@/lib/points-server";

export const dynamic = "force-dynamic";

const digitsOnly = (s: string) => s.replace(/\D/g, "").replace(/^233/, "0");

// Twilio calls this after every key press. It runs one step of the call engine and answers with TwiML:
// which recordings to play and what to listen for next. The call state travels in the URL (?s=...).
export async function POST(req: Request) {
  const url = new URL(req.url);
  const publicUrl = baseUrl() + url.pathname + url.search; // the exact URL Twilio signed
  const form = await req.formData();
  const params: Record<string, string> = {};
  form.forEach((v, k) => (params[k] = String(v)));
  if (!validSignature(req.headers.get("x-twilio-signature"), publicUrl, params)) return new Response("Bad signature", { status: 403 });

  const to = url.searchParams.get("to") || params.To || "";
  let state: CallState;
  try {
    state = decodeState(url.searchParams.get("s") || "");
  } catch {
    return twiml(`<Say>Sorry, something went wrong. Goodbye.</Say><Hangup/>`);
  }
  const ctx = await getPriceContext();
  let turn: Turn =
    url.searchParams.get("first") === "1"
      ? { ...start(state.mode), state }
      : step(state, params.Digits !== undefined && state.node === "POINTS_ASK" ? { digits: params.Digits } : params.Digits ? { digit: params.Digits } : { timeout: true }, ctx);

  // Saving and looking up happen right here, then the call carries on.
  let guard = 0;
  while ((turn.expect.type === "save" || turn.expect.type === "lookup" || turn.expect.type === "redeem") && guard++ < 3) {
    if (turn.expect.type === "save") {
      const r = await saveCall(turn.state, to);
      turn = step(turn.state, r && "ref" in r ? { saved: r } : {}, ctx);
    } else if (turn.expect.type === "lookup") {
      const a = await account(turn.expect.phone);
      turn = step(turn.state, { points: { available: a.balance.available, found: a.mine.length > 0 || a.ledger.length > 0 } }, ctx);
    } else {
      // on a real call the network's caller ID proves the number, so only the caller's own points can be redeemed
      const r = digitsOnly(turn.expect.phone) === digitsOnly(to) ? await redeem(to, turn.expect.reward, null) : { ok: false };
      turn = step(turn.state, { redeemed: { ok: r.ok } }, ctx);
    }
  }

  // which sentences exist in each language used in this turn (the language menu uses several)
  const langs = Array.from(new Set(turn.say.flatMap((s) => (s.kind === "prompt" ? [s.lang ?? turn.state.lang] : [])))).filter((l) => l !== "en");
  const translated: Record<string, Record<string, { text: string }>> = {};
  for (const l of langs) translated[l] = await entries(l);
  const plays = (await Promise.all(turn.say.map((s) => play(s, turn.state.lang, translated)))).join("");
  const next = `${baseUrl()}/api/voice/twilio/step?to=${encodeURIComponent(to)}&s=${encodeState(turn.state)}`;

  switch (turn.expect.type) {
    case "key":
      return twiml(`<Gather input="dtmf" numDigits="1" timeout="6" actionOnEmptyResult="true" method="POST" action="${xml(next)}">${plays}</Gather><Redirect method="POST">${xml(next)}</Redirect>`);
    case "digits":
      return twiml(`<Gather input="dtmf" finishOnKey="#" numDigits="13" timeout="10" actionOnEmptyResult="true" method="POST" action="${xml(next)}">${plays}</Gather>`);
    case "auto":
      return twiml(`${plays}<Redirect method="POST">${xml(next)}</Redirect>`);
    default:
      return twiml(`${plays}<Hangup/>`);
  }
}

// English (welcome, amounts, dates, reference numbers, untranslated sentences): Twilio's own English voice, slowed down.
// Local languages: Khaya recordings, one sentence at a time with a one-second break after each option.
const sayEn = (t: string) => `<Say voice="Polly.Amy" language="en-GB"><prosody rate="88%">${xml(t)}</prosody></Say><Pause length="1"/>`;

async function play(s: Say, lang: string, translated: Record<string, Record<string, { text: string }>>) {
  if (s.kind === "en") return sayEn(s.text);
  const l = s.lang ?? lang;
  const local = l !== "en" ? translated[l]?.[s.key]?.text : undefined;
  if (!local) return splitSentences(EN[s.key] ?? "").map(sayEn).join("");
  // numbers inside a sentence are said by the English voice (Khaya cannot read numerals cleanly)
  return splitSentences(local)
    .map(
      (sentence, i) =>
        speechPieces(sentence)
          .map((p, j) =>
            p.kind === "num"
              ? `<Say voice="Polly.Amy" language="en-GB">${xml(p.text)}</Say>`
              : `<Play>${xml(`${baseUrl()}/api/speak?lang=${l}&key=${encodeURIComponent(s.key)}&part=${i}&piece=${j}`)}</Play>`,
          )
          .join("") + `<Pause length="1"/>`,
    )
    .join("");
}

const twiml = (body: string) => new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`, { headers: { "Content-Type": "text/xml" } });
