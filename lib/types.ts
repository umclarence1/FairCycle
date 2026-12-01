import type { Estimate, ItemInput } from "./prices";

export type HandoverMethod = "dropoff" | "collection" | "pickup";

export interface PledgeItem extends ItemInput {
  estimate: Estimate;
}

export interface Pledge {
  id: string;
  ref: string; // reference number given to the customer, e.g. FC-4821
  createdAt: string;
  name: string;
  phone: string;
  area: string;
  method: HandoverMethod;
  items: PledgeItem[];
  totalLow: number;
  totalHigh: number;
  totalKg: number;
  points: number;
  referredBy?: string;
  channel: "web" | "voice" | "agent";
  status: PledgeStatus;
  confirmedPrice?: number; // price confirmed by AppCyclers from the photo or a call
  finalPrice?: number; // price actually paid after inspection
  staffNote?: string; // reason when the price changed, e.g. "screen also cracked"
  updatedAt?: string;
}

// pending = estimate only · confirmed = AppCyclers approved the price · collected = item received and paid
export type PledgeStatus = "pending" | "confirmed" | "collected";

export type DeclineReason = "price" | "distance" | "data" | "using" | "other";

export interface Decline {
  id: string;
  createdAt: string;
  reason: DeclineReason;
  area?: string;
  items: string; // short summary, e.g. "Tecno phone, screen cracked"
  offerMid: number;
}

export interface DB {
  pledges: Pledge[];
  declines: Decline[];
  kv?: Record<string, unknown>; // price settings, translations (Supabase table "kv")
}
