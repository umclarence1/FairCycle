// Server side: a phone number's points account (earnings, referrals, redemptions, transfers) and the ledger.
import { getDB, getKV, setKV } from "./store";
import { MIN_TRANSFER, REFERRAL_BONUS, REWARDS, balance, normPhone, type Earning, type LedgerEntry, type RewardId } from "./points";

const LEDGER = "ledger";
const ledgerAll = async () => (await getKV<LedgerEntry[]>(LEDGER)) ?? [];

export async function account(phoneRaw: string) {
  const phone = normPhone(phoneRaw);
  const db = await getDB();
  const mine = db.pledges.filter((p) => normPhone(p.phone) === phone);
  const refs = new Set(mine.map((p) => p.ref));
  const friends = db.pledges.filter((p) => p.referredBy && refs.has(p.referredBy) && p.status === "collected");
  const ledger = (await ledgerAll()).filter((l) => l.phone === phone);
  const earnings: Earning[] = [
    ...mine.map((p) => ({ points: p.points, at: p.updatedAt ?? p.createdAt, status: p.status === "collected" ? ("earned" as const) : ("pending" as const) })),
    ...friends.map((f) => ({ points: REFERRAL_BONUS, at: f.updatedAt ?? f.createdAt, status: "earned" as const })),
  ];
  const code = [...mine].sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0]?.ref ?? "";
  return { phone, mine, friends, ledger, earnings, code, balance: balance(earnings, ledger) };
}

// Proof that the person owns the number: one of their reference numbers, like a PIN.
const owns = (acct: Awaited<ReturnType<typeof account>>, ref?: string) =>
  Boolean(ref && acct.mine.some((p) => p.ref.toUpperCase() === ref.trim().toUpperCase()));

type Result = { ok: true; balance: ReturnType<typeof balance> } | { ok: false; error: string };

export async function redeem(phone: string, reward: RewardId, proofRef: string | null): Promise<Result> {
  const acct = await account(phone);
  if (proofRef !== null && !owns(acct, proofRef)) return { ok: false, error: "That reference number does not match this phone number." };
  const r = REWARDS.find((x) => x.id === reward);
  if (!r) return { ok: false, error: "Unknown reward." };
  if (acct.balance.available < r.points) return { ok: false, error: "Not enough points for this reward yet." };
  const all = await ledgerAll();
  all.push({ id: crypto.randomUUID(), at: new Date().toISOString(), phone: acct.phone, points: -r.points, kind: "redeem", reward });
  await setKV(LEDGER, all);
  return { ok: true, balance: (await account(phone)).balance };
}

export async function transfer(phone: string, toRaw: string, points: number, proofRef: string): Promise<Result> {
  const acct = await account(phone);
  if (!owns(acct, proofRef)) return { ok: false, error: "That reference number does not match this phone number." };
  const to = normPhone(toRaw);
  if (to.length < 10 || to === acct.phone) return { ok: false, error: "Enter a different, full phone number." };
  const n = Math.floor(points);
  if (!(n >= MIN_TRANSFER)) return { ok: false, error: `Send at least ${MIN_TRANSFER} points.` };
  if (acct.balance.available < n) return { ok: false, error: "Not enough points." };
  const at = new Date().toISOString();
  const all = await ledgerAll();
  all.push({ id: crypto.randomUUID(), at, phone: acct.phone, points: -n, kind: "sent", other: to });
  all.push({ id: crypto.randomUUID(), at, phone: to, points: n, kind: "received", other: acct.phone });
  await setKV(LEDGER, all);
  return { ok: true, balance: (await account(phone)).balance };
}
