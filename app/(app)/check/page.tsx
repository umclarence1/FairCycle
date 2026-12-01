"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Camera, Check as CheckIcon, MapPin, Minus, Plus, Store, CalendarDays, Truck, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import {
  AGES,
  CATEGORIES,
  COLLECTION_DAY_TARGET,
  MAX_QTY,
  cedis,
  estimate,
  getCategory,
  isComplete,
  visibleChecks,
  type Answer,
  type ItemInput,
  type PriceContext,
} from "@/lib/prices";
import { AGENTS, AREAS, nextSaturday } from "@/lib/areas";
import PriceTicket from "@/components/PriceTicket";
import type { DeclineReason, HandoverMethod, Pledge } from "@/lib/types";

// Price check in 3 screens: 1) what is it  2) its condition  3) price + hand-over + details.
// Chargers, batteries and "something else" skip screen 2.
type Step = "what" | "state" | "price" | "done" | "decline" | "declined";
const STEPS: Step[] = ["what", "state", "price"];

export default function CheckPage() {
  return (
    <Suspense>
      <Check />
    </Suspense>
  );
}

// Shrinks a photo in the browser to about 900px so it uploads fast on mobile data.
async function shrinkPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  const img = document.createElement("img");
  await new Promise((ok, fail) => {
    img.onload = ok;
    img.onerror = fail;
    img.src = url;
  });
  const scale = Math.min(1, 900 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(url);
  return canvas.toDataURL("image/jpeg", 0.72);
}

function Check() {
  const { t } = useI18n();
  const params = useSearchParams();
  const [step, setStep] = useState<Step>("what");
  // Coming from a "What we accept" tile: start with that item already chosen.
  const [draft, setDraft] = useState<Partial<ItemInput>>(() => {
    const item = params.get("item");
    return item && CATEGORIES.some((c) => c.id === item) ? { categoryId: item as ItemInput["categoryId"], qty: 1 } : {};
  });
  const [items, setItems] = useState<ItemInput[]>([]);
  const [ctx, setCtx] = useState<PriceContext>({});
  const [method, setMethod] = useState<HandoverMethod | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", area: "", referredBy: "" });
  const [saving, setSaving] = useState(false);
  const [pledge, setPledge] = useState<(Pledge & { areaCount: number }) | null>(null);
  const top = useRef<HTMLDivElement>(null);

  // AppCyclers' current prices and what the system has learned, so the estimate here matches the one saved.
  useEffect(() => {
    fetch("/api/pricing")
      .then((r) => r.json())
      .then(setCtx)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const ref = params.get("ref");
    if (ref) setForm((f) => ({ ...f, referredBy: ref }));
  }, [params]);

  const cat = draft.categoryId ? getCategory(draft.categoryId) : null;
  const hasState = Boolean(cat && (cat.askAge || cat.checks.length));
  // On the price screen the item is already in the list, so look at the last one added.
  const lastCat = items.length ? getCategory(items[items.length - 1].categoryId) : null;
  const usedState = cat ? hasState : Boolean(lastCat && (lastCat.askAge || lastCat.checks.length));
  const steps = usedState || step === "state" ? STEPS : STEPS.filter((s) => s !== "state");
  const whatDone = Boolean(cat && (cat.id === "other" ? draft.customName?.trim() : !cat.brands.length || draft.brandId));
  const ready = isComplete(draft);
  const all = useMemo(() => items.map((i) => ({ input: i, est: estimate(i, ctx) })), [items, ctx]);
  const totalLow = all.reduce((s, x) => s + x.est.low, 0);
  const totalHigh = all.reduce((s, x) => s + x.est.high, 0);

  const nameOf = (i: Partial<ItemInput>) => {
    if (!i.categoryId) return "";
    const c = getCategory(i.categoryId);
    if (i.customName?.trim()) return i.customName.trim();
    const b = c.brands.find((x) => x.id === i.brandId);
    const qty = c.quantity && (i.qty ?? 1) > 1 ? `${i.qty} × ` : "";
    if (!b) return qty + t(`cat.${c.id}`);
    return qty + t(`brand.${b.id}`, b.name);
  };

  const go = (s: Step) => {
    setStep(s);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Adds the item being described to the list and shows the price screen.
  const toPrice = () => {
    if (!isComplete(draft)) return;
    setItems((l) => [...l, draft as ItemInput]);
    setDraft({});
    go("price");
  };

  const back = () => {
    if (step === "state") return go("what");
    if (step === "decline") return go("price");
    if (step === "what" && items.length) return go("price");
  };

  const submit = async () => {
    if (!method) return;
    setSaving(true);
    try {
      const res = await fetch("/api/pledges", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, method, items }) });
      if (res.ok) {
        setPledge(await res.json());
        go("done");
      }
    } finally {
      setSaving(false);
    }
  };

  const decline = async (reason: DeclineReason) => {
    await fetch("/api/declines", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reason,
        area: form.area || undefined,
        items: items.map((i) => nameOf(i)).join("; "),
        offerMid: all.reduce((s, x) => s + x.est.mid, 0),
      }),
    });
    go("declined");
  };

  const restart = () => {
    setDraft({});
    setItems([]);
    setPledge(null);
    setMethod(null);
    go("what");
  };

  if (step === "done" && pledge) return <Done pledge={pledge} method={pledge.method} onAgain={restart} />;

  if (step === "declined")
    return (
      <div className="panel mx-auto max-w-lg p-10 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand-50 text-brand-800"><CheckIcon size={30} strokeWidth={2.5} /></span>
        <p className="mt-4 text-lg font-semibold">{t("decline.thanks")}</p>
        <Link href="/" className="btn-primary mt-6">{t("decline.home")}</Link>
      </div>
    );

  const stepIndex = steps.indexOf(step === "decline" ? "price" : step);

  return (
    <div ref={top} className="mx-auto max-w-3xl scroll-mt-28">
      <h1 className="text-2xl font-bold sm:text-3xl">{t("check.title")}</h1>

      {/* Progress: 2 or 3 steps */}
      <ol className="mt-4 flex items-center gap-2" aria-label="Progress">
        {steps.map((s, i) => (
          <li key={s} className="flex flex-1 items-center gap-2">
            <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${i < stepIndex ? "bg-brand-800 text-white" : i === stepIndex ? "bg-sun-400 text-ink" : "bg-white text-ink/70 ring-1 ring-black/10"}`}>
              {i < stepIndex ? <CheckIcon size={14} strokeWidth={3} /> : i + 1}
            </span>
            <span className={`text-sm font-medium ${i <= stepIndex ? "text-ink" : "text-ink/70"}`}>{t(`steps.${s}`)}</span>
            {i < steps.length - 1 && <span className={`h-px flex-1 ${i < stepIndex ? "bg-brand-800" : "bg-black/10"}`} />}
          </li>
        ))}
      </ol>

      <div className="panel mt-5 p-5 sm:p-8">
        {(step === "state" || step === "decline" || (step === "what" && items.length > 0)) && (
          <button onClick={back} className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-ink/70 hover:text-brand-800">
            <ArrowLeft size={16} /> {t("step.back")}
          </button>
        )}

        {/* SCREEN 1: WHAT IS IT */}
        {step === "what" && (
          <section className="rise">
            <Heading k="q.what" />
            <div className="mt-5 grid grid-cols-3 gap-2.5 sm:gap-3">
              {CATEGORIES.map((c) => {
                const on = draft.categoryId === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => setDraft({ categoryId: c.id, qty: 1 })}
                    aria-pressed={on}
                    className={`flex flex-col items-center gap-2 rounded-lg p-3 text-center transition sm:p-4 ${on ? "bg-sun-100 ring-2 ring-sun-400" : "bg-white ring-1 ring-[#e0e0e0] hover:bg-paper"}`}
                  >
                    <Image src={c.image} alt="" width={120} height={120} className={`h-14 w-14 rounded object-contain mix-blend-multiply sm:h-16 sm:w-16 ${c.id === "other" ? "object-cover" : ""}`} />
                    <span className="text-[13px] font-medium leading-tight sm:text-sm">{t(`cat.${c.id}`)}</span>
                  </button>
                );
              })}
            </div>

            {cat && cat.brands.length > 0 && (
              <div className="rise mt-7">
                <Heading k="q.brand" small />
                <div className="mt-3 flex flex-wrap gap-2">
                  {cat.brands.map((b) => (
                    <Chip key={b.id} on={draft.brandId === b.id} onClick={() => setDraft((d) => ({ ...d, brandId: b.id }))}>
                      {t(`brand.${b.id}`, b.name)}
                    </Chip>
                  ))}
                </div>
                {draft.brandId && cat.id !== "battery" && cat.id !== "appliance" && cat.id !== "tv" && (
                  <div className="mt-4">
                    <label className="label" htmlFor="model">{t("q.model")}</label>
                    <input id="model" className="input" placeholder={t("q.model.ph")} value={draft.customName || ""} onChange={(e) => setDraft((d) => ({ ...d, customName: e.target.value }))} />
                  </div>
                )}
              </div>
            )}

            {cat?.id === "other" && (
              <div className="rise mt-7">
                <label className="label" htmlFor="other">{t("q.other.name")}</label>
                <input id="other" autoFocus className="input" placeholder={t("q.other.ph")} value={draft.customName || ""} onChange={(e) => setDraft((d) => ({ ...d, customName: e.target.value }))} />
              </div>
            )}

            {cat?.quantity && (cat.id === "small" || draft.brandId) && (
              <div className="rise mt-7">
                <Heading k="q.qty" small />
                <div className="mt-3 flex items-center gap-3">
                  <button className="grid h-12 w-12 place-items-center rounded ring-1 ring-[#e0e0e0] hover:bg-paper" aria-label="−" onClick={() => setDraft((d) => ({ ...d, qty: Math.max(1, (d.qty ?? 1) - 1) }))}>
                    <Minus size={18} />
                  </button>
                  <span className="w-12 text-center text-2xl font-bold">{draft.qty ?? 1}</span>
                  <button className="grid h-12 w-12 place-items-center rounded ring-1 ring-[#e0e0e0] hover:bg-paper" aria-label="+" onClick={() => setDraft((d) => ({ ...d, qty: Math.min(MAX_QTY, (d.qty ?? 1) + 1) }))}>
                    <Plus size={18} />
                  </button>
                </div>
              </div>
            )}

            <button className="btn-primary mt-8 w-full sm:w-auto sm:px-10" disabled={!whatDone} onClick={() => (hasState ? go("state") : toPrice())}>
              {hasState ? t("continue") : t("see.price")}
            </button>
          </section>
        )}

        {/* SCREEN 2: CONDITION */}
        {step === "state" && cat && (
          <section className="rise">
            <Heading k="q.state" help="q.state.help" />
            {cat.askAge && (
              <div className="mt-6">
                <Heading k="q.age" small />
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {AGES.map((a) => (
                    <Chip key={a.id} block on={draft.ageId === a.id} onClick={() => setDraft((d) => ({ ...d, ageId: a.id }))}>
                      {t(`age.${a.id}`)}
                    </Chip>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-6 space-y-5">
              {visibleChecks(cat, draft.checks).map((c) => (
                <div key={c.id}>
                  <Heading k={`check.${c.id}`} small />
                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    {(["yes", "no", "unsure"] as Answer[]).map((a) => (
                      <Chip key={a} block on={draft.checks?.[c.id] === a} tone={a} onClick={() => setDraft((d) => ({ ...d, checks: { ...(d.checks || {}), [c.id]: a } }))}>
                        {t(`ans.${a}`)}
                      </Chip>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <label className="label mt-6" htmlFor="note">{t("q.note")}</label>
            <textarea id="note" rows={2} className="input min-h-[72px] py-3" placeholder={t("q.note.ph")} value={draft.note || ""} onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))} />
            <button className="btn-primary mt-7 w-full sm:w-auto sm:px-10" disabled={!ready} onClick={toPrice}>{t("see.price")}</button>
          </section>
        )}

        {/* SCREEN 3: PRICE + HAND-OVER */}
        {step === "price" && all.length > 0 && (
          <section className="rise space-y-7">
            <PriceTicket est={all[all.length - 1].est} title={nameOf(all[all.length - 1].input)} />

            <div>
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">{t("items.title")}</h2>
                <button className="text-sm font-semibold text-brand-800 hover:underline" onClick={() => { setDraft({}); go("what"); }}>
                  + {t("items.add")}
                </button>
              </div>
              <ul className="mt-3 divide-y divide-[#eee] rounded-lg ring-1 ring-[#e0e0e0]">
                {all.map(({ input, est }, i) => (
                  <li key={i} className="flex items-center gap-3 px-4 py-3">
                    <Image src={getCategory(input.categoryId).image} alt="" width={80} height={80} className="h-10 w-10 rounded object-contain" />
                    <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{nameOf(input)}</span>
                    <span className="whitespace-nowrap text-sm font-semibold">{est.route === "review" ? "—" : `${cedis(est.low)}–${est.high}`}</span>
                    <button onClick={() => { const next = items.filter((_, k) => k !== i); setItems(next); if (!next.length) go("what"); }} className="grid h-8 w-8 place-items-center rounded text-ink/70 hover:bg-paper hover:text-clay-600" aria-label={t("items.remove")}>
                      <X size={16} />
                    </button>
                  </li>
                ))}
                {all.length > 1 && (
                  <li className="flex justify-between bg-paper px-4 py-3 font-semibold">
                    <span>{t("items.total")}</span>
                    <span className="text-brand-800">{cedis(totalLow)}–{totalHigh}</span>
                  </li>
                )}
              </ul>
              <p className="mt-2 text-xs text-ink/70">{t("items.tip")}</p>
            </div>

            <div>
              <Heading k="handover.title" small />
              <div className="mt-3 grid gap-2.5">
                {([
                  ["dropoff", Store],
                  ["collection", CalendarDays],
                  ["pickup", Truck],
                ] as const).map(([m, Icon]) => (
                  <button key={m} onClick={() => setMethod(m)} aria-pressed={method === m} className={`flex items-start gap-3 rounded-lg px-4 py-3.5 text-left transition ${method === m ? "bg-sun-100 ring-2 ring-sun-400" : "ring-1 ring-[#e0e0e0] hover:bg-paper"}`}>
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded bg-brand-50 text-brand-800"><Icon size={20} /></span>
                    <span>
                      <span className="block font-semibold">{t(`handover.${m}`)}</span>
                      <span className="block text-sm text-ink/70">{t(`handover.${m}.text`)}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {method && (
              <form className="rise space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="name">{t("details.name")}</label>
                    <input id="name" className="input" required autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                  </div>
                  <div>
                    <label className="label" htmlFor="phone">{t("details.phone")}</label>
                    <input id="phone" className="input" required inputMode="tel" autoComplete="tel" placeholder="024 000 0000" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="area">{t("details.area")}</label>
                  <select id="area" className="input" required value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })}>
                    <option value="">{t("details.area.choose")}</option>
                    {AREAS.map((a) => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </select>
                  {form.area && method === "dropoff" && AGENTS[form.area] && (
                    <p className="mt-2 flex items-center gap-2 text-sm text-ink/70"><MapPin size={16} className="text-brand-800" /> {AGENTS[form.area].name}, {AGENTS[form.area].landmark}</p>
                  )}
                </div>
                <details className="text-sm" open={Boolean(form.referredBy)}>
                  <summary className="cursor-pointer font-medium text-ink/70">{t("details.referral")}</summary>
                  <input aria-label={t("details.referral")} className="input mt-2" value={form.referredBy} onChange={(e) => setForm({ ...form, referredBy: e.target.value })} />
                </details>
                <button className="btn-primary w-full" disabled={saving}>{saving ? t("details.sending") : t("details.submit")}</button>
                <p className="text-xs text-ink/70">{t("details.privacy")}</p>
              </form>
            )}

            <button className="w-full text-center text-sm text-ink/70 hover:text-ink hover:underline" onClick={() => go("decline")}>{t("price.notnow")}</button>
          </section>
        )}

        {step === "decline" && (
          <section className="rise">
            <Heading k="decline.title" />
            <div className="mt-5 grid gap-2.5">
              {(["price", "distance", "data", "using", "other"] as DeclineReason[]).map((r) => (
                <button key={r} className="choice" onClick={() => decline(r)}>{t(`decline.${r}`)}</button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function Heading({ k, help, small = false }: { k: string; help?: string; small?: boolean }) {
  const { t } = useI18n();
  return (
    <div>
      <h2 className={small ? "text-[17px] font-semibold" : "text-xl font-bold sm:text-2xl"}>{t(k)}</h2>
      {help && <p className="mt-1.5 text-ink/70">{t(help)}</p>}
    </div>
  );
}

function Chip({ on, onClick, children, block = false, tone }: { on: boolean; onClick: () => void; children: React.ReactNode; block?: boolean; tone?: Answer }) {
  const active = tone === "no" ? "bg-clay-50 ring-2 ring-clay-400 text-clay-600" : tone === "unsure" ? "bg-paper ring-2 ring-ink/30" : "bg-sun-100 ring-2 ring-sun-400 text-brand-900";
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className={`min-h-[48px] rounded px-4 py-2 text-[15px] font-medium transition ${block ? "w-full" : ""} ${on ? active : "bg-white ring-1 ring-[#e0e0e0] hover:bg-paper"}`}>
      {children}
    </button>
  );
}

function Done({ pledge, method, onAgain }: { pledge: Pledge & { areaCount: number }; method: HandoverMethod; onAgain: () => void }) {
  const { t } = useI18n();
  const agent = AGENTS[pledge.area];
  const ready = pledge.areaCount >= COLLECTION_DAY_TARGET;
  const [copied, setCopied] = useState(false);
  const [sent, setSent] = useState<number[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const [photoFor, setPhotoFor] = useState(0);

  const sendPhoto = async (file: File) => {
    const photo = await shrinkPhoto(file);
    const res = await fetch("/api/photo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: pledge.id, phone: pledge.phone, index: photoFor, photo }) });
    if (res.ok) setSent((s) => [...s, photoFor]);
  };

  return (
    <div className="rise mx-auto max-w-2xl space-y-5">
      <div className="ticket px-6 py-7 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-sun-400 text-ink"><CheckIcon size={28} strokeWidth={3} /></span>
        <h1 className="mt-4 text-2xl font-bold sm:text-3xl">{t("done.title")}</h1>
        <p className="mt-4 text-sm text-white/70">{t("done.ref")}</p>
        <p className="font-display text-4xl font-bold tracking-wide text-sun-400 sm:text-5xl">{pledge.ref}</p>
        <div className="tear" aria-hidden />
        <div className="grid grid-cols-2 gap-4 text-left">
          <div>
            <p className="text-sm text-white/65">{t("done.estimate")}</p>
            <p className="font-display text-xl font-bold sm:text-2xl">{cedis(pledge.totalLow)} – {pledge.totalHigh}</p>
          </div>
          <div>
            <p className="text-sm text-white/65">{t("done.points")}</p>
            <p className="font-display text-xl font-bold text-sun-300 sm:text-2xl">{pledge.points}</p>
          </div>
        </div>
      </div>

      <div className="panel p-6">
        {method === "dropoff" && agent && (
          <>
            <p className="font-semibold text-brand-900">{t("done.dropoff")}</p>
            <p className="mt-1 flex items-center gap-2"><MapPin size={16} className="text-brand-800" /> {agent.name}, {agent.landmark}</p>
          </>
        )}
        {method === "collection" &&
          (ready ? (
            <>
              <p className="font-semibold text-brand-900">{t("done.collection.ready")}</p>
              <p className="mt-1">{pledge.area} · {nextSaturday()}</p>
            </>
          ) : (
            <>
              <p className="font-semibold text-brand-900">{t("done.collection.waiting")} {pledge.areaCount} / {COLLECTION_DAY_TARGET}</p>
              <div className="mt-3 flex gap-1.5" aria-hidden>
                {Array.from({ length: COLLECTION_DAY_TARGET }).map((_, i) => (
                  <span key={i} className={`h-2 flex-1 rounded-full ${i < pledge.areaCount ? "bg-brand-700" : "bg-black/10"}`} />
                ))}
              </div>
              <p className="mt-2 text-sm text-ink/70">{t("done.collection.goal")}</p>
            </>
          ))}
        {method === "pickup" && <p className="font-semibold text-brand-900">{t("done.pickup")}</p>}
        <p className="mt-4 text-sm text-ink/70">{t("done.sms")} {t("price.data")}</p>
      </div>

      <div className="panel p-6">
        <h2 className="font-semibold">{t("done.photo.title")}</h2>
        <p className="mt-1 text-sm text-ink/70">{t("done.photo.text")}</p>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) sendPhoto(f);
            e.target.value = "";
          }}
        />
        <ul className="mt-4 space-y-2">
          {pledge.items.map((it, i) => (
            <li key={i} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 ring-1 ring-[#e0e0e0]">
              <span className="flex min-w-0 items-center gap-2">
                <Image src={getCategory(it.categoryId).image} alt="" width={80} height={80} className="h-9 w-9 rounded object-contain" />
                <span className="truncate text-sm font-medium">{it.customName || it.estimate.brandName || t(`cat.${it.categoryId}`)}</span>
              </span>
              {sent.includes(i) ? (
                <span className="flex items-center gap-1 text-sm font-semibold text-brand-800"><CheckIcon size={16} /> {t("done.photo.sent")}</span>
              ) : (
                <button className="inline-flex items-center gap-1.5 rounded bg-sun-400 px-3 py-2 text-sm font-semibold text-ink hover:bg-sun-300" onClick={() => { setPhotoFor(i); fileRef.current?.click(); }}>
                  <Camera size={16} /> {t("done.photo.btn")}
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>

      <div className="panel p-6">
        <h2 className="font-semibold">{t("done.share")}</h2>
        <p className="mt-1 text-sm text-ink/70">{t("done.share.text")}</p>
        <div className="mt-4 flex gap-2">
          <span className="flex min-h-[48px] flex-1 items-center truncate rounded bg-paper px-4 font-semibold text-brand-800">{pledge.ref}</span>
          <button
            className="btn-sun"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(`${location.origin}/check?ref=${pledge.ref}`);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              } catch {
                /* clipboard blocked */
              }
            }}
          >
            {copied ? t("done.copied") : t("done.copy")}
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <button className="btn-ghost flex-1" onClick={onAgain}>{t("done.again")}</button>
        <Link href="/points" className="btn-primary flex-1">{t("nav.points")}</Link>
      </div>
    </div>
  );
}
