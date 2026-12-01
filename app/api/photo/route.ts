import { NextResponse } from "next/server";
import { getDB, updatePledge } from "@/lib/store";
import { slowDown, tooMany } from "@/lib/guard";

const digits = (s: string) => s.replace(/\D/g, "").replace(/^233/, "0");

// After confirming, a customer can send a photo of an item so AppCyclers can confirm the price before collection.
// The pledge id and phone number must match, so nobody can add photos to someone else's pledge.
export async function POST(req: Request) {
  if (tooMany(req, "photo", 20)) return slowDown();
  const { id, phone, index, photo } = (await req.json().catch(() => ({}))) as { id?: string; phone?: string; index?: number; photo?: string };
  if (typeof photo !== "string" || !photo.startsWith("data:image/") || photo.length > 450_000) {
    return NextResponse.json({ error: "Photo missing or too large" }, { status: 400 });
  }
  const db = await getDB();
  const p = db.pledges.find((x) => x.id === id);
  if (!p || digits(p.phone) !== digits(String(phone || ""))) return NextResponse.json({ error: "Pledge not found" }, { status: 404 });
  const i = Math.max(0, Math.min(p.items.length - 1, Number(index) || 0));
  const items = p.items.map((it, k) => (k === i ? { ...it, photo } : it));
  await updatePledge(p.id, { items });
  return NextResponse.json({ ok: true });
}
