import { NextResponse } from "next/server";
import { addPledge, getDB } from "@/lib/store";
import { getPriceContext } from "@/lib/pricing";
import { CATEGORIES, estimate, isComplete, type Answer, type ItemInput } from "@/lib/prices";
import type { HandoverMethod, Pledge } from "@/lib/types";
import { slowDown, tooMany, uniqueRef } from "@/lib/guard";

export const dynamic = "force-dynamic";

// Staff only (checked in middleware.ts): every pledge, for the dashboard.
export async function GET() {
  return NextResponse.json(await getDB());
}

const ANSWERS: Answer[] = ["yes", "no", "unsure"];

// Keeps only the fields and values the price engine knows, so nothing odd from the browser is stored.
function clean(inp: Partial<ItemInput>): ItemInput | null {
  const cat = CATEGORIES.find((c) => c.id === inp.categoryId);
  if (!cat) return null;
  const checks: Record<string, Answer> = {};
  for (const c of cat.checks) {
    const a = inp.checks?.[c.id];
    if (a && ANSWERS.includes(a)) checks[c.id] = a;
  }
  const item: ItemInput = {
    categoryId: cat.id,
    brandId: cat.brands.some((b) => b.id === inp.brandId) ? inp.brandId : undefined,
    ageId: ["lt2", "2to4", "gt4"].includes(String(inp.ageId)) ? inp.ageId : undefined,
    checks,
    qty: cat.quantity ? Math.max(1, Math.min(30, Math.round(Number(inp.qty) || 1))) : undefined,
    customName: inp.customName ? String(inp.customName).slice(0, 60) : undefined,
    note: inp.note ? String(inp.note).slice(0, 300) : undefined,
  };
  return isComplete(item) ? item : null;
}

export async function POST(req: Request) {
  if (tooMany(req, "pledge", 15)) return slowDown();
  const body = await req.json();
  const name = String(body.name || "").trim().slice(0, 80);
  const phone = String(body.phone || "").trim().slice(0, 20);
  const area = String(body.area || "").trim().slice(0, 60);
  const method = (["dropoff", "collection", "pickup"].includes(body.method) ? body.method : "dropoff") as HandoverMethod;
  const inputs = (Array.isArray(body.items) ? body.items : []).slice(0, 20).map(clean).filter(Boolean) as ItemInput[];

  if (!inputs.length || !name || !phone || !area) {
    return NextResponse.json({ error: "Missing items, name, phone or area" }, { status: 400 });
  }

  // Prices are worked out again on the server with the current price table, so nobody can change them in the browser.
  const ctx = await getPriceContext();
  const items = inputs.map((inp) => ({ ...inp, estimate: estimate(inp, ctx) }));
  const db = await getDB();
  const pledge: Pledge = {
    id: crypto.randomUUID(),
    ref: uniqueRef(db.pledges),
    createdAt: new Date().toISOString(),
    name,
    phone,
    area,
    method,
    items,
    totalLow: items.reduce((s, it) => s + it.estimate.low, 0),
    totalHigh: items.reduce((s, it) => s + it.estimate.high, 0),
    totalKg: +items.reduce((s, it) => s + it.estimate.weightKg, 0).toFixed(2),
    points: items.reduce((s, it) => s + it.estimate.points, 0),
    referredBy: body.referredBy ? String(body.referredBy).trim().toUpperCase().slice(0, 20) : undefined,
    channel: "web",
    status: "pending",
  };
  await addPledge(pledge);
  // How many open Collection Day pledges this area now has, so the confirmation screen can show progress
  // without the browser ever downloading other people's pledges.
  const areaCount = [pledge, ...db.pledges].filter((x) => x.area === area && x.method === "collection" && x.status !== "collected").length;
  return NextResponse.json({ ...pledge, areaCount });
}
