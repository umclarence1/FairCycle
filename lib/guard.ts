// Small protections for the public endpoints (pledges, photos, points lookup, phone line).
import type { Pledge } from "./types";

// A reference number nobody else has, e.g. FC-4821.
export function uniqueRef(existing: Pledge[]): string {
  const taken = new Set(existing.map((p) => p.ref));
  for (let i = 0; i < 50; i++) {
    const ref = `FC-${1000 + Math.floor(Math.random() * 9000)}`;
    if (!taken.has(ref)) return ref;
  }
  return `FC-${Date.now().toString().slice(-6)}`;
}

// At most `max` requests per visitor per window, kept in memory (enough to stop someone flooding the demo).
const hits = new Map<string, number[]>();
export function tooMany(req: Request, bucket: string, max = 20, windowMs = 10 * 60_000): boolean {
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > max;
}

export const slowDown = () => new Response(JSON.stringify({ error: "Too many requests. Please try again in a few minutes." }), { status: 429, headers: { "Content-Type": "application/json" } });
