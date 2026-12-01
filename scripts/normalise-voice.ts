// Evens out the loudness of every saved local-language recording (no Khaya requests needed).
// New recordings are evened out automatically when saved; run this once for older ones:
//   npx tsx scripts/normalise-voice.ts
import fs from "node:fs";
import path from "node:path";
import { encodeWav, normalise, parseWav, speechLoudness } from "../lib/voice/wav";

const dir = path.join(process.cwd(), ".data", "tts");
const files = fs.readdirSync(dir).filter((f) => /^(dag|gur|kus|twi|maw|dga|gjn|xsm|xon)-.*\.wav$/.test(f));
const before: number[] = [];
const after: number[] = [];
for (const f of files) {
  const p = path.join(dir, f);
  const w = parseWav(fs.readFileSync(p));
  if (!w) continue;
  before.push(speechLoudness(w.samples, w.rate));
  const n = normalise(w);
  after.push(speechLoudness(n.samples, n.rate));
  fs.writeFileSync(p, encodeWav(n));
}
const avg = (a: number[]) => (a.reduce((x, y) => x + y, 0) / Math.max(1, a.length)).toFixed(1);
console.log(`${files.length} recordings: average speech loudness ${avg(before)} dBFS -> ${avg(after)} dBFS (target -14)`);
