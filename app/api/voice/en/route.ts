import { TtsBusy, speech, wav } from "@/lib/voice/tts";

export const dynamic = "force-dynamic";

// Short English speech for the parts of a call that change: amounts ("two hundred and ten cedis"),
// reference numbers ("F, C, one, zero, two, seven") and dates. Only letters, digits, spaces, commas and
// hyphens, up to 80 characters, so this cannot be used to speak arbitrary text.
// ?cached=1 only returns a recording that already exists (the phone then builds the amount from single words).
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const text = (params.get("text") || "").trim();
  const cachedOnly = params.get("cached") === "1";
  if (!text || text.length > 80 || !/^[A-Za-z0-9 ,\-]+$/.test(text)) return new Response("Not allowed", { status: 400 });
  try {
    const audio = await speech(text, "eng", "en", cachedOnly);
    return audio ? wav(audio) : new Response(cachedOnly ? "Not recorded yet" : "Speech not available", { status: cachedOnly ? 404 : 502 });
  } catch (e) {
    return new Response("Speech busy", { status: e instanceof TtsBusy ? 429 : 502 });
  }
}
