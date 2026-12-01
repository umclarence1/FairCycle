import { NextResponse } from "next/server";
import { addDecline } from "@/lib/store";
import { slowDown, tooMany } from "@/lib/guard";
import type { Decline, DeclineReason } from "@/lib/types";

export async function POST(req: Request) {
  if (tooMany(req, "decline", 15)) return slowDown();
  const body = await req.json();
  const reasons: DeclineReason[] = ["price", "distance", "data", "using", "other"];
  const decline: Decline = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    reason: reasons.includes(body.reason) ? body.reason : "other",
    area: body.area ? String(body.area).slice(0, 60) : undefined,
    items: String(body.items || "").slice(0, 200),
    offerMid: Number(body.offerMid) || 0,
  };
  await addDecline(decline);
  return NextResponse.json({ ok: true });
}
