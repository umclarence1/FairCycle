import { numberToWords } from "./flow";

// Splits a prompt into sentences so the phone line can pause after each option
// ("Phone, press 1." pause "Laptop, press 2." pause ...). Used by the call screen, the speech route and real calls,
// so all three cut a sentence in exactly the same places.
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((t) => t.trim())
    .filter((t) => /[^\s.!?,;:'"“”‘’-]/.test(t));
}

export type Piece = { kind: "local"; text: string } | { kind: "num"; text: string };

// Khaya's local-language voices cannot read numerals: "cham'miya 2." comes out stretched and garbled at the end.
// So digits never go to Khaya. A sentence is cut around its numbers: the words are spoken by Khaya and each
// number by the clear English voice ("Aboabo, cham'miya" + "two"). Captions still show the digit.
export function speechPieces(sentence: string): Piece[] {
  const out: Piece[] = [];
  for (const seg of sentence.split(/(\d+)/)) {
    if (!seg) continue;
    if (/^\d+$/.test(seg)) out.push({ kind: "num", text: numberToWords(Number(seg)) });
    else {
      const t = seg.replace(/^[\s,.;:]+|[\s,;:]+$/g, "");
      if (/[^\s.!?,;:'"“”‘’-]/.test(t)) out.push({ kind: "local", text: t });
    }
  }
  return out;
}
