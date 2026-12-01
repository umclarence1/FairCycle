import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, hasRole } from "@/lib/auth";

// - Dashboard and staff APIs: AppCyclers staff only.
// - Translation review page and saving translations: native-speaker reviewers or staff.
// Customers can still create pledges (POST /api/pledges), read translations and prices, and record a "not now".
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const method = req.method;
  if (pathname === "/api/pledges" && method === "POST") return NextResponse.next();
  if (pathname === "/api/translations" && method === "GET") return NextResponse.next();

  const staff = await hasRole("staff", req.cookies.get(COOKIE.staff)?.value);
  const reviewer = staff || (await hasRole("reviewer", req.cookies.get(COOKIE.reviewer)?.value));
  const reviewArea = pathname.startsWith("/review") || pathname.startsWith("/api/translations");
  if (staff || (reviewArea && reviewer)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Sign-in required" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/staff/login";
  url.search = `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/dashboard/:path*", "/review/:path*", "/api/pledges", "/api/pledges/:path*", "/api/reset", "/api/schedule", "/api/translations"],
};
