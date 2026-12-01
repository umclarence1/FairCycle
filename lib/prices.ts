// FairCycle price engine.
//
// This is NOT an AI diagnosis. Customers answer simple checks they can see for themselves
// ("Does it switch on?", "Is the screen cracked?"), and the price comes from a formula anyone can follow:
//
//   working price for its age  - repairs it needs  = what it is worth to AppCyclers
//   customer gets SHARE of that (AppCyclers keeps the rest for testing, repair, transport and margin)
//   broken beyond fair repair  ->  bought for parts and metals by weight, customer gets SCRAP_PAY_SHARE
//
// Every number below is a STARTING VALUE. AppCyclers replaces them with real prices on the dashboard
// (Price table), and the estimate then corrects itself from every final price staff record (see `learning`).
// The range is wide when we know little ("Not sure" answers, unknown brand, few past sales) and narrows as data grows.

export type CategoryId = "phone" | "laptop" | "tablet" | "tv" | "printer" | "appliance" | "battery" | "small" | "other";
export type AgeId = "lt2" | "2to4" | "gt4";
export type Answer = "yes" | "no" | "unsure";

export interface Brand {
  id: string;
  name: string;
  newPrice: number; // typical price (GH¢) when bought new
  weightKg?: number; // overrides the category weight (e.g. car battery)
}

// A yes/no question the customer can answer by looking at the item. "No" means it needs this repair.
export interface Check {
  id: string;
  repairCost: number; // GH¢ to fix it when the answer is "no"
  fatal?: boolean; // "no" means not worth repairing: bought for parts
  needsPower?: boolean; // only asked when the item switches on
}

export interface Category {
  id: CategoryId;
  image: string;
  weightKg: number;
  scrapPerKg: number; // GH¢ per kg AppCyclers earns from parts and metals
  bonus: number; // extra points per item for things that are hard to recycle (batteries, chargers)
  brands: Brand[]; // empty = no brand question
  checks: Check[]; // empty = no condition questions
  askAge: boolean;
  quantity?: boolean; // ask "how many?" (chargers, batteries)
}

const phoneChecks: Check[] = [
  { id: "on", repairCost: 300 },
  { id: "screen", repairCost: 250, needsPower: true },
  { id: "charge", repairCost: 120 },
  { id: "battery", repairCost: 150, needsPower: true },
];

export const CATEGORIES: Category[] = [
  {
    id: "phone",
    image: "/img/devices/phone.jpg",
    weightKg: 0.18,
    scrapPerKg: 80,
    bonus: 0,
    askAge: true,
    brands: [
      { id: "tecno", name: "Tecno", newPrice: 1500 },
      { id: "infinix", name: "Infinix", newPrice: 1600 },
      { id: "itel", name: "itel", newPrice: 900 },
      { id: "samsung", name: "Samsung", newPrice: 2500 },
      { id: "iphone", name: "iPhone", newPrice: 5000 },
      { id: "button", name: "Small button phone", newPrice: 200 },
      { id: "other", name: "Other brand", newPrice: 1000 },
    ],
    checks: phoneChecks,
  },
  {
    id: "laptop",
    image: "/img/devices/laptop.jpg",
    weightKg: 2.2,
    scrapPerKg: 20,
    bonus: 0,
    askAge: true,
    brands: [
      { id: "hp", name: "HP", newPrice: 4000 },
      { id: "dell", name: "Dell", newPrice: 4200 },
      { id: "lenovo", name: "Lenovo", newPrice: 3800 },
      { id: "apple", name: "Apple MacBook", newPrice: 9000 },
      { id: "desktop", name: "Desktop computer", newPrice: 3000, weightKg: 8 },
      { id: "other", name: "Other brand", newPrice: 3000 },
    ],
    checks: [
      { id: "on", repairCost: 600 },
      { id: "screen", repairCost: 600, needsPower: true },
      { id: "charge", repairCost: 250 },
      { id: "keyboard", repairCost: 300, needsPower: true },
    ],
  },
  {
    id: "tablet",
    image: "/img/devices/tablet.jpg",
    weightKg: 0.5,
    scrapPerKg: 40,
    bonus: 0,
    askAge: true,
    brands: [
      { id: "samsung", name: "Samsung", newPrice: 2500 },
      { id: "ipad", name: "iPad", newPrice: 5000 },
      { id: "other", name: "Other brand", newPrice: 1200 },
    ],
    checks: phoneChecks,
  },
  {
    id: "tv",
    image: "/img/devices/tv.jpg",
    weightKg: 8,
    scrapPerKg: 6,
    bonus: 0,
    askAge: true,
    brands: [
      { id: "flat", name: "Flat screen TV", newPrice: 2500 },
      { id: "monitor", name: "Computer monitor", newPrice: 1200, weightKg: 4 },
      { id: "old", name: "Old box TV", newPrice: 300, weightKg: 20 },
    ],
    checks: [
      { id: "glass", repairCost: 0, fatal: true },
      { id: "on", repairCost: 350 },
      { id: "picture", repairCost: 400, needsPower: true },
    ],
  },
  {
    id: "printer",
    image: "/img/devices/printer.jpg",
    weightKg: 6,
    scrapPerKg: 5,
    bonus: 0,
    askAge: true,
    brands: [
      { id: "hp", name: "HP", newPrice: 1500 },
      { id: "canon", name: "Canon", newPrice: 1400 },
      { id: "other", name: "Other brand", newPrice: 1000 },
    ],
    checks: [{ id: "works", repairCost: 0, fatal: true }],
  },
  {
    id: "appliance",
    image: "/img/devices/appliance.jpg",
    weightKg: 3,
    scrapPerKg: 5,
    bonus: 0,
    askAge: true,
    brands: [
      { id: "fan", name: "Fan", newPrice: 450 },
      { id: "radio", name: "Radio or speaker", newPrice: 350 },
      { id: "iron", name: "Electric iron", newPrice: 250 },
      { id: "blender", name: "Blender", newPrice: 500 },
      { id: "other", name: "Other appliance", newPrice: 400 },
    ],
    checks: [{ id: "works", repairCost: 0, fatal: true }],
  },
  {
    id: "battery",
    image: "/img/devices/battery.jpg",
    weightKg: 0.4,
    scrapPerKg: 15,
    bonus: 30,
    askAge: false,
    quantity: true,
    brands: [
      { id: "phonebat", name: "Phone or power bank battery", newPrice: 0, weightKg: 0.1 },
      { id: "solar", name: "Solar lamp", newPrice: 0, weightKg: 0.5 },
      { id: "car", name: "Car or inverter battery", newPrice: 0, weightKg: 15 },
    ],
    checks: [],
  },
  {
    id: "small",
    image: "/img/devices/small.jpg",
    weightKg: 0.15,
    scrapPerKg: 30,
    bonus: 10,
    askAge: false,
    quantity: true,
    brands: [],
    checks: [],
  },
  {
    id: "other",
    image: "/img/devices/other.jpg",
    weightKg: 2,
    scrapPerKg: 8,
    bonus: 0,
    askAge: false,
    brands: [],
    checks: [],
  },
];

export const AGES: { id: AgeId; factor: number }[] = [
  { id: "lt2", factor: 0.6 },
  { id: "2to4", factor: 0.4 },
  { id: "gt4", factor: 0.22 },
];

// Customer's share of what a repairable item is worth after repair costs (rest covers testing, repair, transport, margin).
export const DEFAULT_SHARE = 0.6;
// Customer's share of what AppCyclers earns from parts and metals of an item that cannot be repaired.
export const DEFAULT_SCRAP_PAY_SHARE = 0.7;
// What a street scrap dealer typically pays, as a share of the parts-and-metals value.
export const SCRAP_DEALER_SHARE = 0.35;
// 1,000 points = GH¢10
export const POINTS_TO_CEDIS = 0.01;
// Like MTN Rewards, points follow value: 2 points for every GH¢1 AppCyclers pays (2% back at 1,000 points = GH¢10),
// plus the item's bonus, and at least MIN_ITEM_POINTS for anything handed over.
export const POINTS_PER_CEDI = 2;
export const MIN_ITEM_POINTS = 20;
export const itemPoints = (cedisPaid: number, bonusPerItem: number, qty = 1) =>
  Math.max(MIN_ITEM_POINTS, Math.round(cedisPaid * POINTS_PER_CEDI) + bonusPerItem * qty);
// Pledges needed in one area before AppCyclers schedules a free Collection Day
export const COLLECTION_DAY_TARGET = 5;
export const MAX_QTY = 30;

// Prices AppCyclers has entered on the dashboard. Anything missing falls back to the starting values above.
export interface PriceSettings {
  share?: number;
  scrapPayShare?: number;
  categories?: Partial<Record<CategoryId, { scrapPerKg?: number; brands?: Record<string, number>; repairs?: Record<string, number> }>>;
}

// What the system has learned from final prices: per category, how far final prices were from estimates.
export interface Learning {
  [category: string]: { factor: number; sales: number };
}

export interface PriceContext {
  settings?: PriceSettings;
  learning?: Learning;
}

export interface ItemInput {
  categoryId: CategoryId;
  brandId?: string;
  ageId?: AgeId;
  checks?: Record<string, Answer>;
  qty?: number;
  customName?: string; // typed name when the brand or item is not listed
  note?: string; // anything else, in the person's own words
  photo?: string; // small JPEG data URL (added after confirming)
}

export interface Estimate {
  route: "resale" | "scrap" | "review";
  brandName: string;
  qty: number;
  // breakdown shown to the customer (all GH¢)
  workingPrice: number; // working price for its age (resale route)
  repairs: { id: string; cost: number; unsure: boolean }[];
  repairTotal: number;
  share: number; // customer's share used
  learnedPct: number; // correction from past sales, e.g. -7 means 7% lower
  learnedSales: number;
  partsValue: number; // what AppCyclers earns from parts and metals
  dealerPrice: number;
  low: number;
  high: number;
  mid: number;
  points: number;
  weightKg: number; // total
  spread: number; // ± share used for the range, e.g. 0.15
}

const round5 = (n: number) => Math.max(0, Math.round(n / 5) * 5);

export function getCategory(id: CategoryId) {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1];
}

// Which checks to ask, given the answers so far (no point asking about the screen if it does not switch on).
export function visibleChecks(cat: Category, answers: Record<string, Answer> = {}) {
  return cat.checks.filter((c) => !(c.needsPower && answers.on === "no") && !(answers.glass === "no" && c.id !== "glass"));
}

export function isComplete(input: Partial<ItemInput>): boolean {
  if (!input.categoryId) return false;
  const cat = getCategory(input.categoryId);
  if (cat.id === "other") return Boolean(input.customName?.trim());
  if (cat.brands.length && !input.brandId) return false;
  if (cat.askAge && !input.ageId) return false;
  return visibleChecks(cat, input.checks).every((c) => input.checks?.[c.id]);
}

export function estimate(input: ItemInput, ctx: PriceContext = {}): Estimate {
  const cat = getCategory(input.categoryId);
  const set = ctx.settings?.categories?.[cat.id] ?? {};
  const share = ctx.settings?.share ?? DEFAULT_SHARE;
  const scrapPay = ctx.settings?.scrapPayShare ?? DEFAULT_SCRAP_PAY_SHARE;
  const qty = cat.quantity ? Math.min(MAX_QTY, Math.max(1, Math.round(input.qty || 1))) : 1;
  const listed = cat.brands.find((b) => b.id === input.brandId);
  const brandName = input.customName?.trim() || listed?.name || "";
  const newPrice = listed ? set.brands?.[listed.id] ?? listed.newPrice : 0;
  const weightKg = +((listed?.weightKg ?? cat.weightKg) * qty).toFixed(2);
  const scrapPerKg = set.scrapPerKg ?? cat.scrapPerKg;
  const partsValue = Math.max(2, Math.round(weightKg * scrapPerKg));
  const dealerPrice = Math.max(1, Math.round(partsValue * SCRAP_DEALER_SHARE));

  const answers = input.checks ?? {};
  const asked = visibleChecks(cat, answers);
  const fatal = asked.some((c) => c.fatal && answers[c.id] === "no");
  const repairs = asked
    .filter((c) => !c.fatal && (answers[c.id] === "no" || answers[c.id] === "unsure"))
    .map((c) => {
      const cost = set.repairs?.[c.id] ?? c.repairCost;
      const unsure = answers[c.id] === "unsure";
      return { id: c.id, cost: unsure ? Math.round(cost / 2) : cost, unsure };
    });
  const repairTotal = repairs.reduce((s, r) => s + r.cost, 0);

  const age = AGES.find((a) => a.id === input.ageId) ?? AGES[2];
  const workingPrice = round5(newPrice * (cat.askAge ? age.factor : 1));
  const learn = ctx.learning?.[cat.id];
  const factor = learn && learn.sales > 0 ? learn.factor : 1;
  const resaleOffer = (workingPrice - repairTotal) * share * factor;
  const scrapOffer = partsValue * scrapPay;

  const review = cat.id === "other";
  const bonusQty = cat.quantity ? Math.min(qty, 10) : 1;
  const resale = !review && !fatal && newPrice > 0 && resaleOffer > scrapOffer;
  const mid = resale ? resaleOffer : scrapOffer;
  const points = itemPoints(mid, cat.bonus, bonusQty);

  // How unsure we are: wider range for "Not sure" answers, unknown brands and little sales history.
  let spread = resale ? 0.1 : 0.15;
  spread += 0.05 * Object.values(answers).filter((a) => a === "unsure").length;
  if (input.brandId === "other") spread += 0.08;
  if (resale && (!learn || learn.sales < 5)) spread += 0.05;
  spread = Math.min(0.3, spread);

  let low = round5(mid * (1 - spread)) || Math.max(1, Math.round(mid * (1 - spread)));
  let high = round5(mid * (1 + spread)) || Math.max(1, Math.round(mid * (1 + spread)));
  // Sustainability rule: payout plus points never go above 90% of what AppCyclers earns from the item.
  const earns = resale ? workingPrice - repairTotal : partsValue;
  const cap = Math.max(1, Math.floor(earns * 0.9 - points * POINTS_TO_CEDIS));
  high = Math.min(high, cap);
  low = Math.min(low, high);

  return {
    route: review ? "review" : resale ? "resale" : "scrap",
    brandName,
    qty,
    workingPrice,
    repairs,
    repairTotal,
    share: resale ? share : scrapPay,
    learnedPct: resale ? Math.round((factor - 1) * 100) : 0,
    learnedSales: learn?.sales ?? 0,
    partsValue,
    dealerPrice,
    low,
    high,
    mid: Math.round(mid),
    points,
    weightKg,
    spread,
  };
}

// Learns from final prices: for each category, how final prices compared with the estimate's middle.
// Starts at no correction and moves towards the real ratio as sales add up (fully trusted after 10 sales).
export function learnFromSales(
  sales: { categoryId: CategoryId; estimateMid: number; finalPrice: number }[],
): Learning {
  const by = new Map<string, number[]>();
  for (const s of sales) {
    if (s.estimateMid <= 0 || s.finalPrice <= 0) continue;
    const r = Math.min(2, Math.max(0.4, s.finalPrice / s.estimateMid));
    by.set(s.categoryId, [...(by.get(s.categoryId) ?? []), r]);
  }
  const out: Learning = {};
  by.forEach((ratios, cat) => {
    const sorted = [...ratios].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const trust = Math.min(1, ratios.length / 10);
    out[cat] = { factor: +Math.min(1.4, Math.max(0.6, 1 + (median - 1) * trust)).toFixed(3), sales: ratios.length };
  });
  return out;
}

export type PledgeItemLike = ItemInput & { estimate: Estimate };

export const cedis = (n: number) => `GH¢${Math.round(n).toLocaleString("en-GH")}`;
