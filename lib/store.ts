// Server-side data store.
// - With SUPABASE_URL and SUPABASE_SERVICE_KEY set: saves to Supabase (tables "pledges" and "declines", see supabase/schema.sql).
// - Without them: saves to a local JSON file (good for laptops and the demo). On Vercel without Supabase it uses /tmp,
//   which resets from time to time, so connect Supabase before sharing a live link.
import { promises as fs } from "fs";
import path from "path";
import type { DB, Decline, Pledge } from "./types";
import { seedDB } from "./seed";

const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_KEY;
const useSupabase = Boolean(SB_URL && SB_KEY);

const DATA_DIR = process.env.VERCEL ? "/tmp/faircycle" : path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "db.json");

async function readFileDB(): Promise<DB> {
  try {
    return JSON.parse(await fs.readFile(DB_FILE, "utf8")) as DB;
  } catch {
    const db = seedDB();
    await writeFileDB(db);
    return db;
  }
}

async function writeFileDB(db: DB) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DB_FILE, JSON.stringify(db, null, 2));
}

async function sb(pathname: string, init?: RequestInit) {
  const res = await fetch(`${SB_URL}/rest/v1/${pathname}`, {
    ...init,
    headers: {
      apikey: SB_KEY!,
      Authorization: `Bearer ${SB_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function getDB(): Promise<DB> {
  if (!useSupabase) return readFileDB();
  const [p, d] = await Promise.all([
    sb("pledges?select=data&order=created_at.desc"),
    sb("declines?select=data&order=created_at.desc"),
  ]);
  return {
    pledges: p.map((r: { data: Pledge }) => r.data),
    declines: d.map((r: { data: Decline }) => r.data),
  };
}

export async function addPledge(pledge: Pledge) {
  if (useSupabase) {
    await sb("pledges", { method: "POST", body: JSON.stringify({ id: pledge.id, created_at: pledge.createdAt, data: pledge }) });
    return;
  }
  const db = await readFileDB();
  db.pledges.unshift(pledge);
  await writeFileDB(db);
}

export async function addDecline(decline: Decline) {
  if (useSupabase) {
    await sb("declines", { method: "POST", body: JSON.stringify({ id: decline.id, created_at: decline.createdAt, data: decline }) });
    return;
  }
  const db = await readFileDB();
  db.declines.unshift(decline);
  await writeFileDB(db);
}

export async function updatePledge(id: string, patch: Partial<Pledge>) {
  if (useSupabase) {
    const rows = await sb(`pledges?id=eq.${encodeURIComponent(id)}&select=data`);
    if (!rows.length) return null;
    const next = { ...rows[0].data, ...patch, updatedAt: new Date().toISOString() };
    await sb(`pledges?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ data: next }) });
    return next as Pledge;
  }
  const db = await readFileDB();
  const i = db.pledges.findIndex((p) => p.id === id);
  if (i < 0) return null;
  db.pledges[i] = { ...db.pledges[i], ...patch, updatedAt: new Date().toISOString() };
  await writeFileDB(db);
  return db.pledges[i];
}

export async function resetDemo() {
  if (useSupabase) return; // never wipe a real database from the app
  const old = await readFileDB();
  // Keep price settings and translations; demo pledges, scheduled Collection Days and points movements are reset.
  const { scheduled: _drop, ledger: _drop2, ...kv } = (old.kv || {}) as Record<string, unknown>;
  void _drop;
  void _drop2;
  await writeFileDB({ ...seedDB(), kv });
}

// Small key-value store for settings staff change in the app (price table, translations).
export async function getKV<T>(key: string): Promise<T | undefined> {
  if (useSupabase) {
    const rows = await sb(`kv?key=eq.${encodeURIComponent(key)}&select=data`);
    return rows[0]?.data as T | undefined;
  }
  const db = await readFileDB();
  return db.kv?.[key] as T | undefined;
}

export async function setKV(key: string, data: unknown) {
  if (useSupabase) {
    await sb("kv", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify({ key, data, updated_at: new Date().toISOString() }),
    });
    return;
  }
  const db = await readFileDB();
  db.kv = { ...(db.kv || {}), [key]: data };
  await writeFileDB(db);
}
