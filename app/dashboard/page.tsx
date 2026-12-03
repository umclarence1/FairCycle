"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CATEGORIES, COLLECTION_DAY_TARGET, cedis, type Learning, type PledgeItemLike, type PriceContext } from "@/lib/prices";
import en from "@/locales/en.json";
import PriceEditor from "./PriceEditor";

const EN = en as Record<string, string>;
// Plain-English summary of what the customer answered, for staff.
function describe(i: PledgeItemLike) {
  const parts: string[] = [];
  if (i.ageId) parts.push(EN[`age.${i.ageId}`]);
  if (i.qty && i.qty > 1) parts.push(`${i.qty} items`);
  for (const [id, a] of Object.entries(i.checks ?? {})) {
    if (a === "yes") continue;
    parts.push(`${EN[`check.${id}`]} ${a === "no" ? "No" : "Not sure"}`);
  }
  return parts.join(" · ") || "No problems reported";
}
import type { DB, DeclineReason, Pledge } from "@/lib/types";

// AppCyclers staff dashboard (English only). Refreshes every 5 seconds so new pledges appear live during the demo.

const REASONS: Record<DeclineReason, string> = {
  price: "Price too low",
  distance: "Too far to hand over",
  data: "Worried about data",
  using: "Still using it",
  other: "Other",
};

const METHOD: Record<Pledge["method"], string> = { dropoff: "Drop-off", collection: "Collection Day", pickup: "Pick-up" };
const CHANNEL: Record<Pledge["channel"], string> = { web: "Web app", voice: "Phone line", agent: "Agent" };

function ago(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
}

export default function Dashboard() {
  const [db, setDb] = useState<DB | null>(null);
  const [scheduled, setScheduled] = useState<Record<string, { date: string }>>({});
  const [learning, setLearning] = useState<Learning>({});
  const [reviewing, setReviewing] = useState<Pledge | null>(null);

  const load = useCallback(async () => {
    const [res, sch, pr] = await Promise.all([
      fetch("/api/pledges", { cache: "no-store" }),
      fetch("/api/schedule", { cache: "no-store" }),
      fetch("/api/pricing", { cache: "no-store" }),
    ]);
    setDb(await res.json());
    if (sch.ok) setScheduled(await sch.json());
    if (pr.ok) setLearning(((await pr.json()) as PriceContext).learning ?? {});
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [load]);

  const stats = useMemo(() => {
    if (!db) return null;
    const p = db.pledges;
    const items = p.reduce((s, x) => s + x.items.length, 0);
    const kg = p.reduce((s, x) => s + x.totalKg, 0);
    const value = p.reduce((s, x) => s + Math.round((x.totalLow + x.totalHigh) / 2), 0);
    const checks = p.length + db.declines.length;
    const conversion = checks ? Math.round((p.length / checks) * 100) : 0;
    const repairable = p.flatMap((x) => x.items).filter((i) => i.estimate.route === "resale").length;
    // Estimate accuracy: how far the first estimate was from the price actually paid.
    const done = p.filter((x) => x.status === "collected" && x.finalPrice);
    const errs = done.map((x) => {
      const mid = (x.totalLow + x.totalHigh) / 2;
      return mid ? Math.abs((x.finalPrice! - mid) / mid) : 0;
    });
    const accuracy = errs.length ? Math.round((errs.reduce((a, b) => a + b, 0) / errs.length) * 100) : null;
    const toReview = p.filter((x) => x.status === "pending").length;

    const areas = new Map<string, { pledges: number; kg: number; items: number }>();
    p.filter((x) => x.method === "collection" && x.status !== "collected").forEach((x) => {
      const a = areas.get(x.area) ?? { pledges: 0, kg: 0, items: 0 };
      a.pledges += 1;
      a.kg += x.totalKg;
      a.items += x.items.length;
      areas.set(x.area, a);
    });
    const areaList = Array.from(areas.entries()).sort((a, b) => b[1].pledges - a[1].pledges);

    const reasons = (Object.keys(REASONS) as DeclineReason[]).map((r) => ({ r, n: db.declines.filter((d) => d.reason === r).length }));
    const maxReason = Math.max(1, ...reasons.map((x) => x.n));

    const channels = (Object.keys(CHANNEL) as Pledge["channel"][]).map((c) => ({ c, n: p.filter((x) => x.channel === c).length }));

    return { items, kg, value, checks, conversion, repairable, areaList, reasons, maxReason, channels, accuracy, done: done.length, toReview };
  }, [db]);

  if (!db || !stats) return <p className="py-20 text-center text-ink/70">Loading dashboard</p>;

  return (
    <div className="space-y-6">
      <div id="overview" className="flex scroll-mt-24 flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">Overview</h1>
          <p className="mt-1.5 text-ink/70">Pledges from the web app, phone line and agents, updated every 5 seconds.</p>
        </div>
        <button
          className="btn-ghost min-h-[44px] px-4 text-sm"
          onClick={async () => {
            await fetch("/api/reset", { method: "POST" });
            setScheduled({});
            load();
          }}
        >
          Reset demo data
        </button>
      </div>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[
          { label: "People pledged", value: db.pledges.length.toString(), note: `${stats.items} items` },
          { label: "E-waste pledged", value: `${stats.kg.toFixed(1)} kg`, note: "baseline: 242 kg in 14 days" },
          { label: "Estimated payouts", value: cedis(stats.value), note: "before inspection" },
          { label: "Checks that became hand-overs", value: `${stats.conversion}%`, note: `${db.pledges.length} of ${stats.checks} price checks` },
          { label: "Estimate accuracy", value: stats.accuracy === null ? "–" : `±${stats.accuracy}%`, note: `average gap to final price, ${stats.done} collected` },
        ].map((k, i) => (
          <div key={k.label} className={`panel p-5 ${i === 4 ? "col-span-2 lg:col-span-1" : ""}`}>
            <p className="text-[13px] font-medium text-ink/70">{k.label}</p>
            <p className="mt-1 font-display text-2xl font-bold text-brand-900 sm:text-[1.7rem]">{k.value}</p>
            <p className="mt-1 text-xs text-ink/70">{k.note}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <section id="collection" className="panel scroll-mt-24 p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="text-lg font-semibold">Collection Day readiness</h2>
            <span className="text-sm text-ink/70">{COLLECTION_DAY_TARGET} pledges unlock a free Collection Day</span>
          </div>
          <ul className="mt-5 space-y-4">
            {stats.areaList.map(([area, a]) => {
              const ready = a.pledges >= COLLECTION_DAY_TARGET;
              const isScheduled = Boolean(scheduled[area]);
              return (
                <li key={area} className={`rounded-xl p-4 ${ready ? "bg-leaf-50 ring-1 ring-leaf-600/30" : "bg-paper"}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold">{area}</p>
                      <p className="text-sm text-ink/70">
                        {a.pledges} {a.pledges === 1 ? "pledge" : "pledges"} · {a.items} {a.items === 1 ? "item" : "items"} · {a.kg.toFixed(1)} kg
                      </p>
                    </div>
                    {ready ? (
                      isScheduled ? (
                        <span className="rounded-full bg-leaf-600 px-3 py-1.5 text-sm font-bold text-white">Scheduled for {scheduled[area].date}</span>
                      ) : (
                        <button
                          className="btn-primary min-h-[40px] px-4 text-sm"
                          onClick={async () => {
                            const r = await fetch("/api/schedule", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ area }) });
                            if (r.ok) setScheduled(await r.json());
                          }}
                        >
                          Schedule Collection Day
                        </button>
                      )
                    ) : (
                      <span className="text-sm font-bold text-ink/70">{COLLECTION_DAY_TARGET - a.pledges} more needed</span>
                    )}
                  </div>
                  <div className="mt-3 flex gap-1.5">
                    {Array.from({ length: COLLECTION_DAY_TARGET }).map((_, i) => (
                      <span key={i} className={`h-2 flex-1 rounded-full ${i < a.pledges ? (ready ? "bg-leaf-600" : "bg-sun-400") : "bg-ink/10"}`} />
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <div className="space-y-6">
          <section id="declines" className="panel scroll-mt-24 p-6">
            <h2 className="text-lg font-semibold">Why people said no</h2>
            <p className="mt-1 text-sm text-ink/70">{db.declines.length} people checked a price but did not hand over</p>
            <ul className="mt-5 space-y-3.5">
              {stats.reasons
                .slice()
                .sort((a, b) => b.n - a.n)
                .map(({ r, n }) => (
                  <li key={r}>
                    <div className="flex justify-between text-[15px]">
                      <span>{REASONS[r]}</span>
                      <b>{n}</b>
                    </div>
                    <div className="mt-1 h-2.5 rounded-full bg-ink/5">
                      <div className={`h-2.5 rounded-full ${r === "price" ? "bg-clay-600" : "bg-clay-400/60"}`} style={{ width: `${(n / stats.maxReason) * 100}%` }} />
                    </div>
                  </li>
                ))}
            </ul>
          </section>

          <section className="panel p-6" aria-labelledby="learning-h">
            <h2 id="learning-h" className="text-lg font-semibold">Learning from final prices</h2>
            <p className="mt-1 text-sm text-ink/70">Each price paid after inspection moves future estimates for that item type. Fully trusted after 10 sales.</p>
            <ul className="mt-4 space-y-2.5">
              {Object.entries(learning).length === 0 && <li className="text-sm text-ink/70">No final prices recorded yet.</li>}
              {Object.entries(learning)
                .sort((a, b) => b[1].sales - a[1].sales)
                .map(([cat, l]) => {
                  const pct = Math.round((l.factor - 1) * 100);
                  return (
                    <li key={cat} className="flex items-center justify-between gap-3 text-[15px]">
                      <span>{EN[`cat.${cat}`] ?? cat}</span>
                      <span className="flex items-center gap-3">
                        <span className="text-xs text-ink/70">{l.sales} {l.sales === 1 ? "sale" : "sales"}</span>
                        <span className={`min-w-[64px] rounded-full px-2.5 py-0.5 text-center text-sm font-semibold ${pct > 0 ? "bg-brand-50 text-brand-800" : pct < 0 ? "bg-clay-50 text-clay-600" : "bg-paper text-ink/70"}`}>
                          {pct > 0 ? "+" : ""}{pct}%
                        </span>
                      </span>
                    </li>
                  );
                })}
            </ul>
          </section>

          <section className="panel p-6">
            <h2 className="text-lg font-semibold">How people reached us</h2>
            <div className="mt-4 flex h-3 overflow-hidden rounded-full">
              {stats.channels.map(({ c, n }, i) => (
                <span key={c} className={["bg-brand-800", "bg-sun-400", "bg-leaf-600"][i]} style={{ width: `${(n / Math.max(1, db.pledges.length)) * 100}%` }} />
              ))}
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {stats.channels.map(({ c, n }, i) => (
                <li key={c} className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${["bg-brand-800", "bg-sun-400", "bg-leaf-600"][i]}`} />
                  {CHANNEL[c]} <b>{n}</b>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <section id="pledges" className="panel scroll-mt-24 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 pt-6">
          <h2 className="text-lg font-semibold">Pledges</h2>
          <span className="rounded-full bg-sun-100 px-3 py-1 text-xs font-semibold text-ink/75">{stats.toReview} waiting for price confirmation</span>
        </div>
        {/* phones: one card per pledge */}
        <ul className="mt-4 divide-y divide-[#eee] md:hidden">
          {db.pledges.slice(0, 15).map((p) => (
            <li key={p.id} className={`px-5 py-4 ${p.id.startsWith("seed") ? "" : "bg-sun-100/50"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-brand-800">{p.ref}</p>
                  <p className="truncate text-sm">{p.name} · {p.area}</p>
                </div>
                <StatusBadge p={p} />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink/70">
                <span className="font-semibold text-ink">{cedis(p.totalLow)}–{p.totalHigh}</span>
                <span>{p.items.length} {p.items.length === 1 ? "item" : "items"}</span>
                <span>{METHOD[p.method]}</span>
                {p.channel === "voice" && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-800">Phone line</span>}
                <span>{ago(p.createdAt)}</span>
              </div>
              <button className="mt-3 w-full rounded-lg px-3 py-2 text-sm font-semibold text-brand-800 ring-1 ring-brand-200 hover:bg-brand-50" onClick={() => setReviewing(p)}>
                {p.status === "collected" ? "View" : "Review"}
              </button>
            </li>
          ))}
        </ul>
        {/* tablets and computers: full table */}
        <div className="mt-4 hidden overflow-x-auto md:block">
          <table className="w-full min-w-[960px] text-left text-[15px]">
            <thead className="bg-paper text-sm text-ink/70">
              <tr>
                <th className="px-6 py-3 font-bold">Ref</th>
                <th className="px-3 py-3 font-bold">Name</th>
                <th className="px-3 py-3 font-bold">Area</th>
                <th className="px-3 py-3 font-bold">Items</th>
                <th className="px-3 py-3 font-bold">Hand-over</th>
                <th className="px-3 py-3 font-bold">Estimate</th>
                <th className="px-3 py-3 font-bold">Status</th>
                <th className="px-3 py-3 text-right font-bold">When</th>
                <th className="px-6 py-3 text-right font-bold"><span className="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/5">
              {db.pledges.slice(0, 15).map((p) => (
                <tr key={p.id} className={p.id.startsWith("seed") ? "" : "bg-sun-100/50"}>
                  <td className="whitespace-nowrap px-6 py-3 font-bold text-brand-800">{p.ref}</td>
                  <td className="whitespace-nowrap px-3 py-3">{p.name}</td>
                  <td className="px-3 py-3">{p.area}</td>
                  <td className="px-3 py-3">
                    <span className="flex items-center gap-1">
                      {p.items.slice(0, 4).map((i, k) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={k} src={i.photo || CATEGORIES.find((c) => c.id === i.categoryId)?.image} alt="" className={`h-7 w-7 rounded-md ${i.photo ? "object-cover ring-2 ring-sun-400" : "object-contain"}`} />
                      ))}
                      <span className="ml-1 text-ink/70">{p.items.length}</span>
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    {METHOD[p.method]}{" "}
                    {p.channel === "voice" ? (
                      <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-800">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2" /></svg>
                        Phone line
                      </span>
                    ) : (
                      <span className="text-ink/70">· {CHANNEL[p.channel]}</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 font-bold">
                    {cedis(p.totalLow)}–{p.totalHigh}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <StatusBadge p={p} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right text-ink/70">{ago(p.createdAt)}</td>
                  <td className="px-6 py-3 text-right">
                    <button className="rounded-lg px-3 py-1.5 text-sm font-semibold text-brand-800 ring-1 ring-brand-200 hover:bg-brand-50" onClick={() => setReviewing(p)}>
                      {p.status === "collected" ? "View" : "Review"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <PriceEditor />
      {reviewing && (
        <ReviewDrawer
          pledge={reviewing}
          onClose={() => setReviewing(null)}
          onSaved={() => {
            setReviewing(null);
            load();
          }}
        />
      )}
    </div>
  );
}


function StatusBadge({ p }: { p: Pledge }) {
  const map = {
    pending: ["Estimate only", "bg-sun-100 text-ink/75"],
    confirmed: ["Price confirmed", "bg-sky-50 text-sky-800"],
    collected: ["Collected", "bg-brand-50 text-brand-800"],
  } as const;
  const [label, cls] = map[p.status ?? "pending"];
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${cls}`}>{label}</span>;
}

// Staff look at the photos and details, confirm the price before collection, then record the price paid.
function ReviewDrawer({ pledge, onClose, onSaved }: { pledge: Pledge; onClose: () => void; onSaved: () => void }) {
  const mid = Math.round((pledge.totalLow + pledge.totalHigh) / 2);
  const [price, setPrice] = useState(String(pledge.finalPrice ?? pledge.confirmedPrice ?? mid));
  const [note, setNote] = useState(pledge.staffNote ?? "");
  const [saving, setSaving] = useState(false);
  const save = async (status: Pledge["status"]) => {
    setSaving(true);
    await fetch(`/api/pledges/${pledge.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(status === "collected" ? { status, finalPrice: price, staffNote: note } : { status, confirmedPrice: price, staffNote: note }),
    });
    setSaving(false);
    onSaved();
  };
  const diff = Number(price) - mid;
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={`Review ${pledge.ref}`}>
      <button className="absolute inset-0 bg-black/40" onClick={onClose} aria-label="Close" />
      <div className="rise absolute inset-y-0 right-0 flex w-full max-w-lg flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-black/5 px-6 py-4">
          <div>
            <p className="text-lg font-semibold">{pledge.ref}</p>
            <p className="text-sm text-ink/70">{pledge.name} · {pledge.phone} · {pledge.area}</p>
          </div>
          <button className="grid h-10 w-10 place-items-center rounded-lg hover:bg-paper" onClick={onClose} aria-label="Close">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <ul className="space-y-4">
            {pledge.items.map((i, k) => (
              <li key={k} className="rounded-xl ring-1 ring-black/10">
                {i.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={i.photo} alt="Item photo from customer" className="max-h-64 w-full rounded-t-xl bg-paper object-contain" />
                ) : (
                  <div className="flex items-center gap-3 rounded-t-xl bg-paper px-4 py-3 text-sm text-ink/70">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={CATEGORIES.find((c) => c.id === i.categoryId)?.image} alt="" className="h-8 w-8" /> No photo sent
                  </div>
                )}
                <div className="p-4 text-sm">
                  <p className="font-semibold">{i.customName || i.estimate.brandName || EN[`cat.${i.categoryId}`]} · {EN[`cat.${i.categoryId}`]}</p>
                  <p className="text-ink/70">{describe(i)}</p>
                  {i.note && <p className="mt-1 rounded-lg bg-sun-100 px-3 py-2 text-ink/80">“{i.note}”</p>}
                  <p className="mt-2">
                    Estimate <b>{cedis(i.estimate.low)} – {i.estimate.high}</b> <span className="text-ink/70">· parts {cedis(i.estimate.partsValue)}</span>
                  </p>
                  {i.estimate.route === "review" && <p className="mt-1 text-xs font-semibold text-clay-600">Needs a price from AppCyclers</p>}
                </div>
              </li>
            ))}
          </ul>
          <div className="rounded-xl bg-paper p-4">
            <label className="label" htmlFor="price">{pledge.status === "pending" ? "Confirmed price for all items (GH¢)" : "Price paid for all items (GH¢)"}</label>
            <input id="price" className="input" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ""))} />
            <p className={`mt-2 text-xs ${Math.abs(diff) > mid * 0.15 ? "text-clay-600" : "text-ink/70"}`}>
              Estimate midpoint {cedis(mid)} · {diff === 0 ? "same as estimate" : `${diff > 0 ? "+" : ""}${cedis(diff).replace("GH¢-", "-GH¢")} vs estimate`}
            </p>
            <label className="label mt-4" htmlFor="note">Reason if the price changed</label>
            <input id="note" className="input" placeholder="For example: screen also cracked, charger missing" value={note} onChange={(e) => setNote(e.target.value)} />
            <p className="mt-2 text-xs text-ink/70">The customer gets this price and reason by SMS. Every recorded price improves future estimates.</p>
          </div>
        </div>
        <div className="flex flex-col gap-2 border-t border-black/5 px-6 py-4 sm:flex-row">
          {pledge.status !== "collected" && (
            <button className="btn-ghost flex-1" disabled={saving} onClick={() => save("confirmed")}>Confirm price</button>
          )}
          <button className="btn-primary flex-1" disabled={saving} onClick={() => save("collected")}>
            {pledge.status === "collected" ? "Update price paid" : "Mark as paid"}
          </button>
        </div>
      </div>
    </div>
  );
}
