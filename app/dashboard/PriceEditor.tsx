"use client";
import { useEffect, useState } from "react";
import en from "@/locales/en.json";
import { CATEGORIES, DEFAULT_SCRAP_PAY_SHARE, DEFAULT_SHARE, type PriceContext, type PriceSettings } from "@/lib/prices";

const EN = en as Record<string, string>;

// AppCyclers' price table. Staff replace the starting values with real ones (buying prices, used prices from
// Jiji, repair shop rates). Every estimate uses these numbers, and "Learned" shows how far final prices have
// moved each category so far.
export default function PriceEditor() {
  const [ctx, setCtx] = useState<PriceContext | null>(null);
  const [draft, setDraft] = useState<PriceSettings>({});
  const [open, setOpen] = useState<string | null>("phone");
  const [saved, setSaved] = useState("");

  useEffect(() => {
    fetch("/api/pricing")
      .then((r) => r.json())
      .then((c: PriceContext) => {
        setCtx(c);
        setDraft(c.settings ?? {});
      });
  }, []);

  const setCat = (id: string, patch: (c: NonNullable<PriceSettings["categories"]>[keyof NonNullable<PriceSettings["categories"]>]) => void) => {
    setDraft((d) => {
      const next = structuredClone(d);
      next.categories ??= {};
      const key = id as keyof NonNullable<PriceSettings["categories"]>;
      next.categories[key] ??= {};
      patch(next.categories[key]!);
      return next;
    });
    setSaved("");
  };

  const save = async () => {
    const res = await fetch("/api/pricing", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) });
    if (res.ok) {
      const c = (await res.json()) as PriceContext;
      setCtx(c);
      setDraft(c.settings ?? {});
      setSaved("Saved. New price checks use these prices now.");
    } else setSaved("Could not save. Are you still signed in?");
  };

  const num = (v: string) => (v === "" ? undefined : Number(v));
  const field = "w-28 rounded border border-[#e0e0e0] bg-[#f9f9f9] px-2 py-1.5 text-right text-sm focus:border-sun-400 focus:bg-white focus:outline-none";

  return (
    <section id="prices" className="panel scroll-mt-24 p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Price table</h2>
          <p className="mt-1 max-w-2xl text-sm text-ink/70">
            Starting values are examples. Enter AppCyclers&apos; real prices: what a working item sells for when new, repair costs, and what parts earn per kg.
            After each collection, the final price you record teaches the system, shown under &quot;Learned&quot;.
          </p>
        </div>
        <button onClick={save} className="btn-primary min-h-[44px] px-6 text-sm">Save prices</button>
      </div>
      {saved && <p className="mt-3 rounded bg-sun-100 px-3 py-2 text-sm">{saved}</p>}

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="flex items-center justify-between gap-3 rounded-lg bg-paper p-4 text-sm">
          <span>
            <b>Customer share, repairable items</b>
            <span className="block text-xs text-ink/70">Of what the item is worth after repairs. Default {Math.round(DEFAULT_SHARE * 100)}%</span>
          </span>
          <span className="flex items-center gap-1">
            <input className={field} type="number" min={10} max={95} value={draft.share !== undefined ? Math.round(draft.share * 100) : ""} placeholder={String(DEFAULT_SHARE * 100)} onChange={(e) => setDraft((d) => ({ ...d, share: e.target.value === "" ? undefined : Number(e.target.value) / 100 }))} />%
          </span>
        </label>
        <label className="flex items-center justify-between gap-3 rounded-lg bg-paper p-4 text-sm">
          <span>
            <b>Customer share, parts and metals</b>
            <span className="block text-xs text-ink/70">Of what parts earn AppCyclers. Default {Math.round(DEFAULT_SCRAP_PAY_SHARE * 100)}%</span>
          </span>
          <span className="flex items-center gap-1">
            <input className={field} type="number" min={10} max={95} value={draft.scrapPayShare !== undefined ? Math.round(draft.scrapPayShare * 100) : ""} placeholder={String(DEFAULT_SCRAP_PAY_SHARE * 100)} onChange={(e) => setDraft((d) => ({ ...d, scrapPayShare: e.target.value === "" ? undefined : Number(e.target.value) / 100 }))} />%
          </span>
        </label>
      </div>

      <div className="mt-5 divide-y divide-[#eee] rounded-lg ring-1 ring-[#e0e0e0]">
        {CATEGORIES.filter((c) => c.id !== "other").map((c) => {
          const s = draft.categories?.[c.id] ?? {};
          const learned = ctx?.learning?.[c.id];
          return (
            <div key={c.id}>
              <button className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-paper" onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={open === c.id}>
                <span className="font-semibold">{EN[`cat.${c.id}`]}</span>
                <span className="text-xs text-ink/70">
                  {learned ? `Learned: ${learned.factor > 1 ? "+" : ""}${Math.round((learned.factor - 1) * 100)}% from ${learned.sales} ${learned.sales === 1 ? "sale" : "sales"}` : "Learned: no sales yet"}
                </span>
              </button>
              {open === c.id && (
                <div className="grid gap-6 bg-paper/60 px-4 pb-5 pt-2 lg:grid-cols-3">
                  {c.brands.length > 0 && c.brands.some((b) => b.newPrice > 0) && (
                    <div>
                      <p className="mb-2 text-xs font-semibold uppercase text-ink/70">Price when new (GH¢)</p>
                      {c.brands.filter((b) => b.newPrice > 0).map((b) => (
                        <label key={b.id} className="flex items-center justify-between gap-2 py-1 text-sm">
                          {b.name}
                          <input className={field} type="number" min={0} placeholder={String(b.newPrice)} value={s.brands?.[b.id] ?? ""} onChange={(e) => setCat(c.id, (x) => { x!.brands = { ...(x!.brands || {}), [b.id]: num(e.target.value)! }; if (e.target.value === "") delete x!.brands[b.id]; })} />
                        </label>
                      ))}
                    </div>
                  )}
                  {c.checks.some((k) => !k.fatal) && (
                    <div>
                      <p className="mb-2 text-xs font-semibold uppercase text-ink/70">Repair cost (GH¢)</p>
                      {c.checks.filter((k) => !k.fatal).map((k) => (
                        <label key={k.id} className="flex items-center justify-between gap-2 py-1 text-sm">
                          {EN[`rep.${k.id}`] ?? k.id}
                          <input className={field} type="number" min={0} placeholder={String(k.repairCost)} value={s.repairs?.[k.id] ?? ""} onChange={(e) => setCat(c.id, (x) => { x!.repairs = { ...(x!.repairs || {}), [k.id]: num(e.target.value)! }; if (e.target.value === "") delete x!.repairs[k.id]; })} />
                        </label>
                      ))}
                    </div>
                  )}
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase text-ink/70">Parts and metals</p>
                    <label className="flex items-center justify-between gap-2 py-1 text-sm">
                      GH¢ per kg
                      <input className={field} type="number" min={0} placeholder={String(c.scrapPerKg)} value={s.scrapPerKg ?? ""} onChange={(e) => setCat(c.id, (x) => { x!.scrapPerKg = num(e.target.value); })} />
                    </label>
                    <p className="mt-2 text-xs text-ink/70">Empty boxes use the starting value shown in grey.</p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
