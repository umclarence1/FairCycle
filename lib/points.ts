// FairCycle points, modelled on MTN Rewards:
// - earn on value: 2 points per GH¢1 AppCyclers pays you (on the final price once collected), plus bonuses
//   for hard-to-recycle items, and 50 points when a friend hands over with your code
// - redeem for airtime, data, Mobile Money or a partner repair-shop discount
// - send points to another number
// - each point lasts 12 months from the day it was earned
// Shared by the website, the phone line and the server, so balances are always worked out the same way.
import { CATEGORIES, POINTS_TO_CEDIS, itemPoints, type CategoryId } from "./prices";

export const REFERRAL_BONUS = 50;
export const VALID_DAYS = 365;
export const MIN_TRANSFER = 100;

export const REWARDS = [
  { id: "airtime", points: 500, value: 5 },
  { id: "data", points: 800, value: 8 },
  { id: "momo", points: 1000, value: 10 },
  { id: "repair", points: 1500, value: 20 },
] as const;
export type RewardId = (typeof REWARDS)[number]["id"];

// One movement of points for a phone number (redeemed, sent, received).
export interface LedgerEntry {
  id: string;
  at: string;
  phone: string; // whose balance changes
  points: number; // + received, - redeemed or sent
  kind: "redeem" | "sent" | "received";
  reward?: RewardId;
  other?: string; // the other phone number for transfers
}

export const normPhone = (s: string) => s.replace(/\D/g, "").replace(/^233/, "0");

// Points for a collected hand-over, from what AppCyclers actually paid (like MTN counting real spending).
export function collectedPoints(items: { categoryId: CategoryId; qty?: number }[], finalPrice: number) {
  const bonus = items.reduce((s, i) => {
    const c = CATEGORIES.find((x) => x.id === i.categoryId);
    return s + (c ? c.bonus * (c.quantity ? Math.min(i.qty ?? 1, 10) : 1) : 0);
  }, 0);
  return Math.max(20 * items.length, itemPoints(finalPrice, 0) + bonus);
}

export interface Earning {
  points: number;
  at: string; // when it was earned (collection date)
  status: "pending" | "earned";
}

export interface Balance {
  earned: number; // collected, not expired
  pending: number; // waiting for collection
  spent: number; // redeemed or sent
  received: number;
  available: number; // what can be redeemed now
  expiring?: { points: number; date: string }; // points that expire next (within 60 days)
  worth: number; // GH¢ value of available points
}

export function balance(earnings: Earning[], ledger: LedgerEntry[], now = Date.now()): Balance {
  const day = 86_400_000;
  const live = earnings.filter((e) => e.status === "earned" && now - new Date(e.at).getTime() < VALID_DAYS * day);
  const earned = live.reduce((s, e) => s + e.points, 0);
  const pending = earnings.filter((e) => e.status === "pending").reduce((s, e) => s + e.points, 0);
  const spent = -ledger.filter((l) => l.points < 0).reduce((s, l) => s + l.points, 0);
  const received = ledger.filter((l) => l.points > 0).reduce((s, l) => s + l.points, 0);
  const available = Math.max(0, earned + received - spent);
  const soon = live
    .map((e) => ({ points: e.points, date: new Date(new Date(e.at).getTime() + VALID_DAYS * day) }))
    .filter((e) => e.date.getTime() - now < 60 * day)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  return {
    earned,
    pending,
    spent,
    received,
    available,
    worth: Math.round(available * POINTS_TO_CEDIS * 100) / 100,
    expiring: soon.length ? { points: soon.filter((e) => e.date.getTime() === soon[0].date.getTime()).reduce((s, e) => s + e.points, 0), date: soon[0].date.toISOString() } : undefined,
  };
}
