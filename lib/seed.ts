// Demo data so the dashboard is not empty on first run.
// Lamashegu starts one pledge short of a Collection Day, so one live pledge on stage triggers the alert.
import { estimate, type ItemInput } from "./prices";
import { collectedPoints } from "./points";
import type { DB, Decline, HandoverMethod, Pledge } from "./types";

const Y = "yes" as const, N = "no" as const;
const people: [string, string, string, HandoverMethod, ItemInput[]][] = [
  ["Abdul-Rahman I.", "024 555 0101", "Lamashegu", "collection", [{ categoryId: "phone", brandId: "tecno", ageId: "2to4", checks: { on: Y, screen: N, charge: Y, battery: Y } }]],
  ["Fati M.", "055 555 0102", "Lamashegu", "collection", [{ categoryId: "laptop", brandId: "hp", ageId: "gt4", checks: { on: Y, screen: Y, charge: Y, keyboard: Y } }, { categoryId: "small", qty: 3 }]],
  ["Yakubu S.", "020 555 0103", "Lamashegu", "collection", [{ categoryId: "tv", brandId: "old", ageId: "gt4", checks: { glass: Y, on: N } }]],
  ["Memunatu A.", "054 555 0104", "Lamashegu", "collection", [{ categoryId: "phone", brandId: "itel", ageId: "gt4", checks: { on: N, charge: N } }, { categoryId: "battery", brandId: "solar", qty: 1 }]],
  ["Kofi A.", "024 555 0105", "UDS City Campus", "dropoff", [{ categoryId: "laptop", brandId: "dell", ageId: "2to4", checks: { on: N, charge: Y } }]],
  ["Ama B.", "050 555 0106", "UDS City Campus", "dropoff", [{ categoryId: "phone", brandId: "samsung", ageId: "2to4", checks: { on: Y, screen: Y, charge: N, battery: Y } }]],
  ["Issah K.", "027 555 0107", "Aboabo", "collection", [{ categoryId: "appliance", brandId: "fan", ageId: "gt4", checks: { works: N } }, { categoryId: "appliance", brandId: "radio", ageId: "gt4", checks: { works: Y } }]],
  ["Hawa D.", "024 555 0108", "Aboabo", "collection", [{ categoryId: "phone", brandId: "infinix", ageId: "2to4", checks: { on: Y, screen: Y, charge: Y, battery: N } }]],
  ["Kalpohin JHS", "037 555 0109", "Kalpohin", "pickup", [
    { categoryId: "laptop", brandId: "desktop", ageId: "gt4", checks: { on: N, charge: Y } },
    { categoryId: "laptop", brandId: "desktop", ageId: "gt4", checks: { on: Y, screen: Y, charge: Y, keyboard: Y } },
    { categoryId: "tv", brandId: "monitor", ageId: "gt4", checks: { glass: Y, on: Y, picture: N } },
    { categoryId: "printer", brandId: "hp", ageId: "gt4", checks: { works: N } },
  ]],
  ["Zakaria N.", "055 555 0110", "Vittin", "dropoff", [{ categoryId: "phone", brandId: "iphone", ageId: "gt4", checks: { on: Y, screen: Y, charge: Y, battery: N } }]],
  ["Rashida T.", "020 555 0111", "Sakasaka", "collection", [{ categoryId: "phone", brandId: "tecno", ageId: "gt4", checks: { on: N, charge: N } }]],
];

const declines: [Decline["reason"], string, string, number][] = [
  ["price", "Aboabo", "Samsung phone, works well", 590],
  ["price", "Lamashegu", "HP laptop, screen cracked", 180],
  ["price", "Vittin", "iPhone, screen cracked", 190],
  ["distance", "Kukuo", "Old box TV", 50],
  ["data", "UDS City Campus", "Tecno phone, works well", 360],
  ["using", "Nyohini", "Infinix phone, battery weak", 150],
  ["price", "Sakasaka", "Dell laptop, works well", 605],
  ["distance", "Gumani", "Fan, does not switch on", 15],
];

// Older demo pledges are already collected with a final price, so the dashboard can show estimate accuracy.
const FINAL_FACTOR: Record<number, number> = { 4: 0.95, 5: 1.0, 6: 0.9, 8: 1.05, 9: 0.93 };
function demoStatus(i: number, mid: number): Pick<Pledge, "status"> & Partial<Pledge> {
  const r5 = (n: number) => Math.max(5, Math.round(n / 5) * 5);
  if (FINAL_FACTOR[i]) {
    return {
      status: "collected",
      confirmedPrice: r5(mid),
      finalPrice: r5(mid * FINAL_FACTOR[i]),
      staffNote: FINAL_FACTOR[i] < 0.95 ? "Small scratches and missing charger" : FINAL_FACTOR[i] > 1 ? "Better condition than described" : undefined,
      referredBy: i === 5 ? "FC-1005" : undefined,
    };
  }
  if (i === 7 || i === 10) return { status: "confirmed", confirmedPrice: r5(mid) };
  return { status: "pending" };
}

export function seedDB(): DB {
  const now = Date.now();
  const pledges: Pledge[] = people.map(([name, phone, area, method, inputs], i) => {
    const items = inputs.map((inp) => ({ ...inp, estimate: estimate(inp) }));
    return {
      id: `seed-${i}`,
      ref: `FC-${1001 + i}`,
      createdAt: new Date(now - (i + 1) * 5.5 * 3600_000).toISOString(),
      name,
      phone,
      area,
      method,
      items,
      totalLow: items.reduce((s, it) => s + it.estimate.low, 0),
      totalHigh: items.reduce((s, it) => s + it.estimate.high, 0),
      totalKg: +items.reduce((s, it) => s + it.estimate.weightKg, 0).toFixed(2),
      points: items.reduce((s, it) => s + it.estimate.points, 0),
      channel: i % 4 === 1 ? "voice" : i % 5 === 2 ? "agent" : "web",
      ...demoStatus(i, items.reduce((s, it) => s + it.estimate.mid, 0)),
    };
  });
  // collected demo pledges earn points on the price actually paid, like real ones
  for (const p of pledges) if (p.status === "collected" && p.finalPrice) p.points = collectedPoints(p.items, p.finalPrice);
  return {
    pledges,
    declines: declines.map(([reason, area, items, offerMid], i) => ({
      id: `seed-d-${i}`,
      createdAt: new Date(now - (i + 1) * 7 * 3600_000).toISOString(),
      reason,
      area,
      items,
      offerMid,
    })),
  };
}
