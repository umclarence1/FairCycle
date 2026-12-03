"use client";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { cedis, type Estimate } from "@/lib/prices";

// Counts the price up once when it appears (skipped if the user prefers reduced motion).
function useCountUp(target: number, ms = 650) {
  const [v, setV] = useState(target);
  useEffect(() => {
    if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setV(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

// The fair price and, underneath, exactly how it was worked out: no hidden "diagnosis".
export default function PriceTicket({ est, title }: { est: Estimate; title: string }) {
  const { t } = useI18n();
  const low = useCountUp(est.low);
  const high = useCountUp(est.high);

  if (est.route === "review") {
    return (
      <div className="rounded-lg bg-brand-50 p-6">
        <h2 className="text-xl font-bold text-brand-900">{t("price.review.title")}</h2>
        <p className="mt-1 text-sm text-ink/70">{title}</p>
        <p className="mt-3 text-ink/80">{t("price.review.text")}</p>
      </div>
    );
  }

  const rows: { label: string; value: string; note?: string; strong?: boolean }[] =
    est.route === "resale"
      ? [
          { label: t("price.working"), value: cedis(est.workingPrice) },
          ...est.repairs.map((r) => ({ label: t(`rep.${r.id}`), value: `− ${cedis(r.cost)}`, note: r.unsure ? t("price.unsure") : undefined })),
          { label: t("price.left"), value: cedis(est.workingPrice - est.repairTotal), strong: true },
          { label: t("price.share"), value: `${Math.round(est.share * 100)}%`, note: t("price.share.why") },
          ...(est.learnedPct ? [{ label: t("price.learned"), value: `${est.learnedPct > 0 ? "+" : ""}${est.learnedPct}%`, note: `(${est.learnedSales})` }] : []),
        ]
      : [
          { label: t("price.parts"), value: cedis(est.partsValue), note: t("price.parts.why") },
          { label: t("price.share"), value: `${Math.round(est.share * 100)}%` },
        ];

  return (
    <div className="overflow-hidden rounded-lg bg-white ring-1 ring-[#e0e0e0]">
      <div className="bg-brand-800 px-6 pb-6 pt-5 text-white">
        <p className="text-[15px] text-white/80">{title}</p>
        <p className="mt-3 text-[15px] text-white/80">{t("price.range")}</p>
        <p className="whitespace-nowrap font-display text-[2.6rem] font-bold leading-none text-sun-400 sm:text-6xl" aria-live="polite">
          {cedis(low)}
          {est.high !== est.low && <span className="text-sun-300">–{high}</span>}
        </p>
        <p className="mt-3 text-sm text-white/75">{t("price.final")}</p>
      </div>

      <div className="px-6 py-5">
        <h3 className="font-semibold text-ink">{t("price.how")}</h3>
        <dl className="mt-3 divide-y divide-[#eee] text-[15px]">
          {rows.map((r) => (
            <div key={r.label} className="py-2.5">
              <div className="flex items-baseline justify-between gap-4">
                <dt className={r.strong ? "font-semibold" : "text-ink/75"}>{r.label}</dt>
                <dd className={`whitespace-nowrap ${r.strong ? "font-bold" : "font-semibold"}`}>{r.value}</dd>
              </div>
              {r.note && <p className="mt-0.5 text-xs text-ink/70">{r.note}</p>}
            </div>
          ))}
        </dl>
        <div className="mt-3 flex items-center justify-between rounded bg-paper px-4 py-3 text-[15px]">
          <span className="text-ink/70">{t("price.dealer")}</span>
          <span className="font-semibold text-clay-600">{cedis(est.dealerPrice)}</span>
        </div>
        {est.route === "resale" && <p className="mt-3 text-sm text-ink/70">{t("price.paid")}</p>}
        <div className="mt-4 flex flex-wrap gap-2 text-sm">
          <span className="rounded-full bg-sun-100 px-3 py-1.5 font-semibold text-brand-800">
            ★ {t("price.points")}: {est.points}
          </span>
          <span className="rounded-full bg-paper px-3 py-1.5 text-ink/70">{t("price.data")}</span>
        </div>
      </div>
    </div>
  );
}
