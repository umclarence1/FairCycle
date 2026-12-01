import { NextResponse } from "next/server";
import { slowDown, tooMany } from "@/lib/guard";
import { account, redeem, transfer } from "@/lib/points-server";
import type { RewardId } from "@/lib/points";

export const dynamic = "force-dynamic";

// Customer points account: only this phone number's own hand-overs, points movements and balance.
// Friends' details are never returned, only how many handed over with this person's code.
export async function GET(req: Request) {
  if (tooMany(req, "points", 30)) return slowDown(); // stops guessing many phone numbers
  const phone = new URL(req.url).searchParams.get("phone") || "";
  if (phone.replace(/\D/g, "").length < 9) return NextResponse.json({ error: "Enter your full phone number" }, { status: 400 });
  const a = await account(phone);
  return NextResponse.json({
    pledges: a.mine.map((p) => ({
      id: p.id,
      ref: p.ref,
      createdAt: p.createdAt,
      collectedAt: p.status === "collected" ? p.updatedAt ?? p.createdAt : undefined,
      itemCount: p.items.length,
      status: p.status,
      points: p.points,
      totalLow: p.totalLow,
      totalHigh: p.totalHigh,
      confirmedPrice: p.confirmedPrice,
      finalPrice: p.finalPrice,
    })),
    referrals: a.friends.length,
    ledger: a.ledger.map((l) => ({ id: l.id, at: l.at, points: l.points, kind: l.kind, reward: l.reward, other: l.other ? `•••${l.other.slice(-3)}` : undefined })),
    code: a.code,
    balance: a.balance,
  });
}

// Redeem a reward or send points. The person confirms with one of their reference numbers (like a PIN).
export async function POST(req: Request) {
  if (tooMany(req, "points-action", 10)) return slowDown();
  const b = (await req.json().catch(() => ({}))) as { action?: string; phone?: string; ref?: string; reward?: RewardId; to?: string; points?: number };
  if (!b.phone || !b.ref) return NextResponse.json({ error: "Phone number and reference number are needed." }, { status: 400 });
  const r =
    b.action === "redeem"
      ? await redeem(b.phone, b.reward as RewardId, b.ref)
      : b.action === "transfer"
        ? await transfer(b.phone, String(b.to || ""), Number(b.points), b.ref)
        : ({ ok: false, error: "Unknown action." } as const);
  return NextResponse.json(r, { status: r.ok ? 200 : 400 });
}
