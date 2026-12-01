import { NextResponse } from "next/server";
import { getDB, updatePledge } from "@/lib/store";
import { collectedPoints } from "@/lib/points";
import type { PledgeStatus } from "@/lib/types";

// AppCyclers staff confirm a price (from the photo or a call) or record the final price after inspection.
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const body = await req.json();
  const status: PledgeStatus | undefined = ["pending", "confirmed", "collected"].includes(body.status) ? body.status : undefined;
  const num = (v: unknown) => (v === undefined || v === null || v === "" ? undefined : Math.max(0, Math.round(Number(v)) || 0));
  // Like MTN counting real spending: once collected, points follow the price actually paid.
  const finalPrice = num(body.finalPrice);
  let points: number | undefined;
  if (status === "collected" && finalPrice !== undefined) {
    const p = (await getDB()).pledges.find((x) => x.id === params.id);
    if (p) points = collectedPoints(p.items, finalPrice);
  }
  const updated = await updatePledge(params.id, {
    ...(points !== undefined ? { points } : {}),
    ...(status ? { status } : {}),
    ...(num(body.confirmedPrice) !== undefined ? { confirmedPrice: num(body.confirmedPrice) } : {}),
    ...(num(body.finalPrice) !== undefined ? { finalPrice: num(body.finalPrice) } : {}),
    ...(body.staffNote !== undefined ? { staffNote: String(body.staffNote).slice(0, 200) } : {}),
  });
  if (!updated) return NextResponse.json({ error: "Pledge not found" }, { status: 404 });
  return NextResponse.json(updated);
}
