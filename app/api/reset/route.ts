import { NextResponse } from "next/server";
import { resetDemo } from "@/lib/store";

// Resets the local demo data (does nothing when Supabase is connected).
export async function POST() {
  await resetDemo();
  return NextResponse.json({ ok: true });
}
