import { NextResponse } from "next/server";
import { getKV, setKV } from "@/lib/store";
import { nextSaturday } from "@/lib/areas";

export const dynamic = "force-dynamic";

type Scheduled = Record<string, { date: string; at: string }>;

// Staff only (middleware.ts): Collection Days AppCyclers has scheduled, by area.
export async function GET() {
  return NextResponse.json((await getKV<Scheduled>("scheduled")) ?? {});
}

export async function POST(req: Request) {
  const { area } = (await req.json().catch(() => ({}))) as { area?: string };
  if (!area || area.length > 60) return NextResponse.json({ error: "Missing area" }, { status: 400 });
  const all = (await getKV<Scheduled>("scheduled")) ?? {};
  all[area] = { date: nextSaturday(), at: new Date().toISOString() };
  await setKV("scheduled", all);
  return NextResponse.json(all);
}
