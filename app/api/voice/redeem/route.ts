import { NextResponse } from "next/server";
import { redeem } from "@/lib/points-server";
import { slowDown, tooMany } from "@/lib/guard";
import type { RewardId } from "@/lib/points";

export const dynamic = "force-dynamic";

// Redeem from the on-screen phone (/call). On a real call the phone network's caller ID proves the number
// (the Twilio route redeems directly); here the simulator's "caller's number" stands in for caller ID.
export async function POST(req: Request) {
  if (tooMany(req, "voice-redeem", 10)) return slowDown();
  const { phone, reward } = (await req.json().catch(() => ({}))) as { phone?: string; reward?: RewardId };
  if (!phone || !reward) return NextResponse.json({ ok: false, error: "Missing phone or reward" }, { status: 400 });
  const r = await redeem(phone, reward, null);
  return NextResponse.json(r, { status: r.ok ? 200 : 400 });
}
