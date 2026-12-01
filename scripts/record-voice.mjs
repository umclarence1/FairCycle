// Pre-records the phone line in the local languages, so calls play instantly and never wait on Khaya's limit
// of about 10 requests a minute. Each prompt is recorded sentence by sentence, so calls can pause after every option.
// English on calls is spoken by the phone's / browser's own voice, so it is not recorded here.
// Uses the phone line's own key (KHAYA_VOICE_API_KEY).
//   npm run dev                                  (in another window)
//   node scripts/record-voice.mjs                (dag, gur, kus, twi)   or   node scripts/record-voice.mjs dag
// Recordings are saved in .data/tts and reused. Already-recorded sentences are skipped instantly,
// so run it again after translations are added or corrected. Untranslated prompts are skipped (the call uses English).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.APP_URL || "http://localhost:3000";
const en = JSON.parse(fs.readFileSync(path.join(root, "locales/en.json"), "utf8"));
const arg = process.argv[2];
const langs = arg ? [arg] : ["dag", "gur", "kus", "twi"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const callKeys = Object.keys(en).filter((k) => k.startsWith("voice.") || k.startsWith("check."));

async function fetchOnce(url) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const t0 = Date.now();
    const res = await fetch(url);
    await res.arrayBuffer();
    if (res.status === 429) {
      process.stdout.write(" (Khaya busy, waiting 20s)");
      await sleep(20000);
      continue;
    }
    if (Date.now() - t0 > 300) await sleep(2500); // a new recording used one Khaya request; the server rotates between keys when one is busy
    return res.status;
  }
  return 429;
}

const failed = [];
for (const lang of langs) {
  console.log(`\n${lang}: ${callKeys.length} prompts`);
  let done = 0, skipped = 0;
  for (const k of callKeys) {
    // each sentence, and inside it each stretch of words between numbers (numbers use the English voice)
    let translated = true;
    for (let part = 0; part < 20 && translated; part++) {
      let partExists = false;
      for (let piece = 0; piece < 20; piece++) {
        const status = await fetchOnce(`${BASE}/api/speak?lang=${lang}&key=${encodeURIComponent(k)}&part=${part}&piece=${piece}`);
        if (status === 200) (done++, (partExists = true));
        else if (status === 422) partExists = true; // a number: spoken by the English voice
        else if (status === 404) break; // no more pieces in this sentence
        else {
          failed.push(`${lang} ${k} part ${part} piece ${piece} (${status})`);
          break;
        }
      }
      if (!partExists) {
        if (part === 0 && !failed.some((f) => f.startsWith(`${lang} ${k} `))) skipped++; // not translated yet
        translated = false;
      }
    }
    process.stdout.write(`\r  ${done} sentences recorded, ${skipped} prompts not translated yet`);
  }
}
console.log(failed.length ? `\nFailed: ${failed.join(", ")}` : "\nDone, nothing failed.");
