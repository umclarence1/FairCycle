"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Phone, PhoneOff, Delete } from "lucide-react";
import en from "@/locales/en.json";
import { start, step, VOICE_LANGS, type CallState, type Mode, type Say, type Turn } from "@/lib/voice/flow";
import { cedis, estimate, type PriceContext } from "@/lib/prices";
import { LANGUAGES } from "@/lib/languages";
import PriceTicket from "@/components/PriceTicket";
import { speechPieces, splitSentences } from "@/lib/voice/sentences";

// On-screen phone for the AppCyclers line. Runs the same call engine as real phone calls (lib/voice/flow.ts).
// Audio: local languages are spoken by Khaya, one sentence at a time with a short break after each option;
// English (welcome, amounts, dates, reference numbers, anything not yet translated) uses the computer's own voice.
// Captions always show, so the call keeps moving even without sound or internet.

const EN = en as Record<string, string>;
type Line = { who: "line" | "caller"; text: string; english?: string; price?: number; note?: string };
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];
const SUB: Record<string, string> = { "2": "ABC", "3": "DEF", "4": "GHI", "5": "JKL", "6": "MNO", "7": "PQRS", "8": "TUV", "9": "WXYZ", "0": "+" };
const langName = (code: string) => LANGUAGES.find((l) => l.code === code)?.name ?? code;

export default function PhoneSimulator() {
  const [mode, setMode] = useState<Mode>("pitch");
  const [phase, setPhase] = useState<"idle" | "ringing" | "live" | "ended">("idle");
  const [turn, setTurn] = useState<Turn | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const [typed, setTyped] = useState("");
  const [callerPhone, setCallerPhone] = useState("024 000 0000");
  const [startedAt, setStartedAt] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [ctx, setCtx] = useState<PriceContext>({});
  const [twilio, setTwilio] = useState<{ enabled: boolean } | null>(null);
  const [realTo, setRealTo] = useState("");
  const [realMsg, setRealMsg] = useState("");
  const [voice, setVoice] = useState<Record<string, { sentences: number; audible: number; newest: number }>>({});

  const dicts = useRef<Record<string, Record<string, string>>>({});
  const audio = useRef<HTMLAudioElement | null>(null);
  const playId = useRef(0); // increases on every barge-in / new turn, so old audio stops
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const turnRef = useRef<Turn | null>(null);
  const logEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/pricing").then((r) => r.json()).then(setCtx).catch(() => {});
    fetch("/api/voice/twilio/call").then((r) => r.json()).then(setTwilio).catch(() => setTwilio({ enabled: false }));
    fetch("/api/voice/status").then((r) => r.json()).then(setVoice).catch(() => {});
    // texts for captions in each phone language
    for (const l of VOICE_LANGS.filter((x) => x !== "en")) {
      fetch(`/api/translations?lang=${l}`)
        .then((r) => r.json())
        .then((d: Record<string, { text: string }>) => (dicts.current[l] = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.text]))))
        .catch(() => {});
    }
    return () => stopAudio();
  }, []);

  useEffect(() => {
    if (phase !== "live") return;
    const id = setInterval(() => setElapsed(Math.round((Date.now() - startedAt) / 1000)), 500);
    return () => clearInterval(id);
  }, [phase, startedAt]);

  useEffect(() => {
    // newer browsers return a promise from scrollIntoView; it must not become the effect's return value
    void logEnd.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [lines]);

  const stopAudio = () => {
    playId.current++;
    audio.current?.pause();
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    setSpeaking(false);
  };

  const wait = (ms: number, id: number) => new Promise<void>((r) => setTimeout(r, id === playId.current ? ms : 0));

  // Plays one recording (Khaya) at its natural speed. Resolves "played", "failed" (never started) or "stopped".
  // A recording that started is never played a second time, and a stuck one is stopped before moving on.
  const playUrl = (url: string, id: number) =>
    new Promise<"played" | "failed" | "stopped">((resolve) => {
      if (id !== playId.current) return resolve("stopped");
      const a = new Audio(url);
      audio.current = a;
      let started = false;
      let settled = false;
      const done = (r: "played" | "failed" | "stopped") => {
        if (settled) return;
        settled = true;
        clearTimeout(give);
        if (r !== "played") a.pause();
        resolve(r);
      };
      const give = setTimeout(() => done(started ? "stopped" : "failed"), 20000);
      a.onplaying = () => (started = true);
      a.onended = () => done("played");
      a.onerror = () => done(started ? "stopped" : "failed");
      a.play().catch(() => done("failed"));
    });

  // English is spoken by the computer's own voice (not Khaya), slowly, one sentence at a time.
  const pickVoice = () => {
    const vs = typeof window !== "undefined" ? window.speechSynthesis?.getVoices() ?? [] : [];
    return vs.find((v) => /en-(GB|NG|GH)/i.test(v.lang) && /natural|online|google/i.test(v.name)) ?? vs.find((v) => /en-(GB|NG|GH)/i.test(v.lang)) ?? vs.find((v) => /^en/i.test(v.lang));
  };
  const systemVoice = (text: string, id: number) =>
    new Promise<void>((resolve) => {
      if (id !== playId.current || typeof window === "undefined" || !window.speechSynthesis || !text) return resolve();
      const u = new SpeechSynthesisUtterance(text);
      const v = pickVoice();
      if (v) u.voice = v;
      u.lang = v?.lang ?? "en-GB";
      u.rate = 0.85;
      u.volume = 0.85; // balanced with the louder local recordings
      let done = false;
      const finish = () => !done && ((done = true), resolve());
      u.onend = finish;
      u.onerror = finish;
      window.speechSynthesis.speak(u);
      setTimeout(finish, 3000 + text.length * 110); // safety net if the browser never reports the end
    });

  const PAUSE = 650; // break after each sentence, e.g. after "Phone, press 1."

  const playSay = async (s: Say, lang: string, id: number) => {
    if (s.kind === "en") return systemVoice(s.text, id); // amounts, dates, reference numbers
    const l = s.lang ?? lang;
    const local = l !== "en" ? dicts.current[l]?.[s.key] : undefined;
    if (local) {
      const base = `/api/speak?lang=${l}&key=${encodeURIComponent(s.key)}&cached=1`; // only recordings that exist: test calls never use Khaya's allowance
      const parts = splitSentences(local);
      const enParts = splitSentences(EN[s.key] ?? "");
      for (let i = 0; i < parts.length; i++) {
        if (id !== playId.current) return;
        const pieces = speechPieces(parts[i]);
        const firstLocal = pieces.findIndex((p) => p.kind === "local");
        // newest recordings: words without numbers, numbers by the English voice
        if (firstLocal >= 0 && (await playUrl(`${base}&part=${i}&piece=${firstLocal}`, id)) === "played") {
          for (let j = 0; j < pieces.length; j++) {
            if (j === firstLocal) continue;
            if (id !== playId.current) return;
            const p = pieces[j];
            if (p.kind === "num") await systemVoice(p.text, id);
            else await playUrl(`${base}&part=${i}&piece=${j}`, id);
            await wait(120, id);
          }
        } else if ((await playUrl(`${base}&part=${i}`, id)) !== "played") {
          // older recording of the whole prompt, played once for all its sentences
          if (i === 0 && (await playUrl(base, id)) === "played") {
            await wait(PAUSE, id);
            return;
          }
          // nothing recorded in this language yet: say this sentence in English (never both)
          await systemVoice(enParts[i] ?? parts[i].replace(/\D+/g, " "), id);
        }
        await wait(PAUSE, id);
      }
      return;
    }
    for (const e of splitSentences(EN[s.key] ?? "")) {
      if (id !== playId.current) return;
      await systemVoice(e, id);
      await wait(PAUSE, id);
    }
  };

  const caption = (s: Say, lang: string): Line => {
    if (s.kind === "en") return { who: "line", text: s.text };
    const l = s.lang ?? lang;
    const local = l !== "en" ? dicts.current[l]?.[s.key] : undefined;
    return { who: "line", text: local ?? EN[s.key] ?? s.key, english: local ? EN[s.key] : undefined };
  };

  // Shows and plays a turn, then waits for the caller (or carries on by itself).
  const run = useCallback(
    async (t: Turn) => {
      turnRef.current = t;
      setTurn(t);
      if (timer.current) clearTimeout(timer.current);
      const lang = t.state.lang;
      const priceItem = t.state.node === "PRICE" ? t.state.items[t.state.items.length - 1] : undefined;
      setLines((ls) => [
        ...ls,
        ...(t.note ? [{ who: "line" as const, text: "", note: t.note }] : []),
        ...(priceItem ? [{ who: "line" as const, text: "", price: t.state.items.length - 1 }] : []),
        ...mergeCaptions(t.say.map((s) => caption(s, lang))),
      ]);

      // things the call engine asks the page to do
      if (t.expect.type === "save") {
        const res = await fetch("/api/voice/pledge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ state: t.state, phone: callerPhone }) }).then((r) => r.json()).catch(() => ({}));
        return run(step(t.state, res.ref ? { saved: { ref: res.ref, areaCount: res.areaCount } } : {}, ctx));
      }
      if (t.expect.type === "lookup") {
        const data = await fetch(`/api/points?phone=${t.expect.phone}`).then((r) => r.json()).catch(() => ({}));
        return run(step(t.state, { points: { available: data.balance?.available ?? 0, found: (data.pledges ?? []).length > 0 || (data.ledger ?? []).length > 0 } }, ctx));
      }
      if (t.expect.type === "redeem") {
        const r = await fetch("/api/voice/redeem", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: t.expect.phone, reward: t.expect.reward }) });
        return run(step(t.state, { redeemed: { ok: r.ok } }, ctx));
      }

      stopAudio();
      const id = playId.current;
      setSpeaking(true);
      for (const s of t.say) {
        if (id !== playId.current) return; // caller pressed a key: barge-in
        await playSay(s, lang, id);
      }
      if (id !== playId.current) return;
      setSpeaking(false);
      if (t.expect.type === "auto") return run(step(t.state, {}, ctx));
      if (t.expect.type === "end") return finish();
      timer.current = setTimeout(() => press(undefined, true), t.expect.type === "digits" ? 15000 : 8000);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ctx, callerPhone],
  );

  const press = (key?: string, timeout = false) => {
    const t = turnRef.current;
    if (!t || phase === "ended") return;
    if (key) beep();
    if (t.expect.type === "digits") {
      if (key && key !== "#") return setTyped((x) => (x + key).slice(0, 13));
      stopAudio();
      setLines((ls) => [...ls, { who: "caller", text: `${typedRef.current || "—"} #` }]);
      const digits = typedRef.current;
      setTyped("");
      return run(step(t.state, { digits }, ctx));
    }
    if (t.expect.type !== "key") return;
    stopAudio();
    setLines((ls) => [...ls, { who: "caller", text: timeout ? "(no answer)" : `Pressed ${key}` }]);
    run(step(t.state, timeout ? { timeout: true } : { digit: key }, ctx));
  };
  const typedRef = useRef("");
  typedRef.current = typed;

  const call = async () => {
    setLines([]);
    setTurn(null);
    setPhase("ringing");
    await ring();
    setPhase("live");
    setStartedAt(Date.now());
    setElapsed(0);
    run(start(mode));
  };

  const finish = () => {
    stopAudio();
    if (timer.current) clearTimeout(timer.current);
    setPhase("ended");
  };

  // keyboard digits work too
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase !== "live" || (e.target as HTMLElement)?.tagName === "INPUT") return;
      if (/^[0-9#*]$/.test(e.key)) press(e.key);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const state: CallState | undefined = turn?.state;
  const ref = state?.ref;

  return (
    <div className="grid gap-6 lg:grid-cols-[400px_minmax(0,1fr)] lg:gap-10">
      {/* PHONE */}
      <div>
        <div className="mx-auto w-full max-w-[360px] rounded-[44px] bg-[#111] p-3 shadow-[0_30px_60px_-20px_rgba(0,0,0,0.5)]">
          <div data-node={turn?.state.node ?? phase} className="flex min-h-[640px] flex-col overflow-hidden rounded-[34px] bg-gradient-to-b from-brand-800 to-[#032b1e] text-white">
            <div className="flex items-center justify-between px-6 pt-3 text-[11px] text-white/70">
              <span>MTN GH</span>
              <span className="h-5 w-24 rounded-full bg-black" aria-hidden />
              <span>{phase === "live" ? formatTime(elapsed) : "4G"}</span>
            </div>

            <div className="px-6 pt-6 text-center">
              <p className="text-sm text-white/60">{phase === "idle" ? "AppCyclers line" : phase === "ringing" ? "Calling…" : phase === "ended" ? "Call ended" : speaking ? "Speaking…" : turn?.expect.type === "digits" ? "Type, then #" : "Press a key"}</p>
              <p className="mt-1 font-display text-3xl font-bold tracking-wide">111</p>
              {state && phase !== "idle" && <p className="mt-1 text-xs text-sun-300">{langName(state.lang)}</p>}
            </div>

            <div className="mx-5 mt-4 min-h-[88px] rounded-2xl bg-white/10 px-4 py-3 text-center text-[13px] leading-snug" aria-live="polite">
              {phase === "idle" && <span className="text-white/70">Press the green button to call.</span>}
              {phase === "ringing" && <span className={`inline-block text-white/80 motion-safe:animate-pulse`}>Ringing…</span>}
              {phase === "live" && <LastCaption lines={lines} />}
              {phase === "ended" && (ref ? <span>Reference <b className="text-sun-300">{ref}</b></span> : <span className="text-white/70">Thank you for calling.</span>)}
              {turn?.expect.type === "digits" && phase === "live" && <p className="mt-2 font-mono text-lg tracking-widest">{typed || "_"}</p>}
            </div>

            <div className="mt-auto grid grid-cols-3 gap-x-5 gap-y-3 px-7 pb-4 pt-5">
              {KEYS.map((k) => (
                <button
                  key={k}
                  disabled={phase !== "live"}
                  onClick={() => press(k)}
                  className="mx-auto flex h-[60px] w-[60px] flex-col items-center justify-center rounded-full bg-white/15 text-2xl font-medium transition hover:bg-white/25 focus-visible:outline-sun-400 active:bg-white/35 disabled:opacity-40"
                >
                  {k}
                  <span className="text-[8px] tracking-[0.2em] text-white/80" aria-hidden>{SUB[k] ?? ""}</span>
                </button>
              ))}
            </div>
            <div className="flex items-center justify-center gap-8 pb-7">
              {phase === "live" && turn?.expect.type === "digits" ? (
                <button onClick={() => setTyped((x) => x.slice(0, -1))} className="grid h-12 w-12 place-items-center rounded-full bg-white/15" aria-label="Delete digit"><Delete size={20} /></button>
              ) : <span className="h-12 w-12" />}
              {phase === "live" || phase === "ringing" ? (
                <button onClick={finish} className="grid h-16 w-16 place-items-center rounded-full bg-red-600 hover:bg-red-700" aria-label="End call"><PhoneOff size={26} /></button>
              ) : (
                <button onClick={call} className="grid h-16 w-16 place-items-center rounded-full bg-green-500 hover:bg-green-600" aria-label="Call 111"><Phone size={26} /></button>
              )}
              <span className="h-12 w-12" />
            </div>
          </div>
        </div>

        {/* settings under the phone */}
        <div className="mx-auto mt-5 max-w-[360px] space-y-4">
          <div className="flex rounded bg-white p-1 ring-1 ring-[#e0e0e0]" role="radiogroup" aria-label="Call length">
            {(["pitch", "full"] as Mode[]).map((m) => (
              <button key={m} role="radio" aria-checked={mode === m} disabled={phase === "live"} onClick={() => setMode(m)} className={`flex-1 rounded px-3 py-2 text-sm font-semibold ${mode === m ? "bg-brand-800 text-white" : "text-ink/70"}`}>
                {m === "pitch" ? "Short call (~1 min)" : "Full call"}
              </button>
            ))}
          </div>
          {Object.keys(voice).length > 0 && (
            <div className="rounded-lg bg-white p-4 text-sm ring-1 ring-[#e0e0e0]">
              <p className="font-semibold">Local-language voice recorded</p>
              <ul className="mt-2 space-y-1.5">
                {Object.entries(voice).map(([l, v]) => {
                  const pct = v.sentences ? Math.round((v.audible / v.sentences) * 100) : 0;
                  return (
                    <li key={l} className="flex items-center gap-3">
                      <span className="w-16">{langName(l)}</span>
                      <span className="h-2 flex-1 rounded-full bg-ink/10"><span className={`block h-2 rounded-full ${pct === 100 ? "bg-brand-700" : "bg-sun-400"}`} style={{ width: `${pct}%` }} /></span>
                      <span className="w-10 text-right font-semibold">{pct}%</span>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 text-xs text-ink/70">Sentences not recorded yet are spoken in English until their recording is ready.</p>
            </div>
          )}
          <label className="block text-sm">
            <span className="font-medium text-ink/75">Caller&apos;s number (for the SMS receipt)</span>
            <input className="input mt-1" inputMode="tel" value={callerPhone} onChange={(e) => setCallerPhone(e.target.value)} disabled={phase === "live"} />
          </label>
          <div className="rounded-lg bg-white p-4 ring-1 ring-[#e0e0e0]">
            <p className="text-sm font-semibold">Call my real phone</p>
            <p className="mt-1 text-xs text-ink/70">
              {twilio?.enabled ? "The AppCyclers line calls this number; press keys on your handset." : "Not switched on yet. Needs a Twilio account and a public web address (see README)."}
            </p>
            <div className="mt-3 flex gap-2">
              <input className="input min-h-[44px]" inputMode="tel" placeholder="024 000 0000" value={realTo} onChange={(e) => setRealTo(e.target.value)} disabled={!twilio?.enabled} />
              <button
                className="btn-primary min-h-[44px] px-4 text-sm"
                disabled={!twilio?.enabled || !realTo}
                onClick={async () => {
                  setRealMsg("Calling…");
                  const r = await fetch("/api/voice/twilio/call", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ to: realTo, mode }) });
                  const d = await r.json().catch(() => ({}));
                  setRealMsg(r.ok ? "Your phone should ring now." : d.error || "Could not call.");
                }}
              >
                Call
              </button>
            </div>
            {realMsg && <p className="mt-2 text-xs text-ink/70">{realMsg}</p>}
          </div>
        </div>
      </div>

      {/* TRANSCRIPT */}
      <section className="panel flex min-h-[420px] flex-col p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">What the caller hears</h2>
          <span className="text-xs text-ink/70">Captions in the caller&apos;s language, English underneath</span>
        </div>
        <div className="mt-4 max-h-[720px] flex-1 space-y-3 overflow-y-auto pr-1">
          {!lines.length && <p className="text-ink/70">Start a call to see each step here.</p>}
          {lines.map((l, i) =>
            l.note ? (
              <p key={i} className="rounded bg-sun-100 px-3 py-2 text-xs text-ink/75">⚙ {l.note}</p>
            ) : l.price !== undefined && state?.items[l.price] ? (
              <div key={i} className="max-w-md">
                <PriceTicket est={estimate(state.items[l.price], ctx)} title="Price worked out on the call" />
              </div>
            ) : (
              <div key={i} className={`flex ${l.who === "caller" ? "justify-end" : ""}`}>
                <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-[15px] ${l.who === "caller" ? "bg-brand-800 text-white" : "bg-paper"}`}>
                  <p className="text-[11px] font-semibold uppercase tracking-wide opacity-60">{l.who === "caller" ? "Caller" : "AppCyclers line"}</p>
                  <p lang={state?.lang}>{l.text}</p>
                  {l.english && <p className="mt-1 text-xs text-ink/70">{l.english}</p>}
                </div>
              </div>
            ),
          )}
          <div ref={logEnd} />
        </div>
        {phase === "ended" && (
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#eee] pt-4">
            <span className="text-sm text-ink/70">
              Call lasted {formatTime(elapsed)}
              {state?.items.length ? ` · estimate ${cedis(state.items.reduce((a, i) => a + estimate(i, ctx).low, 0))}–${state.items.reduce((a, i) => a + estimate(i, ctx).high, 0)}` : ""}
            </span>
            {ref && <Link href="/dashboard#pledges" className="btn-ghost min-h-[40px] px-4 text-sm">See it on the dashboard</Link>}
            <button onClick={call} className="btn-primary min-h-[40px] px-4 text-sm">Call again</button>
          </div>
        )}
      </section>
    </div>
  );
}

function LastCaption({ lines }: { lines: Line[] }) {
  const last = [...lines].reverse().find((l) => l.who === "line" && l.text);
  return <span>{last?.text ?? "…"}</span>;
}

// Joins consecutive pieces (e.g. "AppCyclers can pay between" + "two hundred cedis") into one caption.
function mergeCaptions(parts: Line[]): Line[] {
  const out: Line[] = [];
  for (const p of parts) {
    const prev = out[out.length - 1];
    if (prev && !p.english && !prev.note && p.text.length < 60 && /^[a-z0-9 ,\-]+$/i.test(p.text)) {
      prev.text += " " + p.text;
    } else out.push({ ...p });
  }
  return out;
}

const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// Ghana-style ring tone (two rings), made in the browser so there is no file to load.
async function ring() {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ac = new AC();
    for (let r = 0; r < 2; r++) {
      const t0 = ac.currentTime + r * 1.6;
      for (const f of [400, 450]) {
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.frequency.value = f;
        g.gain.setValueAtTime(0.06, t0);
        g.gain.setValueAtTime(0, t0 + 0.9);
        o.connect(g).connect(ac.destination);
        o.start(t0);
        o.stop(t0 + 0.9);
      }
    }
    await new Promise((r) => setTimeout(r, 3000));
    ac.close();
  } catch {
    await new Promise((r) => setTimeout(r, 1500));
  }
}

function beep() {
  try {
    const ac = new AudioContext();
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.frequency.value = 941;
    g.gain.value = 0.04;
    o.connect(g).connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + 0.08);
    setTimeout(() => ac.close(), 200);
  } catch {
    /* no audio */
  }
}
