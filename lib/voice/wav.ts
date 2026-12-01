// Reads and writes WAV audio and evens out loudness, so Khaya's local-language recordings play as loud as the
// English voice. Khaya returns quiet 32-bit float WAVs; we save them as normalised 16-bit WAVs that every
// browser and Twilio can play.

export interface Wav {
  samples: Float32Array; // mono, -1..1
  rate: number;
}

export function parseWav(buf: Buffer): Wav | null {
  if (buf.length < 44 || buf.toString("ascii", 0, 4) !== "RIFF") return null;
  let i = 12;
  let fmt: { tag: number; ch: number; rate: number; bits: number } | null = null;
  let data: Buffer | null = null;
  while (i + 8 <= buf.length) {
    const id = buf.toString("ascii", i, i + 4);
    const size = buf.readUInt32LE(i + 4);
    if (id === "fmt ") fmt = { tag: buf.readUInt16LE(i + 8), ch: buf.readUInt16LE(i + 10), rate: buf.readUInt32LE(i + 12), bits: buf.readUInt16LE(i + 22) };
    if (id === "data") data = buf.subarray(i + 8, Math.min(buf.length, i + 8 + size));
    i += 8 + size + (size & 1);
  }
  if (!fmt || !data) return null;
  const bytes = fmt.bits / 8;
  const frames = Math.floor(data.length / bytes / fmt.ch);
  const out = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let s = 0;
    for (let c = 0; c < fmt.ch; c++) {
      const at = (f * fmt.ch + c) * bytes;
      s += fmt.tag === 3 ? (bytes === 8 ? data.readDoubleLE(at) : data.readFloatLE(at)) : bytes === 2 ? data.readInt16LE(at) / 32768 : data.readInt32LE(at) / 2147483648;
    }
    out[f] = s / fmt.ch;
  }
  return { samples: out, rate: fmt.rate };
}

export function encodeWav({ samples, rate }: Wav): Buffer {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return buf;
}

// Loudness of the speech part only (25 ms frames above a quiet threshold), in dBFS.
export function speechLoudness(samples: Float32Array, rate: number): number {
  const frame = Math.max(1, Math.floor(rate * 0.025));
  const energies: number[] = [];
  for (let i = 0; i + frame <= samples.length; i += frame) {
    let s = 0;
    for (let k = 0; k < frame; k++) s += samples[i + k] ** 2;
    energies.push(s / frame);
  }
  const peak = Math.max(...energies, 1e-12);
  const voiced = energies.filter((e) => e > peak * 0.01);
  const mean = voiced.reduce((a, b) => a + b, 0) / Math.max(1, voiced.length);
  return 10 * Math.log10(mean + 1e-12);
}

export const TARGET_DBFS = -14; // close to the loudness of the browser and phone English voices

// Brings speech to the target loudness, with a soft limiter so loud syllables never crackle.
export function normalise(w: Wav): Wav {
  const now = speechLoudness(w.samples, w.rate);
  const gain = Math.min(20, Math.pow(10, (TARGET_DBFS - now) / 20)); // at most +26 dB
  const out = new Float32Array(w.samples.length);
  for (let i = 0; i < out.length; i++) {
    const y = w.samples[i] * gain;
    const a = Math.abs(y);
    out[i] = a <= 0.85 ? y : Math.sign(y) * (0.85 + 0.14 * Math.tanh((a - 0.85) / 0.14));
  }
  return { samples: out, rate: w.rate };
}

export function normaliseWavBuffer(buf: Buffer): Buffer {
  const w = parseWav(buf);
  return w ? encodeWav(normalise(w)) : buf;
}
