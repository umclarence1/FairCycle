// FairCycle phone line: the call engine.
// One pure, serialisable state machine used by BOTH the on-screen phone (/call) and real phone calls (Twilio).
// No React, no fetch. Prices come from the same estimate() the website uses, so phone and web always agree.
//
// The caller answers the same simple checks as the website ("Does it switch on? Yes 1, No 2, Not sure 3"),
// which fit a keypad naturally. Every menu has a default: a wrong key or silence replays the question once,
// then the default is taken, so a call never gets stuck.

import { AREAS } from "../areas";
import { CATEGORIES, estimate, getCategory, isComplete, visibleChecks, type Answer, type CategoryId, type ItemInput, type PriceContext } from "../prices";
import type { DeclineReason, HandoverMethod } from "../types";
import { REWARDS, type RewardId } from "../points";

export type VoiceLang = "dag" | "gur" | "kus" | "twi" | "en";
export const VOICE_LANGS: VoiceLang[] = ["dag", "gur", "kus", "twi", "en"]; // key 1..5
export type Mode = "pitch" | "full";

export type NodeId =
  | "LANG" | "MAIN" | "ITEM" | "BRAND" | "QTY" | "AGE" | "CHECK" | "PRICE" | "MORE" | "HANDOVER" | "AREA"
  | "SAVE" | "DONE" | "DECLINE" | "POINTS_ASK" | "POINTS_LOOKUP" | "REDEEM_MENU" | "REDEEM_CONFIRM" | "REDEEM_DO" | "AGENT" | "END";

export interface CallState {
  mode: Mode;
  node: NodeId;
  lang: VoiceLang;
  items: ItemInput[];
  draft: Partial<ItemInput>;
  checkId?: string; // which check is being asked on the CHECK node
  handover?: HandoverMethod;
  area?: string;
  declineReason?: DeclineReason;
  retries: number;
  ref?: string;
  areaCount?: number;
  phoneDigits?: string;
  available?: number; // points the caller can redeem
  reward?: RewardId;
}

// What to play, in order. "prompt" = a sentence of the app (translated, recorded once);
// "en" = short English speech for amounts, dates and reference numbers (money is often said in English in Ghana).
export type Say = { kind: "prompt"; key: string; lang?: VoiceLang } | { kind: "en"; text: string };

export type Expect =
  | { type: "key"; valid: string[] } // one key press
  | { type: "digits" } // several digits ending with #
  | { type: "auto" } // nothing to press: play, then continue
  | { type: "save" } // the caller of step() saves the pledge (or decline), then continues with { saved }
  | { type: "lookup"; phone: string } // the caller of step() looks up points, then continues with { points }
  | { type: "redeem"; phone: string; reward: RewardId } // the caller of step() redeems, then continues with { redeemed }
  | { type: "end" };

export interface Turn {
  say: Say[];
  expect: Expect;
  state: CallState;
  note?: string; // English explanation for the "what's happening" panel
}

export interface Input {
  digit?: string;
  digits?: string;
  timeout?: boolean;
  saved?: { ref: string; areaCount: number };
  points?: { available: number; found: boolean };
  redeemed?: { ok: boolean };
}

const P = (key: string, lang?: VoiceLang): Say => ({ kind: "prompt", key, lang });
const EN = (text: string): Say => ({ kind: "en", text });

// Keypad menus: key -> value. The first entry of DEFAULTS is used after two misses.
const ITEM_KEYS: Record<string, CategoryId> = { "1": "phone", "2": "laptop", "3": "tv", "4": "appliance", "5": "battery", "6": "small" };
const BRAND_KEYS: Partial<Record<CategoryId, string[]>> = {
  phone: ["tecno", "samsung", "infinix", "iphone", "other"],
  laptop: ["hp", "dell", "lenovo", "apple", "desktop", "other"],
  tv: ["flat", "monitor", "old"],
  appliance: ["fan", "radio", "iron", "blender", "other"],
  battery: ["phonebat", "solar", "car"],
};
const AGE_KEYS = ["lt2", "2to4", "gt4"] as const;
const ANSWER_KEYS: Record<string, Answer> = { "1": "yes", "2": "no", "3": "unsure" };
const HANDOVER_KEYS: Record<string, HandoverMethod | "no"> = { "1": "collection", "2": "dropoff", "3": "pickup", "4": "no" };
export const VOICE_AREAS = ["Lamashegu", "Aboabo", "Kalpohin", "Sakasaka", "Vittin", "Nyohini", "Changli", "UDS City Campus"];
const DECLINE_KEYS: Record<string, DeclineReason> = { "1": "price", "2": "distance", "3": "data", "4": "using" };
const keys = (n: number) => Array.from({ length: n }, (_, i) => String(i + 1));

// ---------- number words, so speech engines say amounts naturally ----------
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
export function numberToWords(n: number): string {
  n = Math.max(0, Math.round(n));
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : "");
  if (n < 1000) return ONES[Math.floor(n / 100)] + " hundred" + (n % 100 ? " and " + numberToWords(n % 100) : "");
  if (n < 1_000_000) return numberToWords(Math.floor(n / 1000)) + " thousand" + (n % 1000 ? (n % 1000 < 100 ? " and " : " ") + numberToWords(n % 1000) : "");
  return String(n);
}
// "five cedis of airtime" etc., said in English like other amounts
export function rewardWords(id: RewardId) {
  const r = REWARDS.find((x) => x.id === id)!;
  const what = { airtime: "of airtime", data: "data bundle", momo: "Mobile Money", repair: "off a repair" }[id];
  return `${cedisWords(r.value)} ${what}, for ${numberToWords(r.points)} points`;
}
export const cedisWords = (n: number) => `${numberToWords(n)} ${Math.round(n) === 1 ? "cedi" : "cedis"}`;
// "FC-1027" -> "F, C, one, zero, two, seven"
export const spellRef = (ref: string) => ref.replace(/[^A-Z0-9]/gi, "").split("").map((c) => (/\d/.test(c) ? ONES[Number(c)] : c.toUpperCase())).join(", ");

// ---------- the price explanation, built from fixed sentences plus spoken amounts ----------
export function priceSays(input: ItemInput, ctx: PriceContext = {}): Say[] {
  const e = estimate(input, ctx);
  const out: Say[] = [P("voice.checking")];
  if (e.route === "resale") {
    out.push(P("voice.p.working"), EN(cedisWords(e.workingPrice)));
    if (e.repairTotal > 0) out.push(P("voice.p.repair"), EN(cedisWords(e.repairTotal)));
  } else {
    out.push(P("voice.p.parts"));
  }
  out.push(P("voice.p.pay"), EN(cedisWords(e.low)), P("voice.p.and"), EN(cedisWords(e.high)));
  out.push(P("voice.p.dealer"), EN(cedisWords(e.dealerPrice)), P("voice.p.final"), P("voice.points"));
  return out;
}

// ---------- engine ----------
function ask(state: CallState, node: NodeId, extra: Partial<CallState> = {}): Turn {
  const s: CallState = { ...state, ...extra, node, retries: 0 };
  return render(s);
}

// Builds what to say for the node the state is on.
function render(s: CallState, prefix: Say[] = []): Turn {
  const zero = s.mode === "full" ? ["0", "*"] : ["*"];
  const again = P("voice.repeat");
  switch (s.node) {
    case "LANG":
      return {
        say: [...prefix, P("voice.welcome", "en"), ...VOICE_LANGS.map((l) => P(`voice.lang.${l}`, l)), P("voice.repeat", "en")],
        expect: { type: "key", valid: [...keys(5), "*"] },
        state: s,
        note: "Each language option is spoken in its own language.",
      };
    case "MAIN":
      return { say: [...prefix, P("voice.main"), again], expect: { type: "key", valid: ["1", "2", "0", "*"] }, state: s };
    case "ITEM":
      return { say: [...prefix, P("voice.item"), again], expect: { type: "key", valid: [...keys(6), ...zero] }, state: s };
    case "BRAND": {
      const cat = s.draft.categoryId!;
      return { say: [...prefix, P(`voice.brand.${cat}`), again], expect: { type: "key", valid: [...keys(BRAND_KEYS[cat]!.length), ...zero] }, state: s };
    }
    case "QTY":
      return { say: [...prefix, P("voice.qty"), again], expect: { type: "key", valid: [...keys(9), ...zero] }, state: s };
    case "AGE":
      return { say: [...prefix, P("voice.age"), again], expect: { type: "key", valid: [...keys(3), ...zero] }, state: s };
    case "CHECK":
      return { say: [...prefix, P(`check.${s.checkId}`), P("voice.yesno"), again], expect: { type: "key", valid: [...keys(3), ...zero] }, state: s };
    case "MORE":
      return { say: [...prefix, P("voice.more"), again], expect: { type: "key", valid: ["1", "2", ...zero] }, state: s };
    case "HANDOVER":
      return { say: [...prefix, P("voice.handover"), again], expect: { type: "key", valid: [...keys(4), ...zero] }, state: s };
    case "AREA":
      return { say: [...prefix, P("voice.area"), again], expect: { type: "key", valid: [...keys(9), ...zero] }, state: s };
    case "DECLINE":
      return { say: [...prefix, P("voice.decline"), again], expect: { type: "key", valid: [...keys(4), ...zero] }, state: s };
    case "POINTS_ASK":
      return { say: [...prefix, P("voice.points.ask")], expect: { type: "digits" }, state: s };
    case "REDEEM_MENU":
      return { say: [...prefix, P("voice.redeem.menu"), again], expect: { type: "key", valid: ["1", "2", "3", "9", ...zero] }, state: s };
    case "REDEEM_CONFIRM": {
      const r = REWARDS.find((x) => x.id === s.reward)!;
      return { say: [...prefix, EN(rewardWords(r.id)), P("voice.redeem.confirm")], expect: { type: "key", valid: ["1", "2", ...zero] }, state: s };
    }
    default:
      return { say: prefix, expect: { type: "end" }, state: s };
  }
}

// After the item is fully described: price, then more items (full mode) or hand-over.
function afterItem(s: CallState, ctx: PriceContext): Turn {
  const item = s.draft as ItemInput;
  const next: CallState = { ...s, items: [...s.items, item], draft: {}, checkId: undefined, node: "PRICE", retries: 0 };
  return {
    say: priceSays(item, ctx),
    expect: { type: "auto" },
    state: next,
    note: "Price worked out with the same price engine as the website, from the caller's answers.",
  };
}

// Moves to the next unanswered question for the item being described.
function nextQuestion(s: CallState, ctx: PriceContext): Turn {
  const d = s.draft;
  const cat = getCategory(d.categoryId!);
  if (cat.brands.length && !d.brandId) return ask(s, "BRAND");
  if (cat.quantity && !d.qty) return ask(s, "QTY");
  if (cat.askAge && !d.ageId) return ask(s, "AGE");
  const pending = visibleChecks(cat, d.checks).find((c) => !d.checks?.[c.id]);
  if (pending) return ask(s, "CHECK", { checkId: pending.id });
  if (isComplete(d)) return afterItem(s, ctx);
  return ask(s, "ITEM", { draft: {} });
}

export function start(mode: Mode): Turn {
  return render({ mode, node: "LANG", lang: "dag", items: [], draft: {}, retries: 0 });
}

// The default choice for a node, used after two misses.
const DEFAULT_KEY: Partial<Record<NodeId, string>> = { LANG: "1", MAIN: "1", ITEM: "1", BRAND: "1", QTY: "1", AGE: "2", CHECK: "3", MORE: "2", HANDOVER: "1", AREA: "1", DECLINE: "1", REDEEM_MENU: "9", REDEEM_CONFIRM: "2" };

export function step(state: CallState, input: Input, ctx: PriceContext = {}): Turn {
  const s = { ...state };

  // Steps that do not wait for a key press.
  if (s.node === "PRICE") return s.mode === "full" ? ask(s, "MORE") : ask(s, "HANDOVER");
  if (s.node === "SAVE") {
    if (s.declineReason) return { say: [P("voice.bye.decline")], expect: { type: "end" }, state: { ...s, node: "END" }, note: "Reason saved to “Why people said no” on the dashboard." };
    const ref = input.saved?.ref ?? s.ref ?? "";
    const areaCount = input.saved?.areaCount ?? 0;
    const say: Say[] = [P("voice.saved")];
    if (s.handover === "collection") say.push(...(areaCount >= 5 ? [P("voice.collection.ready"), EN(nextSaturdayWords())] : [P("voice.collection.waiting")]));
    if (s.handover === "dropoff") say.push(P("voice.dropoff"));
    if (s.handover === "pickup") say.push(P("voice.pickup"));
    say.push(P("voice.ref"), EN(spellRef(ref)), P("voice.goodbye"));
    return { say, expect: { type: "end" }, state: { ...s, node: "END", ref, areaCount }, note: `Pledge ${ref} saved to the AppCyclers dashboard as a phone-line pledge.` };
  }
  if (s.node === "POINTS_LOOKUP") {
    const p = input.points;
    if (!p?.found) return { say: [P("voice.points.none"), P("voice.bye")], expect: { type: "end" }, state: { ...s, node: "END" } };
    const balanceSay: Say[] = [P("voice.points.balance"), EN(`${numberToWords(p.available)} points, worth ${cedisWords(Math.floor(p.available / 100))}`)];
    const note = "Points looked up by the caller's number: hand-overs, referrals, redemptions and expiry, the same as the website.";
    if (p.available < REWARDS[0].points)
      return { say: [...balanceSay, P("voice.redeem.notyet"), P("voice.bye")], expect: { type: "end" }, state: { ...s, node: "END", available: p.available }, note };
    return { ...render({ ...s, node: "REDEEM_MENU", available: p.available, retries: 0 }, balanceSay), note };
  }
  if (s.node === "REDEEM_DO") {
    const ok = input.redeemed?.ok;
    return {
      say: ok ? [P("voice.redeem.done"), P("voice.bye")] : [P("voice.redeem.short"), P("voice.bye")],
      expect: { type: "end" },
      state: { ...s, node: "END" },
      note: ok ? "Points redeemed and taken off the balance (the same ledger as the website)." : undefined,
    };
  }
  if (s.node === "POINTS_ASK") {
    const phone = (input.digits || "").replace(/\D/g, "");
    if (phone.length < 9) {
      if (s.retries >= 1) return { say: [P("voice.bye")], expect: { type: "end" }, state: { ...s, node: "END" } };
      return render({ ...s, retries: s.retries + 1 }, [P("voice.invalid")]);
    }
    return { say: [], expect: { type: "lookup", phone }, state: { ...s, node: "POINTS_LOOKUP", phoneDigits: phone } };
  }

  // Key press (or silence) on a menu.
  const turn = render(s);
  if (turn.expect.type !== "key") return turn;
  let digit = input.digit;
  if (digit === "*") return render({ ...s }); // hear the options again
  if (!digit || !turn.expect.valid.includes(digit)) {
    if (s.retries < 1) return render({ ...s, retries: s.retries + 1 }, [P("voice.invalid")]);
    digit = DEFAULT_KEY[s.node] ?? "1"; // second miss: take the default and keep going
  }
  if (digit === "0" && s.mode === "full") return { say: [P("voice.agent")], expect: { type: "end" }, state: { ...s, node: "AGENT" }, note: "In real use this transfers to an agent who speaks the caller's language." };

  switch (s.node) {
    case "LANG": {
      const lang = VOICE_LANGS[Number(digit) - 1] ?? "dag";
      return s.mode === "full" ? ask({ ...s, lang }, "MAIN") : ask({ ...s, lang }, "ITEM");
    }
    case "MAIN":
      return digit === "2" ? ask(s, "POINTS_ASK") : ask(s, "ITEM");
    case "ITEM":
      return nextQuestion({ ...s, draft: { categoryId: ITEM_KEYS[digit] ?? "phone", checks: {} } }, ctx);
    case "BRAND": {
      const list = BRAND_KEYS[s.draft.categoryId!]!;
      return nextQuestion({ ...s, draft: { ...s.draft, brandId: list[Number(digit) - 1] ?? list[0] } }, ctx);
    }
    case "QTY":
      return nextQuestion({ ...s, draft: { ...s.draft, qty: Number(digit) || 1 } }, ctx);
    case "AGE":
      return nextQuestion({ ...s, draft: { ...s.draft, ageId: AGE_KEYS[Number(digit) - 1] ?? "2to4" } }, ctx);
    case "CHECK":
      return nextQuestion({ ...s, draft: { ...s.draft, checks: { ...(s.draft.checks || {}), [s.checkId!]: ANSWER_KEYS[digit] ?? "unsure" } } }, ctx);
    case "MORE":
      return digit === "1" ? ask(s, "ITEM") : ask(s, "HANDOVER");
    case "HANDOVER": {
      const h = HANDOVER_KEYS[digit] ?? "collection";
      return h === "no" ? ask(s, "DECLINE") : ask({ ...s, handover: h }, "AREA");
    }
    case "AREA": {
      const area = VOICE_AREAS[Number(digit) - 1] ?? "Other area";
      return { say: [], expect: { type: "save" }, state: { ...s, area, node: "SAVE", retries: 0 }, note: "Saving the pledge (prices are worked out again on the server)." };
    }
    case "DECLINE":
      return { say: [], expect: { type: "save" }, state: { ...s, declineReason: DECLINE_KEYS[digit] ?? "price", node: "SAVE", retries: 0 } };
    case "REDEEM_MENU": {
      if (digit === "9") return { say: [P("voice.bye")], expect: { type: "end" }, state: { ...s, node: "END" } };
      const r = REWARDS[Number(digit) - 1] ?? REWARDS[0];
      if ((s.available ?? 0) < r.points) return render({ ...s, retries: 0 }, [P("voice.redeem.short")]);
      return ask({ ...s, reward: r.id }, "REDEEM_CONFIRM");
    }
    case "REDEEM_CONFIRM":
      if (digit !== "1") return { say: [P("voice.bye")], expect: { type: "end" }, state: { ...s, node: "END" } };
      return { say: [], expect: { type: "redeem", phone: s.phoneDigits ?? "", reward: s.reward! }, state: { ...s, node: "REDEEM_DO", retries: 0 } };
  }
  return turn;
}

function nextSaturdayWords(from = new Date()) {
  const d = new Date(from);
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7));
  return `Saturday, ${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "long" })}`;
}

// State travels in Twilio callback URLs, so keep it compact and URL-safe.
export function encodeState(s: CallState): string {
  return Buffer.from(JSON.stringify(s)).toString("base64url");
}
export function decodeState(raw: string): CallState {
  const s = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as CallState;
  if (!s || typeof s !== "object" || !Array.isArray(s.items)) throw new Error("bad state");
  // never trust items from outside: only known categories survive
  s.items = s.items.filter((i) => CATEGORIES.some((c) => c.id === i.categoryId));
  return s;
}

export const AREA_LIST = AREAS;

// Single English words that every amount, reference number and date is built from. Recorded once
// (scripts/record-voice.mjs), so a call never waits for speech to be generated for a new amount.
export const WORD_CLIPS = [
  ...ONES, ...TENS.filter(Boolean), "hundred", "thousand", "and", "cedis", "cedi", "points", "Saturday",
  "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December", "F", "C",
];
export const toWords = (text: string) => text.replace(/,/g, " ").split(/[\s-]+/).filter(Boolean);
