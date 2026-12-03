"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Copy, Gift, Phone, Smartphone, Wifi, Wallet, Wrench, Send, Star, Check, X, Users, PhoneCall, Clock, ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { CATEGORIES, POINTS_PER_CEDI, POINTS_TO_CEDIS, cedis, estimate, type ItemInput } from "@/lib/prices";
import { MIN_TRANSFER, REFERRAL_BONUS, REWARDS, type Balance, type RewardId } from "@/lib/points";
import type { PledgeStatus } from "@/lib/types";

// "My points", modelled on MTN Rewards: earn on value, see your balance and its cedi value, redeem for airtime,
// data, Mobile Money or a partner repair discount, send points to family, and see when points expire.

const ICONS: Record<RewardId, typeof Smartphone> = { airtime: Smartphone, data: Wifi, momo: Wallet, repair: Wrench };

interface Account {
  pledges: { id: string; ref: string; createdAt: string; collectedAt?: string; itemCount: number; status: PledgeStatus; points: number; totalLow: number; totalHigh: number; confirmedPrice?: number; finalPrice?: number }[];
  referrals: number;
  ledger: { id: string; at: string; points: number; kind: "redeem" | "sent" | "received"; reward?: RewardId; other?: string }[];
  code: string;
  balance: Balance;
}

// Typical hand-overs and what they earn with today's prices (like MTN's "spend GH¢10, earn 66 points" table).
const Y = "yes" as const, N = "no" as const;
const EXAMPLES: { key: string; items: ItemInput[] }[] = [
  { key: "earn.ex1", items: [{ categoryId: "phone", brandId: "tecno", ageId: "2to4", checks: { on: Y, screen: N, charge: Y, battery: Y } }] },
  { key: "earn.ex2", items: [{ categoryId: "small", qty: 5 }, { categoryId: "battery", brandId: "phonebat", qty: 2 }] },
  { key: "earn.ex3", items: [{ categoryId: "laptop", brandId: "hp", ageId: "gt4", checks: { on: Y, screen: Y, charge: Y, keyboard: Y } }] },
  { key: "earn.ex4", items: [{ categoryId: "phone", brandId: "samsung", ageId: "lt2", checks: { on: Y, screen: Y, charge: Y, battery: Y } }, { categoryId: "small", qty: 3 }] },
];

export default function PointsPage() {
  const { t } = useI18n();
  const [phone, setPhone] = useState("");
  const [acct, setAcct] = useState<Account | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [copied, setCopied] = useState(false);
  const [dialog, setDialog] = useState<{ kind: "redeem"; reward: RewardId } | { kind: "transfer" } | null>(null);
  const [form, setForm] = useState({ ref: "", to: "", points: String(MIN_TRANSFER) });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = async (p = phone) => {
    const res = await fetch(`/api/points?phone=${encodeURIComponent(p)}`, { cache: "no-store" });
    const data = res.ok ? ((await res.json()) as Account) : null;
    const has = !!data && (data.pledges.length > 0 || data.ledger.length > 0); // received points count too
    setAcct(has ? data : null);
    setNotFound(!has);
  };

  const examples = useMemo(() => EXAMPLES.map((e) => ({ key: e.key, points: e.items.reduce((s, i) => s + estimate(i).points, 0) })), []);
  const rewardName = (id: RewardId) => {
    const r = REWARDS.find((x) => x.id === id)!;
    return `${cedis(r.value)} ${t(`rewards.${id}`)}`;
  };
  const b = acct?.balance;
  const next = b ? REWARDS.find((r) => r.points > b.available) : undefined;
  const shareUrl = typeof window !== "undefined" && acct?.code ? `${window.location.origin}/check?ref=${acct.code}` : "";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dialog) return;
    setError("");
    const body =
      dialog.kind === "redeem"
        ? { action: "redeem", phone, ref: form.ref, reward: dialog.reward }
        : { action: "transfer", phone, ref: form.ref, to: form.to, points: Number(form.points) };
    const res = await fetch("/api/points", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) return setError(data.error || "Something went wrong.");
    setMessage(dialog.kind === "redeem" ? `${rewardName(dialog.reward)}: ${t("rewards.requested")}` : `${Number(form.points).toLocaleString()} ${t("rewards.points")} → ${form.to}: ${t("transfer.done")}`);
    setDialog(null);
    setForm({ ref: "", to: "", points: String(MIN_TRANSFER) });
    load();
  };

  // statement: hand-overs, referral bonus, redemptions and transfers, newest first
  const statement = acct
    ? [
        ...acct.pledges.map((p) => ({ id: p.id, at: p.collectedAt ?? p.createdAt, title: p.ref, sub: `${t("points.items")}: ${p.itemCount} · ${p.finalPrice ? cedis(p.finalPrice) : `${cedis(p.totalLow)} – ${p.totalHigh}`}`, points: p.points, status: p.status })),
        ...(acct.referrals ? [{ id: "ref", at: "", title: t("points.referral"), sub: `${t("referral.joined")}: ${acct.referrals}`, points: acct.referrals * REFERRAL_BONUS, status: "collected" as PledgeStatus }] : []),
        ...acct.ledger.map((l) => ({
          id: l.id,
          at: l.at,
          title: l.kind === "redeem" ? rewardName(l.reward!) : l.kind === "sent" ? `${t("ledger.sent")} ${l.other ?? ""}` : `${t("ledger.received")} ${l.other ?? ""}`,
          sub: new Date(l.at).toLocaleDateString("en-GB"),
          points: l.points,
          status: "collected" as PledgeStatus,
        })),
      ].sort((a, c) => (c.at || "").localeCompare(a.at || ""))
    : [];

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-bold sm:text-3xl">{t("points.title")}</h1>
      <p className="mt-1 text-ink/70">{t("points.intro")}</p>
      <Link href="/call" className="mt-3 inline-flex items-center gap-2 rounded-full bg-sun-100 px-4 py-2 text-sm font-medium text-brand-900 ring-1 ring-sun-400/60 hover:bg-sun-400/30">
        <PhoneCall size={16} /> {t("points.byPhone")}
      </Link>

      <form onSubmit={(e) => (e.preventDefault(), load())} className="panel mt-5 flex flex-col gap-3 p-5 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label className="label" htmlFor="p">{t("points.lookup")}</label>
          <div className="relative">
            <Phone size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/70" />
            <input id="p" className="input pl-11" inputMode="tel" placeholder="024 000 0000" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          </div>
        </div>
        <button className="btn-primary">{t("points.show")}</button>
      </form>

      {notFound && (
        <div className="panel mt-6 flex flex-col items-center p-8 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-sun-100 text-sun-600"><Star size={26} /></span>
          <p className="mt-3 text-ink/70">{t("points.none")}</p>
        </div>
      )}

      {message && (
        <p className="mt-5 flex items-start gap-2 rounded bg-brand-50 px-4 py-3 text-sm text-brand-900" role="status">
          <Check size={18} className="mt-0.5 shrink-0" /> {message}
        </p>
      )}

      {/* 1. BALANCE */}
      {acct && b && (
        <section className="mt-6 overflow-hidden rounded-lg bg-brand-800 text-white shadow-[0_20px_40px_-20px_rgba(0,85,58,0.6)]" aria-labelledby="bal">
          <div className="grid gap-6 p-6 sm:grid-cols-[1.3fr_1fr] sm:p-8">
            <div>
              <p id="bal" className="text-sm font-medium uppercase tracking-wide text-white/80">{t("points.balance")}</p>
              <p className="mt-1 font-display text-6xl font-bold leading-none text-sun-400">{b.available.toLocaleString()}</p>
              <p className="mt-2 text-lg">
                {t("points.worth")} <b>{cedis(b.worth)}</b>
              </p>
              <p className="mt-1 text-sm text-white/80">{t("points.rate")}</p>
            </div>
            <div className="space-y-3">
              <div className="rounded-lg bg-white/10 p-4">
                <p className="text-sm text-white/85">{t("points.pending")}</p>
                <p className="text-2xl font-bold">+{b.pending.toLocaleString()}</p>
                <p className="mt-1 text-xs text-white/80">{t("points.earned.note")}</p>
              </div>
              {b.expiring && (
                <p className="flex items-start gap-2 rounded-lg bg-sun-400/20 px-3 py-2 text-sm">
                  <Clock size={16} className="mt-0.5 shrink-0" />
                  {b.expiring.points.toLocaleString()} {t("points.expireOn")} {new Date(b.expiring.date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
                </p>
              )}
            </div>
          </div>
          {next && (
            <div className="border-t border-white/10 px-6 py-4 sm:px-8">
              <div className="flex justify-between text-sm">
                <span>
                  {t("points.next")}: <b>{rewardName(next.id)}</b>
                </span>
                <span className="text-white/85">{(next.points - b.available).toLocaleString()} {t("points.toGo")}</span>
              </div>
              <div className="mt-2 h-2.5 rounded-full bg-white/15">
                <div className="h-2.5 rounded-full bg-sun-400" style={{ width: `${Math.min(100, (b.available / next.points) * 100)}%` }} />
              </div>
            </div>
          )}
        </section>
      )}

      {/* 2. REDEEM */}
      <section className="mt-8" aria-labelledby="redeem-h">
        <h2 id="redeem-h" className="text-xl font-bold">{t("rewards.title")}</h2>
        <p className="mt-1 text-sm text-ink/70">{t("rewards.subtitle")}</p>
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {REWARDS.map((r) => {
            const can = !!b && b.available >= r.points;
            const Icon = ICONS[r.id];
            return (
              <div key={r.id} className="flex flex-col rounded-lg bg-white p-4 ring-1 ring-[#e0e0e0]">
                <span className="grid h-11 w-11 place-items-center rounded-full bg-sun-100 text-brand-800"><Icon size={22} /></span>
                <p className="mt-3 font-semibold leading-tight">{rewardName(r.id)}</p>
                <p className="mt-1 text-sm text-ink/70">{r.points.toLocaleString()} {t("rewards.points")}</p>
                <div className="mt-auto pt-4">
                  {can ? (
                    <button className="btn-primary min-h-[40px] w-full px-3 text-sm" onClick={() => (setError(""), setDialog({ kind: "redeem", reward: r.id }))}>{t("rewards.redeem")}</button>
                  ) : (
                    <p className="rounded bg-paper px-3 py-2 text-center text-xs font-medium text-ink/70">
                      {b ? `${(r.points - b.available).toLocaleString()} ${t("rewards.more")}` : t("rewards.checkFirst")}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        {acct && b && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-white p-4 ring-1 ring-[#e0e0e0]">
            <span className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-sun-100 text-brand-800"><Send size={18} /></span>
              <span>
                <span className="block font-semibold">{t("transfer.title")}</span>
                <span className="block text-sm text-ink/70">{t("transfer.text")}</span>
              </span>
            </span>
            <button className="btn-ghost min-h-[40px] px-4 text-sm" disabled={b.available < MIN_TRANSFER} onClick={() => (setError(""), setDialog({ kind: "transfer" }))}>
              {b.available < MIN_TRANSFER ? t("transfer.min") : t("transfer.btn")}
            </button>
          </div>
        )}
      </section>

      {/* 3. REFERRAL */}
      {acct?.code && (
        <section className="mt-8 rounded-lg bg-sun-100 p-6 ring-1 ring-sun-400/50 sm:p-8" aria-labelledby="ref-h">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-800 text-white"><Gift size={24} /></span>
              <div>
                <h2 id="ref-h" className="text-xl font-bold text-brand-900">{t("referral.title")}</h2>
                <p className="mt-1 max-w-md text-ink/80">{t("referral.text")}</p>
                <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink/80">
                  <Users size={16} />
                  <span>{t("referral.joined")}: <b>{acct.referrals}</b></span>
                  <span>· +{(acct.referrals * REFERRAL_BONUS).toLocaleString()} {t("rewards.points")}</span>
                </p>
              </div>
            </div>
            <div className="sm:min-w-[260px]">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink/70">{t("referral.code")}</p>
              <div className="mt-1 flex items-center gap-2">
                <span className="flex-1 rounded bg-white px-4 py-3 text-center font-display text-2xl font-bold tracking-widest text-brand-800 ring-1 ring-[#e0e0e0]">{acct.code}</span>
                <button
                  className="grid h-[52px] w-[52px] place-items-center rounded bg-white ring-1 ring-[#e0e0e0] hover:bg-paper"
                  aria-label={copied ? t("done.copied") : t("done.copy")}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(shareUrl);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    } catch {
                      /* clipboard blocked */
                    }
                  }}
                >
                  {copied ? <Check size={20} className="text-brand-800" /> : <Copy size={20} />}
                </button>
              </div>
              <a className="btn-dark mt-2 w-full text-sm" href={`https://wa.me/?text=${encodeURIComponent(`${t("referral.share.msg")} ${shareUrl}`)}`} target="_blank" rel="noreferrer">
                {t("referral.whatsapp")}
              </a>
            </div>
          </div>
        </section>
      )}

      {/* 4. HOW TO EARN (value-based, like MTN) */}
      <section className="panel mt-8 p-6" aria-labelledby="earn-h">
        <h2 id="earn-h" className="text-xl font-bold">{t("earn.title")}</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-3">
          <li className="rounded-lg bg-paper p-4">
            <p className="font-display text-2xl font-bold text-brand-800">{POINTS_PER_CEDI}</p>
            <p className="text-sm text-ink/80">{t("earn.perCedi")}</p>
          </li>
          <li className="rounded-lg bg-paper p-4">
            <p className="font-display text-2xl font-bold text-brand-800">+{CATEGORIES.find((c) => c.id === "battery")!.bonus} / +{CATEGORIES.find((c) => c.id === "small")!.bonus}</p>
            <p className="text-sm text-ink/80">{t("earn.bonus")}</p>
          </li>
          <li className="rounded-lg bg-paper p-4">
            <p className="font-display text-2xl font-bold text-brand-800">+{REFERRAL_BONUS}</p>
            <p className="text-sm text-ink/80">{t("earn.friend")}</p>
          </li>
        </ul>
        <h3 className="mt-6 font-semibold">{t("earn.examples")}</h3>
        <table className="mt-2 w-full text-left text-[15px]">
          <thead>
            <tr className="text-sm text-ink/70">
              <th className="py-2 font-medium">{t("earn.handover")}</th>
              <th className="py-2 pl-3 text-right font-medium">{t("rewards.points")}</th>
              <th className="py-2 pl-3 text-right font-medium">{t("points.worth")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eee]">
            {examples.map((e) => (
              <tr key={e.key}>
                <td className="py-2.5">{t(e.key)}</td>
                <td className="whitespace-nowrap py-2.5 pl-3 text-right font-semibold text-brand-800">{e.points.toLocaleString()}</td>
                <td className="whitespace-nowrap py-2.5 pl-3 text-right">{cedis(e.points * POINTS_TO_CEDIS)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="mt-4 space-y-1.5 text-sm text-ink/80">
          <li>• {t("earn.rules")}</li>
          <li>• {t("earn.valid")}</li>
          <li>• {t("earn.check")}</li>
        </ul>
      </section>

      {/* 5. STATEMENT */}
      {acct && (
        <section className="panel mt-8 overflow-hidden" aria-labelledby="hist-h">
          <h2 id="hist-h" className="px-6 pt-6 text-xl font-bold">{t("points.history")}</h2>
          <ul className="mt-3 divide-y divide-[#eee]">
            {statement.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
                <div className="flex items-center gap-3">
                  <span className={`grid h-9 w-9 place-items-center rounded-full ${s.points < 0 ? "bg-clay-50 text-clay-600" : "bg-brand-50 text-brand-800"}`}>
                    {s.points < 0 ? <ArrowUpRight size={16} /> : <ArrowDownLeft size={16} />}
                  </span>
                  <div>
                    <p className="font-semibold">{s.title}</p>
                    <p className="text-sm text-ink/70">{s.sub}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {s.status !== "collected" && <span className="rounded-full bg-sun-100 px-3 py-1 text-xs font-semibold text-ink/80">{t(`points.status.${s.status}`)}</span>}
                  <b className={`text-lg ${s.points < 0 ? "text-clay-600" : s.status === "collected" ? "text-brand-800" : "text-ink/70"}`}>
                    {s.points > 0 ? "+" : ""}
                    {s.points.toLocaleString()}
                  </b>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* redeem / send dialog: confirmed with one of the person's reference numbers */}
      {dialog && (
        <div className="fixed inset-0 z-50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="dlg-h">
          <button className="absolute inset-0 bg-black/40" aria-label={t("rewards.cancel")} onClick={() => setDialog(null)} />
          <form onSubmit={submit} className="rise relative w-full max-w-sm rounded-lg bg-white p-6 shadow-2xl">
            <button type="button" className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded hover:bg-paper" aria-label={t("rewards.cancel")} onClick={() => setDialog(null)}>
              <X size={18} />
            </button>
            <h2 id="dlg-h" className="text-lg font-bold">{dialog.kind === "redeem" ? t("rewards.confirm") : t("transfer.title")}</h2>
            {dialog.kind === "redeem" ? (
              <p className="mt-3 text-ink/80">
                <b>{rewardName(dialog.reward)}</b> · {REWARDS.find((r) => r.id === dialog.reward)!.points.toLocaleString()} {t("rewards.points")}
                <span className="mt-1 block text-sm text-ink/70">{t("rewards.sendTo")} {phone}</span>
              </p>
            ) : (
              <>
                <label className="label mt-4" htmlFor="tr-to">{t("transfer.to")}</label>
                <input id="tr-to" className="input" inputMode="tel" placeholder="024 000 0000" required value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} />
                <label className="label mt-3" htmlFor="tr-n">{t("transfer.amount")}</label>
                <input id="tr-n" className="input" type="number" min={MIN_TRANSFER} max={b?.available} step={10} required value={form.points} onChange={(e) => setForm({ ...form, points: e.target.value })} />
              </>
            )}
            <label className="label mt-4" htmlFor="pin">{t("points.pin")}</label>
            <input id="pin" className="input uppercase" placeholder="FC-1234" required value={form.ref} onChange={(e) => setForm({ ...form, ref: e.target.value })} />
            <p className="mt-1 text-xs text-ink/70">{t("points.pin.help")}</p>
            {error && <p className="mt-3 rounded bg-clay-50 px-3 py-2 text-sm text-clay-600" role="alert">{error}</p>}
            <div className="mt-6 flex gap-2">
              <button type="button" className="btn-ghost flex-1" onClick={() => setDialog(null)}>{t("rewards.cancel")}</button>
              <button className="btn-primary flex-1">{dialog.kind === "redeem" ? t("rewards.redeem") : t("transfer.btn")}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
