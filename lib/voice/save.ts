// Server side: turns the end of a phone call into a pledge (or a "not now") on the AppCyclers dashboard.
// Prices are always worked out again here; nothing from the call screen is trusted.
import { addDecline, addPledge, getDB } from "../store";
import { getPriceContext } from "../pricing";
import { CATEGORIES, estimate, isComplete, type Answer, type ItemInput } from "../prices";
import type { Pledge } from "../types";
import type { CallState } from "./flow";
import { uniqueRef } from "../guard";

const ANSWERS: Answer[] = ["yes", "no", "unsure"];

function clean(inp: Partial<ItemInput>): ItemInput | null {
  const cat = CATEGORIES.find((c) => c.id === inp.categoryId);
  if (!cat) return null;
  const checks: Record<string, Answer> = {};
  for (const c of cat.checks) if (inp.checks?.[c.id] && ANSWERS.includes(inp.checks[c.id])) checks[c.id] = inp.checks[c.id];
  const item: ItemInput = {
    categoryId: cat.id,
    brandId: cat.brands.some((b) => b.id === inp.brandId) ? inp.brandId : undefined,
    ageId: ["lt2", "2to4", "gt4"].includes(String(inp.ageId)) ? inp.ageId : undefined,
    checks,
    qty: cat.quantity ? Math.max(1, Math.min(9, Math.round(Number(inp.qty) || 1))) : undefined,
  };
  return isComplete(item) ? item : null;
}

export async function saveCall(state: CallState, phone: string): Promise<{ ref: string; areaCount: number } | { declined: true } | null> {
  const ctx = await getPriceContext();
  const inputs = (state.items || []).slice(0, 10).map(clean).filter(Boolean) as ItemInput[];

  if (state.declineReason) {
    await addDecline({
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      reason: ["price", "distance", "data", "using", "other"].includes(state.declineReason) ? state.declineReason : "other",
      area: state.area,
      items: `Phone line: ${inputs.map((i) => i.categoryId).join(", ")}`.slice(0, 200),
      offerMid: inputs.reduce((s, i) => s + estimate(i, ctx).mid, 0),
    });
    return { declined: true };
  }
  if (!inputs.length) return null;

  const items = inputs.map((inp) => ({ ...inp, estimate: estimate(inp, ctx) }));
  const db = await getDB();
  const area = String(state.area || "Other area").slice(0, 60);
  const method = state.handover && ["dropoff", "collection", "pickup"].includes(state.handover) ? state.handover : "collection";
  const pledge: Pledge = {
    id: crypto.randomUUID(),
    ref: uniqueRef(db.pledges),
    createdAt: new Date().toISOString(),
    name: "Phone caller",
    phone: String(phone || "").replace(/[^\d+ ]/g, "").slice(0, 20) || "Unknown",
    area,
    method,
    items,
    totalLow: items.reduce((s, it) => s + it.estimate.low, 0),
    totalHigh: items.reduce((s, it) => s + it.estimate.high, 0),
    totalKg: +items.reduce((s, it) => s + it.estimate.weightKg, 0).toFixed(2),
    points: items.reduce((s, it) => s + it.estimate.points, 0),
    channel: "voice",
    status: "pending",
    staffNote: `Phone line, ${state.lang}`,
  };
  await addPledge(pledge);
  const areaCount = [pledge, ...db.pledges].filter((x) => x.area === area && x.method === "collection" && x.status !== "collected").length;
  return { ref: pledge.ref, areaCount };
}
