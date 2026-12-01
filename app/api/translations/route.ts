import { NextResponse } from "next/server";
import { entries, saveReviewed, summary } from "@/lib/translations";
import { getLanguage } from "@/lib/languages";

export const dynamic = "force-dynamic";

// Public: GET ?lang=dag gives the app's text in that language; GET without lang gives how complete each language is.
export async function GET(req: Request) {
  const lang = new URL(req.url).searchParams.get("lang");
  if (!lang) return NextResponse.json(await summary());
  if (!getLanguage(lang) || lang === "en") return NextResponse.json({ error: "Unknown language" }, { status: 400 });
  return NextResponse.json(await entries(lang));
}

// Reviewers and staff only (middleware.ts): save native-speaker translations.
// Body: { lang, texts: { key: text } , status?: "checked" | "machine" }
export async function PUT(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { lang?: string; texts?: Record<string, string>; status?: "checked" | "machine" };
  if (!body.lang || !getLanguage(body.lang) || body.lang === "en" || !body.texts) {
    return NextResponse.json({ error: "Missing language or texts" }, { status: 400 });
  }
  await saveReviewed(body.lang, body.texts, body.status === "machine" ? "machine" : "checked");
  return NextResponse.json(await entries(body.lang));
}
