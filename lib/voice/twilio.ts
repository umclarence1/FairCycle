// Server side helpers for real phone calls through Twilio ("Call my phone").
import { createHmac, timingSafeEqual } from "crypto";

export const twilioEnabled = () =>
  Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER && process.env.PUBLIC_BASE_URL);

export const baseUrl = () => (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");

// Ghana numbers: 024 555 0101 -> +233245550101
export function toE164(raw: string): string | null {
  const d = raw.replace(/[^\d+]/g, "");
  if (/^\+233\d{9}$/.test(d)) return d;
  if (/^233\d{9}$/.test(d)) return "+" + d;
  if (/^0\d{9}$/.test(d)) return "+233" + d.slice(1);
  if (/^\+\d{8,15}$/.test(d)) return d; // other countries, e.g. a verified test number
  return null;
}

// Twilio signs every webhook: HMAC-SHA1 of the full URL plus the POST fields sorted by name.
export function validSignature(signature: string | null, url: string, params: Record<string, string>): boolean {
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!token || !signature) return false;
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  const expected = createHmac("sha1", token).update(data).digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
