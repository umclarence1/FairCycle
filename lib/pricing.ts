// Server side: the price context every estimate uses = AppCyclers' prices (set on the dashboard)
// + what has been learned from final prices recorded after inspection.
import { getDB, getKV } from "./store";
import { learnFromSales, type CategoryId, type PriceContext, type PriceSettings } from "./prices";
import type { Pledge } from "./types";

export const PRICES_KEY = "prices";

// Turns collected pledges into sales the learning step can use. A pledge's final price is shared between
// its items in proportion to their estimates. The learned correction already inside each old estimate is
// taken out first, so the system compares against the plain formula and does not count its own corrections twice.
export function salesFromPledges(pledges: Pledge[]) {
  const sales: { categoryId: CategoryId; estimateMid: number; finalPrice: number }[] = [];
  for (const p of pledges) {
    if (p.status !== "collected" || !p.finalPrice) continue;
    const total = p.items.reduce((s, i) => s + i.estimate.mid, 0);
    if (!total) continue;
    for (const i of p.items) {
      if (i.estimate.route !== "resale") continue; // parts-and-metals prices follow the per-kg rate, nothing to learn
      const plain = i.estimate.mid / (1 + (i.estimate.learnedPct || 0) / 100);
      sales.push({ categoryId: i.categoryId, estimateMid: plain, finalPrice: (p.finalPrice * i.estimate.mid) / total });
    }
  }
  return sales;
}

export async function getPriceContext(): Promise<PriceContext> {
  const [settings, db] = await Promise.all([getKV<PriceSettings>(PRICES_KEY), getDB()]);
  return { settings: settings ?? {}, learning: learnFromSales(salesFromPledges(db.pledges)) };
}
