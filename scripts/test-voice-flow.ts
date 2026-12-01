import { start, step, priceSays, numberToWords, spellRef, encodeState, decodeState } from "../lib/voice/flow";
import { estimate } from "../lib/prices";
let ok = 0, fail = 0;
const check = (name: string, cond: boolean) => { if (cond) ok++; else { fail++; console.log("FAIL", name); } };

// Pitch path: Dagbani, phone, Tecno, 2-4 yrs, on yes, screen no, charge yes, battery yes, Collection Day, Lamashegu
let t = start("pitch"); let turns = 1;
for (const d of ["1", "1", "1", "2", "1", "2", "1", "1"]) { t = step(t.state, { digit: d }); turns++; }
check("reached price", t.state.node === "PRICE" && t.expect.type === "auto");
const item = t.state.items[0];
const e = estimate(item);
const said = t.say.filter((s) => s.kind === "en").map((s) => (s as { text: string }).text);
check("spoken low/high match estimate", said.includes(numberToWords(e.low) + " cedis") && said.includes(numberToWords(e.high) + " cedis"));
t = step(t.state, {}); turns++; check("handover after price (pitch)", t.state.node === "HANDOVER");
t = step(t.state, { digit: "1" }); turns++; check("area", t.state.node === "AREA");
t = step(t.state, { digit: "1" }); turns++; check("save", t.expect.type === "save" && t.state.area === "Lamashegu");
t = step(t.state, { saved: { ref: "FC-1027", areaCount: 5 } }); turns++;
check("end with ref", t.expect.type === "end" && t.state.ref === "FC-1027");
check("collection ready said", t.say.some((s) => s.kind === "prompt" && s.key === "voice.collection.ready"));
console.log("pitch turns:", turns, "price:", e.low, "-", e.high);
check("pitch turns <= 14", turns <= 14);

// Wrong key twice -> default; silence -> replay then default
let w = start("pitch");
w = step(w.state, { digit: "7" }); check("invalid replays", w.state.node === "LANG" && w.state.retries === 1);
w = step(w.state, { timeout: true }); check("second miss takes default (Dagbani)", w.state.node === "ITEM" && w.state.lang === "dag");

// * replays the menu without counting as a mistake
let r = start("pitch"); r = step(r.state, { digit: "1" }); r = step(r.state, { digit: "*" });
check("star replays item menu", r.state.node === "ITEM" && r.state.retries === 0 && r.say.some((s) => s.kind === "prompt" && s.key === "voice.item"));
check("every menu offers star", r.say.some((s) => s.kind === "prompt" && s.key === "voice.repeat"));

// Phone that does not switch on skips screen/battery
let n = start("pitch"); for (const d of ["5", "1", "1", "3", "2", "2"]) n = step(n.state, { digit: d });
check("English chosen", n.state.lang === "en");
check("no-power phone priced after 2 checks", n.state.node === "PRICE");

// Chargers ask quantity, no age/checks
let c = start("pitch"); for (const d of ["1", "6", "4"]) c = step(c.state, { digit: d });
check("chargers priced after qty", c.state.node === "PRICE" && c.state.items[0].qty === 4);

// Full mode: main menu, more items, decline, agent, points
let f = start("full"); f = step(f.state, { digit: "1" }); check("full -> main", f.state.node === "MAIN");
f = step(f.state, { digit: "0" }); check("0 -> agent", f.state.node === "AGENT" && f.expect.type === "end");
let g = start("full"); for (const d of ["1", "1", "6", "2"]) g = step(g.state, { digit: d });
check("full price", g.state.node === "PRICE"); g = step(g.state, {}); check("full -> more", g.state.node === "MORE");
g = step(g.state, { digit: "2" }); g = step(g.state, { digit: "4" }); check("not now -> decline", g.state.node === "DECLINE");
g = step(g.state, { digit: "1" }); check("decline save", g.expect.type === "save" && g.state.declineReason === "price");
g = step(g.state, {}); check("decline goodbye", g.expect.type === "end");
let p = start("full"); p = step(p.state, { digit: "1" }); p = step(p.state, { digit: "2" }); check("points ask", p.expect.type === "digits");
p = step(p.state, { digits: "0245550105" }); check("lookup", p.expect.type === "lookup");
p = step(p.state, { points: { available: 350, found: true } });
check("points said with worth", p.say.some((s) => s.kind === "en" && s.text === "three hundred and fifty points, worth three cedis"));
check("under 500: told how many are needed, call ends", p.expect.type === "end" && p.say.some((s) => s.kind === "prompt" && s.key === "voice.redeem.notyet"));
// redeem by phone, like *550# option 7
let q = start("full"); q = step(q.state, { digit: "1" }); q = step(q.state, { digit: "2" }); q = step(q.state, { digits: "0245550105" });
q = step(q.state, { points: { available: 900, found: true } });
check("redeem menu offered", q.state.node === "REDEEM_MENU");
q = step(q.state, { digit: "3" }); check("not enough for Mobile Money: stays on menu", q.state.node === "REDEEM_MENU" && q.say.some((s) => s.kind === "prompt" && s.key === "voice.redeem.short"));
q = step(q.state, { digit: "2" }); check("data chosen, asks to confirm", q.state.node === "REDEEM_CONFIRM" && q.state.reward === "data");
q = step(q.state, { digit: "1" }); check("confirm asks the page to redeem", q.expect.type === "redeem" && (q.expect as { reward: string }).reward === "data");
q = step(q.state, { redeemed: { ok: true } }); check("redeemed, call ends", q.expect.type === "end" && q.say.some((s) => s.kind === "prompt" && s.key === "voice.redeem.done"));

check("words", numberToWords(1210) === "one thousand two hundred and ten" && numberToWords(105) === "one hundred and five");
check("ref", spellRef("FC-1027") === "F, C, one, zero, two, seven");
check("state roundtrip", decodeState(encodeState(t.state)).ref === "FC-1027");
check("price says start with checking", priceSays(item)[0].kind === "prompt");
console.log(`${ok} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
