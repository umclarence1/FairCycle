import { NextResponse } from "next/server";
import { COOKIE, SESSION_MAX_AGE, roleForPassword, roleToken } from "@/lib/auth";

// One sign-in for both AppCyclers staff and native-speaker reviewers; the password decides which.
export async function POST(req: Request) {
  if (!process.env.STAFF_PASSWORD && !process.env.REVIEWER_PASSWORD) {
    return NextResponse.json({ error: "Sign-in is not set up. Add STAFF_PASSWORD to the server settings." }, { status: 501 });
  }
  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  const role = roleForPassword(String(password || ""));
  if (!role) {
    await new Promise((r) => setTimeout(r, 800)); // slows down password guessing
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true, role });
  res.cookies.set(COOKIE[role], (await roleToken(role))!, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  for (const name of Object.values(COOKIE)) res.cookies.set(name, "", { httpOnly: true, path: "/", maxAge: 0 });
  return res;
}
