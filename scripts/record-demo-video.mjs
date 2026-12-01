// Records a silent backup video of the stage demo: a short Dagbani call on /call, then the dashboard
// showing the new Phone line pledge and Lamashegu reaching 5 of 5. Needs the app running and the voice recorded.
//   node scripts/record-demo-video.mjs      -> demo/backup-demo.webm
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = process.env.APP_URL || "http://localhost:3000";
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).map((l) => l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map((m) => [m[1], m[2]]));
const browserPath = process.env.BROWSER_PATH || ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => fs.existsSync(p));

const browser = await chromium.launch({ executablePath: browserPath, args: ["--autoplay-policy=no-user-gesture-required"] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, recordVideo: { dir: "demo/tmp", size: { width: 1280, height: 800 } } });
await ctx.request.post(`${BASE}/api/staff/login`, { data: { password: env.STAFF_PASSWORD } });
await ctx.request.post(`${BASE}/api/reset`);
const page = await ctx.newPage();
await page.goto(`${BASE}/call`, { waitUntil: "networkidle" });
await page.evaluate(() => window.scrollTo({ top: 160 }));
await page.waitForTimeout(1500);
await page.getByRole("button", { name: "Call 111" }).click();

const node = () => page.locator("[data-node]").getAttribute("data-node");
const waitFor = async (n) => page.waitForFunction((n) => document.querySelector("[data-node]")?.getAttribute("data-node") === n, n, { timeout: 120000 });
// let each question play out (like a real caller listening), then press
const listenThenPress = async (k) => {
  await page.waitForFunction(() => /Press a key/.test(document.querySelector("[data-node]")?.textContent || ""), null, { timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(700);
  await page.keyboard.press(k);
};
for (const [n, k] of [["LANG", "1"], ["ITEM", "1"], ["BRAND", "1"], ["AGE", "2"], ["CHECK", "1"], ["CHECK", "2"], ["CHECK", "1"], ["CHECK", "1"], ["HANDOVER", "1"], ["AREA", "1"]]) {
  await waitFor(n);
  await listenThenPress(k);
  await page.waitForTimeout(300);
}
await page.waitForSelector("text=Call again", { timeout: 180000 });
await page.waitForTimeout(3000);
await page.getByRole("link", { name: "See it on the dashboard" }).click();
await page.waitForURL("**/dashboard**");
await page.waitForTimeout(2500);
await page.locator("#collection").scrollIntoViewIfNeeded();
await page.waitForTimeout(3500);
await page.locator("#pledges").scrollIntoViewIfNeeded();
await page.waitForTimeout(4000);
console.log("call ended at node", await node().catch(() => "dashboard"));
const video = page.video();
await ctx.close();
fs.renameSync(await video.path(), "demo/backup-demo.webm");
fs.rmSync("demo/tmp", { recursive: true, force: true });
await browser.close();
console.log("Saved demo/backup-demo.webm");
