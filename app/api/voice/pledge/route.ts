import { NextResponse } from "next/server";
import { saveCall } from "@/lib/voice/save";
import type { CallState } from "@/lib/voice/flow";
import { slowDown, tooMany } from "@/lib/guard";

export const dynamic = "force-dynamic";

// The on-screen phone (/call) sends the finished call here. Creates a phone-line pledge or a "not now".
export async function POST(req: Request) {
  if (tooMany(req, "voice-pledge", 15)) return slowDown();
  const body = (await req.json().catch(() => ({}))) as { state?: CallState; phone?: string };
  if (!body.state || !Array.isArray(body.state.items)) return NextResponse.json({ error: "Missing call" }, { status: 400 });
  const result = await saveCall(body.state, String(body.phone || ""));
  if (!result) return NextResponse.json({ error: "Nothing to save" }, { status: 400 });
  return NextResponse.json(result);
}
