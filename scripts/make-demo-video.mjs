// Makes a demo video of FairCycle WITH SOUND for the phone-line section.
//   npm run build && npm start      (app running on http://localhost:3000)
//   node scripts/make-demo-video.mjs            -> demo/faircycle-demo.mp4
//
// Browser recordings have no sound, so this script records the picture, logs the exact moment every sound
// starts (Khaya local-language recordings, English lines, ring tone, key beeps), then builds the soundtrack
// from those same sounds at those moments and joins picture and sound with ffmpeg.
// English lines use the Windows voice (System.Speech), because the browser's own voice cannot be recorded.
// Needs: Edge or Chrome, ffmpeg on PATH, Windows (for the English voice).
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const BASE = process.env.APP_URL || "http://localhost:3000";
const ROOT = process.cwd();
const WORK = path.join(ROOT, ".data", "video");
const OUT = path.join(ROOT, "demo", "faircycle-demo.mp4");
fs.mkdirSync(path.join(WORK, "clips"), { recursive: true });
fs.mkdirSync(path.join(ROOT, "demo"), { recursive: true });
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).map((l) => l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map((m) => [m[1], m[2]]));
const browserPath = process.env.BROWSER_PATH || ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- English voice (Windows) ----------
function wavSeconds(file) {
  const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim();
  return Number(out) || 0;
}
function englishWav(text) {
  const f = path.join(WORK, "clips", `en-${crypto.createHash("sha1").update(text).digest("hex").slice(0, 12)}.wav`);
  if (!fs.existsSync(f)) {
    const ps = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; ` +
      `$s.SelectVoice('Microsoft Zira Desktop'); $s.Rate = -1; $s.SetOutputToWaveFile('${f.replace(/'/g, "''")}'); ` +
      `$s.Speak([Console]::In.ReadToEnd()); $s.Dispose()`;
    execFileSync("powershell", ["-NoProfile", "-Command", ps], { input: text });
  }
  return f;
}

// ---------- record ----------
const events = []; // { t, file } or { t, url } or { t, tone }
const browser = await chromium.launch({ executablePath: browserPath, args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: path.join(WORK, "raw"), size: { width: 1280, height: 720 } } });
await ctx.request.post(`${BASE}/api/staff/login`, { data: { password: env.STAFF_PASSWORD } }); // dashboard without showing a password
await ctx.request.post(`${BASE}/api/reset`);

await ctx.exposeFunction("__sayEn", async (text) => {
  const f = englishWav(text);
  events.push({ t: Date.now(), file: f });
  return Math.round(wavSeconds(f) * 1000);
});
await ctx.exposeFunction("__audioStart", (src) => events.push({ t: Date.now(), url: src }));
await ctx.addInitScript(() => {
  // log the moment each recording actually starts playing
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    this.addEventListener("playing", () => window.__audioStart(this.src), { once: true });
    return play.call(this);
  };
  // the page's English voice: replaced by the Windows voice, with the real length so timing stays true
  if (window.speechSynthesis) {
    window.speechSynthesis.speak = (u) => {
      window.__sayEn(u.text).then((ms) => setTimeout(() => u.onend && u.onend(new Event("end")), ms));
    };
    window.speechSynthesis.cancel = () => {};
  }
});

const page = await ctx.newPage();
const t0 = Date.now();
const banner = async (text) =>
  page.evaluate((t) => {
    let b = document.getElementById("__banner");
    if (!b) {
      b = document.createElement("div");
      b.id = "__banner";
      b.style.cssText = "position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:99999;background:rgba(0,67,46,.92);color:#fff;font:600 20px Montserrat,sans-serif;padding:12px 26px;border-radius:999px;box-shadow:0 10px 30px rgba(0,0,0,.25);pointer-events:none;transition:opacity .3s";
      document.body.appendChild(b);
    }
    b.textContent = t;
    b.style.opacity = t ? "1" : "0";
  }, text);
const scroll = (y, ms = 1200) => page.evaluate(([y, ms]) => new Promise((r) => { window.scrollTo({ top: y, behavior: "smooth" }); setTimeout(r, ms); }), [y, ms]);
const press = async (k) => { events.push({ t: Date.now(), tone: "beep" }); await page.keyboard.press(k); };

process.on("unhandledRejection", async (e) => {
  console.error("Step failed:", String(e).split(/\r?\n/)[0], "| page:", page.url());
  await page.screenshot({ path: path.join(WORK, "failed.png") }).catch(() => {});
  process.exit(1);
});

// 1. Home
await page.goto(BASE + "/", { waitUntil: "networkidle" });
await banner("FairCycle by AppCyclers: fair prices for old electronics in Northern Ghana");
await sleep(3500);
await scroll(640, 2200); await banner("What AppCyclers accepts"); await sleep(1800);
await scroll(1250, 2000); await banner("How it works: three simple steps"); await sleep(1800);
await scroll(0, 1200);

// 2. Languages
await banner("Choose your language: English, Dagbani, Gurune, Kusaal, Twi");
if (process.env.DEBUG_VIDEO) {
  await page.screenshot({ path: path.join(WORK, "before-language.png") });
  console.log("buttons:", await page.locator("button").evaluateAll((b) => b.map((x) => x.getAttribute("aria-label") || x.textContent.trim()).slice(0, 8)));
}
await page.locator('button[aria-haspopup="listbox"]').first().click(); await sleep(2200);
await page.getByRole("option", { name: /Dagbanli/ }).click(); await sleep(3200);
await page.locator('button[aria-haspopup="listbox"]').first().click(); await sleep(900);
await page.getByRole("option", { name: /English/ }).click(); await sleep(1200);

// 3. Price check
await page.goto(BASE + "/check", { waitUntil: "networkidle" });
await banner("1. What is it? Pick the item and brand");
await sleep(1200);
await page.getByRole("button", { name: "Phone", exact: true }).click(); await sleep(900);
await page.getByRole("button", { name: "Tecno" }).click(); await sleep(1200);
await page.getByRole("button", { name: "Continue" }).click(); await sleep(800);
await banner("2. Simple questions anyone can answer by looking");
await page.getByRole("button", { name: "2 to 4 years" }).click(); await sleep(700);
for (const [q, a] of [["Does it switch on?", "Yes"], ["Is the screen free of cracks?", "No"], ["Does it charge when plugged in?", "Yes"], ["Does the battery last most of the day?", "Yes"]]) {
  await page.locator(`xpath=//h2[normalize-space()="${q}"]/ancestor::div[2]`).getByRole("button", { name: a, exact: true }).click();
  await sleep(650);
}
await sleep(600);
await page.getByRole("button", { name: "See my price" }).click();
await banner("3. A fair price, and exactly how it was worked out");
await sleep(3000); await scroll(420, 1800); await sleep(2500); await scroll(980, 1500); await sleep(1200);
await banner("Choose how to hand it over");
await page.getByRole("button", { name: /Free Collection Day/ }).click(); await sleep(900);
await page.fill("#name", "Amina"); await page.fill("#phone", "024 123 4567"); await page.selectOption("#area", "Kalpohin"); await sleep(900);
await page.getByRole("button", { name: "Confirm hand-over" }).click();
await page.waitForSelector("text=You are all set!"); await banner("Booked: a reference number, estimate and points"); await sleep(3500);

// 4. Points
await page.goto(BASE + "/points", { waitUntil: "networkidle" });
await banner("My points: earn on value, like MTN Rewards");
await page.fill("#p", "024 555 0105"); await sleep(500);
await page.getByRole("button", { name: "Show my points" }).click();
await page.waitForSelector("text=Your referral code"); await sleep(2500);
await page.evaluate(() => { const el = document.querySelector("#redeem-h"); window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 110, behavior: "smooth" }); });
await banner("Redeem for airtime, data, Mobile Money or a repair discount"); await sleep(3500);
await page.evaluate(() => { const el = document.querySelector("#ref-h"); window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 200, behavior: "smooth" }); });
await banner("Invite friends with your referral code"); await sleep(3000);

// 5. Phone line, with sound
await page.goto(BASE + "/call", { waitUntil: "networkidle" });
await scroll(150, 800);
await banner("The phone line: for people who cannot read. Here in Dagbani");
await sleep(2500);
events.push({ t: Date.now(), tone: "ring" });
await page.getByRole("button", { name: "Call 111" }).click();
const at = (n) => page.waitForFunction((n) => document.querySelector("[data-node]")?.getAttribute("data-node") === n, n, { timeout: 180000 });
const listened = () => page.waitForFunction(() => /Press a key/.test(document.querySelector("[data-node]")?.textContent || ""), null, { timeout: 120000 }).catch(() => {});
const labels = { LANG: "Press 1 for Dagbani", ITEM: "Press 1: phone", BRAND: "Press 1: Tecno", AGE: "Press 2: 2 to 4 years", HANDOVER: "Press 1: Collection Day", AREA: "Press 1: Lamashegu" };
for (const [n, k, label] of [["LANG", "1"], ["ITEM", "1"], ["BRAND", "1"], ["AGE", "2"], ["CHECK", "1", "Switches on: yes"], ["CHECK", "2", "Screen free of cracks: no"], ["CHECK", "1", "Charges: yes"], ["CHECK", "1", "Battery: yes"], ["HANDOVER", "1"], ["AREA", "1"]]) {
  await at(n);
  await listened();
  await banner(label || labels[n]);
  await sleep(700);
  await press(k);
  await sleep(300);
}
await banner("The price is explained in Dagbani, then the booking is confirmed");
await page.waitForSelector("text=Call again", { timeout: 240000 });
await sleep(2500);

// 6. Dashboard
await page.goto(BASE + "/dashboard", { waitUntil: "networkidle" });
await banner("AppCyclers dashboard: the call arrives as a Phone line pledge");
await sleep(3000);
await page.evaluate(() => document.querySelector("#collection")?.scrollIntoView({ behavior: "smooth", block: "start" }));
await banner("Lamashegu reaches 5 sign-ups: a Collection Day can be scheduled"); await sleep(3500);
await page.evaluate(() => document.querySelector("#pledges")?.scrollIntoView({ behavior: "smooth", block: "start" }));
await banner("Every pledge, with photos, status and channel"); await sleep(3500);
await banner(""); await sleep(600);

const video = page.video();
await ctx.close();
const raw = await video.path();
await browser.close();
await fetch(`${BASE}/api/reset`, { method: "POST" }).catch(() => {});

// ---------- soundtrack ----------
const RATE = 44100;
const total = Math.ceil(wavSeconds(raw) * RATE) + RATE;
const mix = new Float32Array(total);
const decode = (file) => {
  const buf = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-ac", "1", "-ar", String(RATE), "-f", "f32le", "-"], { maxBuffer: 1 << 28 });
  return new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
};
const place = (samples, atSec, gain = 1) => {
  const start = Math.max(0, Math.round(atSec * RATE));
  for (let i = 0; i < samples.length && start + i < mix.length; i++) mix[start + i] += samples[i] * gain;
};
const tone = (freqs, sec, gain) => {
  const n = Math.round(sec * RATE), s = new Float32Array(n);
  for (let i = 0; i < n; i++) s[i] = freqs.reduce((a, f) => a + Math.sin((2 * Math.PI * f * i) / RATE), 0) * gain * Math.min(1, i / 300, (n - i) / 300);
  return s;
};
let n = 0;
for (const e of events) {
  const at = (e.t - t0) / 1000;
  if (e.tone === "ring") { place(tone([400, 450], 0.9, 0.05), at); place(tone([400, 450], 0.9, 0.05), at + 1.6); continue; }
  if (e.tone === "beep") { place(tone([941, 1336], 0.09, 0.08), at); continue; }
  let file = e.file;
  if (e.url) {
    file = path.join(WORK, "clips", `k-${crypto.createHash("sha1").update(e.url).digest("hex").slice(0, 12)}.wav`);
    if (!fs.existsSync(file)) fs.writeFileSync(file, Buffer.from(await (await fetch(e.url.replace(/^https?:\/\/[^/]+/, BASE))).arrayBuffer()));
  }
  place(decode(file), at, e.url ? 1 : 0.9);
  n++;
}
const peak = mix.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
if (peak > 0.98) for (let i = 0; i < mix.length; i++) mix[i] *= 0.98 / peak;
const pcm = path.join(WORK, "mix.f32");
fs.writeFileSync(pcm, Buffer.from(mix.buffer));
execFileSync("ffmpeg", ["-y", "-v", "error", "-i", raw, "-f", "f32le", "-ar", String(RATE), "-ac", "1", "-i", pcm, "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-shortest", OUT]);
console.log(`Saved ${OUT}: ${wavSeconds(OUT).toFixed(0)} s, ${n} spoken clips`);
