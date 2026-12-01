import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getPriceContext, PRICES_KEY } from "@/lib/pricing";
import { setKV } from "@/lib/store";
import { STAFF_COOKIE, isStaffCookie } from "@/lib/auth";
import { CATEGORIES, type PriceSettings } from "@/lib/prices";

export const dynamic = "force-dynamic";

// Public: the price check needs AppCyclers' current prices and learned corrections to show the same estimate
// the server will record. Contains no personal data.
export async function GET() {
  return NextResponse.json(await getPriceContext());
}

// Staff only: save AppCyclers' price table.
export async function PUT(req: Request) {
  if (!(await isStaffCookie(cookies().get(STAFF_COOKIE)?.value))) {
    return NextResponse.json({ error: "Staff sign-in required" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as PriceSettings;
  const num = (v: unknown, max: number) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 && n <= max ? n : undefined;
  };
  const clean: PriceSettings = { categories: {} };
  const share = num(body.share, 0.95);
  const scrapPayShare = num(body.scrapPayShare, 0.95);
  if (share !== undefined && share >= 0.1) clean.share = share;
  if (scrapPayShare !== undefined && scrapPayShare >= 0.1) clean.scrapPayShare = scrapPayShare;
  for (const cat of CATEGORIES) {
    const c = body.categories?.[cat.id];
    if (!c) continue;
    const out: NonNullable<PriceSettings["categories"]>[typeof cat.id] = {};
    const kg = num(c.scrapPerKg, 10_000);
    if (kg !== undefined) out.scrapPerKg = kg;
    for (const b of cat.brands) {
      const v = num(c.brands?.[b.id], 200_000);
      if (v !== undefined) (out.brands ??= {})[b.id] = v;
    }
    for (const ch of cat.checks) {
      const v = num(c.repairs?.[ch.id], 50_000);
      if (v !== undefined) (out.repairs ??= {})[ch.id] = v;
    }
    clean.categories![cat.id] = out;
  }
  await setKV(PRICES_KEY, clean);
  return NextResponse.json(await getPriceContext());
}
