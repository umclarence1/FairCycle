import { NextResponse } from "next/server";
import { baseUrl, toE164, twilioEnabled } from "@/lib/voice/twilio";
import { encodeState, start, type Mode } from "@/lib/voice/flow";

export const dynamic = "force-dynamic";

// Is "Call my phone" available? (Needs a Twilio account and a public web address.)
export async function GET() {
  return NextResponse.json({ enabled: twilioEnabled() });
}

const recent = new Map<string, number>(); // one call per number per minute

// Starts a real call: Twilio rings the person's phone and runs the same call engine as the on-screen phone.
export async function POST(req: Request) {
  if (!twilioEnabled()) return NextResponse.json({ error: "Phone calls are not set up on this server." }, { status: 501 });
  const body = (await req.json().catch(() => ({}))) as { to?: string; mode?: Mode };
  const to = toE164(String(body.to || ""));
  if (!to) return NextResponse.json({ error: "Enter a Ghana phone number, for example 024 000 0000." }, { status: 400 });
  const last = recent.get(to) ?? 0;
  if (Date.now() - last < 60_000) return NextResponse.json({ error: "Please wait a minute before calling this number again." }, { status: 429 });
  recent.set(to, Date.now());

  const mode: Mode = body.mode === "full" ? "full" : "pitch";
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const url = `${baseUrl()}/api/voice/twilio/step?first=1&to=${encodeURIComponent(to)}&s=${encodeState(start(mode).state)}`;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls.json`, {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ To: to, From: process.env.TWILIO_FROM_NUMBER!, Url: url, Method: "POST" }),
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}));
    return NextResponse.json({ error: `Twilio could not place the call: ${(detail as { message?: string }).message || res.status}` }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
