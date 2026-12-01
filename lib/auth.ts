// Sign-in for AppCyclers staff (dashboard) and for native-speaker reviewers (translation page).
// Passwords live only on the server: STAFF_PASSWORD and REVIEWER_PASSWORD in .env.local or Vercel.
// After signing in, the browser keeps a cookie holding a hash of the password, which the server checks on
// every protected page and API call. Changing a password signs those people out.

export type Role = "staff" | "reviewer";
export const COOKIE: Record<Role, string> = { staff: "fc_staff", reviewer: "fc_review" };
export const STAFF_COOKIE = COOKIE.staff;
export const SESSION_MAX_AGE = 60 * 60 * 12; // 12 hours

const passwordFor = (role: Role) => (role === "staff" ? process.env.STAFF_PASSWORD : process.env.REVIEWER_PASSWORD);

export async function roleToken(role: Role): Promise<string | null> {
  const pw = passwordFor(role);
  if (!pw) return null;
  const secret = process.env.STAFF_SECRET || "faircycle-staff-v1";
  const data = new TextEncoder().encode(`${secret}:${role}:${pw}`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

function sameText(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function hasRole(role: Role, cookieValue: string | undefined): Promise<boolean> {
  const expected = await roleToken(role);
  return Boolean(expected && cookieValue && sameText(cookieValue, expected));
}

export const isStaffCookie = (v: string | undefined) => hasRole("staff", v);

// Which role this password belongs to (staff first), or null.
export function roleForPassword(password: string): Role | null {
  for (const role of ["staff", "reviewer"] as Role[]) {
    const pw = passwordFor(role);
    if (pw && sameText(password, pw)) return role;
  }
  return null;
}
