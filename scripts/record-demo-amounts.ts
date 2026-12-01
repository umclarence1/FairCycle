// Records the amounts and date the demo call will say as whole phrases ("two hundred and ten cedis"),
// so they sound natural instead of being built word by word. Uses the current price table, so run it again
// after prices change on the dashboard. Needs the app running:  npx tsx scripts/record-demo-amounts.ts
import { priceSays, type Say } from "../lib/voice/flow";
import type { ItemInput, PriceContext } from "../lib/prices";

const BASE = process.env.APP_URL || "http://localhost:3000";
const Y = "yes" as const, N = "no" as const;
// The stage demo path, plus a few other common phones so rehearsals also sound smooth.
const ITEMS: ItemInput[] = [
  { categoryId: "phone", brandId: "tecno", ageId: "2to4", checks: { on: Y, screen: N, charge: Y, battery: Y } }, // stage demo
  { categoryId: "phone", brandId: "tecno", ageId: "2to4", checks: { on: Y, screen: Y, charge: Y, battery: Y } },
  { categoryId: "phone", brandId: "samsung", ageId: "2to4", checks: { on: Y, screen: N, charge: Y, battery: Y } },
  { categoryId: "phone", brandId: "infinix", ageId: "gt4", checks: { on: N, charge: Y } },
  { categoryId: "laptop", brandId: "hp", ageId: "gt4", checks: { on: Y, screen: Y, charge: Y, keyboard: Y } },
];

function nextSaturday() {
  const d = new Date();
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7));
  return `Saturday, ${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "long" })}`;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const ctx = (await (await fetch(`${BASE}/api/pricing`)).json()) as PriceContext;
  const phrases = new Set<string>([nextSaturday()]);
  for (const item of ITEMS) for (const s of priceSays(item, ctx)) if ((s as Say).kind === "en") phrases.add((s as { text: string }).text);
  console.log(`${phrases.size} phrases`);
  for (const text of Array.from(phrases)) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const t0 = Date.now();
      const res = await fetch(`${BASE}/api/voice/en?text=${encodeURIComponent(text)}`);
      await res.arrayBuffer();
      if (res.status === 429) {
        await sleep(20000);
        continue;
      }
      console.log(res.status === 200 ? "  ok " : `  failed (${res.status}) `, text);
      if (Date.now() - t0 > 300) await sleep(6500);
      break;
    }
  }
}
main();
