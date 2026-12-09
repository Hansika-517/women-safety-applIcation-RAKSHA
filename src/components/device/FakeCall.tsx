"use client";
// Fake incoming call (D32): a realistic phone-call screen she can use to leave an uncomfortable situation.
// Everything happens on this phone: a synthesised ringtone and vibration, then a caller voice spoken by the
// browser's speech engine with natural pauses, a running call timer and working in-call controls. Nothing is
// dialled and no one is contacted. The 112 button in the call places a real emergency call.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Icon, type IconName } from "./Icon";

type Phase = "ringing" | "active" | "ended";

const SCRIPT: { say: string; gap: number }[] = [
  { say: "Hello? Haan, hi! Can you hear me?", gap: 4200 },
  { say: "Where are you right now?", gap: 6500 },
  { say: "Okay, okay. I'm very close, I can see the main road from here.", gap: 7000 },
  { say: "Stay on the phone with me, alright? Don't cut the call.", gap: 6500 },
  { say: "I'm just parking now. Two minutes, I'm coming.", gap: 8000 },
  { say: "Can you see my car? I'm near the gate.", gap: 7500 },
  { say: "Keep walking towards me. I can see you now.", gap: 9000 },
  { say: "Are you still there? Good. I'm right here.", gap: 9000 },
];

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
}
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/** Ringtone and keypad tones from the Web Audio API, so no audio files are needed. */
function useAudio() {
  const ctx = useRef<AudioContext | null>(null);
  const ring = useRef<ReturnType<typeof setInterval> | null>(null);
  const noise = useRef<AudioBufferSourceNode | null>(null);
  const get = () => {
    if (!ctx.current) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx.current = new AC();
    }
    void ctx.current.resume();
    return ctx.current;
  };
  const note = (c: AudioContext, f: number, at: number, dur: number, vol = 0.18, type: OscillatorType = "triangle") => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(c.destination); o.start(at); o.stop(at + dur + 0.05);
  };
  const melody = useCallback(() => {
    const c = get(), t = c.currentTime + 0.05;
    // A soft marimba-like phrase, played twice per cycle.
    [[659, 0], [831, 0.16], [988, 0.32], [1319, 0.48], [988, 0.8], [1319, 0.96]].forEach(([f, d]) => note(c, f, t + d, 0.45));
    [[659, 1.5], [831, 1.66], [988, 1.82], [1319, 1.98], [988, 2.3], [831, 2.46]].forEach(([f, d]) => note(c, f, t + d, 0.45));
  }, []);
  const startRing = useCallback(() => {
    melody();
    ring.current = setInterval(melody, 3600);
    navigator.vibrate?.([900, 600, 900, 1200]);
  }, [melody]);
  const stopRing = useCallback(() => {
    if (ring.current) clearInterval(ring.current);
    ring.current = null;
    navigator.vibrate?.(0);
  }, []);
  const dtmf = useCallback((key: string) => {
    const rows: Record<string, number> = { "1": 697, "2": 697, "3": 697, "4": 770, "5": 770, "6": 770, "7": 852, "8": 852, "9": 852, "*": 941, "0": 941, "#": 941 };
    const cols: Record<string, number> = { "1": 1209, "4": 1209, "7": 1209, "*": 1209, "2": 1336, "5": 1336, "8": 1336, "0": 1336, "3": 1477, "6": 1477, "9": 1477, "#": 1477 };
    const c = get(), t = c.currentTime;
    note(c, rows[key]!, t, 0.18, 0.08, "sine"); note(c, cols[key]!, t, 0.18, 0.08, "sine");
  }, []);
  /** Very quiet line hiss while connected: a real call is never perfectly silent. */
  const startLine = useCallback(() => {
    const c = get(), len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3; }
    const src = c.createBufferSource(), g = c.createGain();
    src.buffer = buf; src.loop = true; g.gain.value = 0.012;
    src.connect(g).connect(c.destination); src.start();
    noise.current = src;
  }, []);
  const stopAll = useCallback(() => {
    stopRing();
    try { noise.current?.stop(); } catch { /* already stopped */ }
    noise.current = null;
  }, [stopRing]);
  useEffect(() => () => { stopAll(); void ctx.current?.close(); }, [stopAll]);
  return useMemo(() => ({ startRing, stopRing, dtmf, startLine, stopAll }), [startRing, stopRing, dtmf, startLine, stopAll]);
}

function pickVoice(): SpeechSynthesisVoice | undefined {
  const vs = window.speechSynthesis?.getVoices() ?? [];
  const female = /female|zira|samantha|veena|heera|kalpana|google uk english female|moira|tessa|karen/i;
  return vs.find((v) => v.lang === "en-IN" && female.test(v.name)) ?? vs.find((v) => v.lang === "en-IN")
    ?? vs.find((v) => v.lang.startsWith("en") && female.test(v.name)) ?? vs.find((v) => v.lang.startsWith("en"));
}

export function FakeCall({ caller, onClose }: { caller: string; onClose: () => void }) {
  const t = useTranslations("device.call");
  const [phase, setPhase] = useState<Phase>("ringing");
  const [secs, setSecs] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(false);
  const [held, setHeld] = useState(false);
  const [pad, setPad] = useState(false);
  const [digits, setDigits] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const audio = useAudio();
  const line = useRef(0);
  const talk = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speakerRef = useRef(speaker);
  useEffect(() => { speakerRef.current = speaker; }, [speaker]);
  const acceptRef = useRef<HTMLButtonElement>(null);

  useEffect(() => { audio.startRing(); acceptRef.current?.focus(); return audio.stopRing; }, [audio]);
  // Real phones stop ringing after about 30 seconds.
  useEffect(() => {
    if (phase !== "ringing") return;
    const id = setTimeout(() => { audio.stopRing(); onClose(); }, 30000);
    return () => clearTimeout(id);
  }, [phase, audio, onClose]);
  useEffect(() => {
    if (phase !== "active") return;
    const id = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [phase]);

  const stopTalking = useCallback(() => {
    if (talk.current) clearTimeout(talk.current);
    talk.current = null;
    window.speechSynthesis?.cancel();
  }, []);
  const speakNext = useCallback(function next() {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const { say, gap } = SCRIPT[line.current % SCRIPT.length]!;
    line.current += 1;
    const u = new SpeechSynthesisUtterance(say);
    const v = pickVoice();
    if (v) u.voice = v;
    u.lang = v?.lang ?? "en-IN"; u.rate = 0.97; u.pitch = 1.08; u.volume = speakerRef.current ? 1 : 0.55;
    u.onend = () => { talk.current = setTimeout(next, gap); };
    synth.speak(u);
  }, []);

  const accept = () => {
    audio.stopRing();
    // iOS only allows speech that starts from a tap: speak an empty phrase now to unlock it.
    if (window.speechSynthesis) { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; window.speechSynthesis.speak(u); }
    audio.startLine();
    setPhase("active");
    talk.current = setTimeout(speakNext, 1300);
  };
  const end = () => {
    stopTalking(); audio.stopAll();
    setPhase("ended");
    setTimeout(onClose, 1600);
  };
  useEffect(() => stopTalking, [stopTalking]);

  const toggleHold = useCallback(() => {
    if (held) talk.current = setTimeout(speakNext, 900); else stopTalking();
    setHeld(!held);
  }, [held, speakNext, stopTalking]);
  const flash = useCallback((msg: string) => { setToast(msg); setTimeout(() => setToast(null), 2200); }, []);

  const bg = "fixed inset-0 z-[80] flex flex-col overflow-hidden text-white bg-[radial-gradient(120%_80%_at_50%_0%,#3b3f5c_0%,#1b1d2e_45%,#0b0c14_100%)]";
  const avatar = (size: string, text: string) => (
    <div aria-hidden className={`flex ${size} items-center justify-center rounded-full bg-gradient-to-br from-[#8e9eab] to-[#4b5563] font-semibold text-white shadow-[0_10px_40px_rgba(0,0,0,.45)] ring-1 ring-white/20`}>{text}</div>
  );

  if (phase === "ringing") {
    return (
      <div role="dialog" aria-modal="true" aria-label={t("incomingAria", { name: caller })} className={bg}>
        <div className="flex flex-1 flex-col items-center px-6 pt-[max(3.5rem,env(safe-area-inset-top))] text-center">
          <p className="text-sm font-medium tracking-wide text-white/70">{t("incoming")}</p>
          <h2 className="mt-2 text-[2.4rem] font-light leading-tight">{caller}</h2>
          <p className="mt-1 text-base text-white/70">{t("mobile")}</p>
          <div className="relative mt-14 text-white/25">
            <span className="rk-ring absolute inset-0 rounded-full" aria-hidden />
            <div className="relative">{avatar("h-32 w-32 text-5xl", initials(caller))}</div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-10 px-10 pb-[max(3rem,env(safe-area-inset-bottom))]">
          <div className="flex flex-col items-center gap-3">
            <button type="button" onClick={() => { audio.stopRing(); onClose(); }} aria-label={t("decline")}
              className="flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-full bg-[#ff3b30] shadow-lg active:scale-95">
              <Icon name="phone" className="h-8 w-8 rotate-[135deg]" />
            </button>
            <span className="text-sm text-white/85">{t("decline")}</span>
          </div>
          <div className="flex flex-col items-center gap-3">
            <button ref={acceptRef} type="button" onClick={accept} aria-label={t("accept")}
              className="rk-bob flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-full bg-[#34c759] shadow-lg active:scale-95">
              <Icon name="phone" className="h-8 w-8" />
            </button>
            <span className="text-sm text-white/85">{t("accept")}</span>
          </div>
        </div>
      </div>
    );
  }

  const controls: { id: string; icon: IconName; label: string; on?: boolean; act: () => void; href?: string }[] = [
    { id: "mute", icon: "micOff", label: t("mute"), on: muted, act: () => setMuted((m) => !m) },
    { id: "keypad", icon: "keypad", label: t("keypad"), on: pad, act: () => setPad(true) },
    { id: "speaker", icon: "speaker", label: t("speaker"), on: speaker, act: () => setSpeaker((s) => !s) },
    { id: "hold", icon: "pause", label: t("hold"), on: held, act: toggleHold },
    { id: "video", icon: "video", label: t("video"), act: () => flash(t("videoUnavailable")) },
    { id: "sos", icon: "phone", label: t("emergency"), act: () => undefined, href: "tel:112" },
  ];

  return (
    <div role="dialog" aria-modal="true" aria-label={t("activeAria", { name: caller })} className={bg}>
      <div className="flex flex-col items-center px-6 pt-[max(3rem,env(safe-area-inset-top))] text-center">
        {avatar("h-20 w-20 text-3xl", initials(caller))}
        <h2 className="mt-4 text-[2rem] font-light leading-tight">{caller}</h2>
        <p className="mt-1 font-mono text-lg tabular-nums text-white/80" aria-live="off">
          {phase === "ended" ? t("ended") : held ? t("onHold") : <><span className="mr-2 inline-block rounded bg-white/15 px-1.5 py-0.5 align-middle font-sans text-[0.65rem] font-bold tracking-wider">HD</span>{mmss(secs)}</>}
        </p>
        {phase === "ended" && <p className="mt-1 font-mono text-white/60">{mmss(secs)}</p>}
      </div>

      <div className="mt-auto px-8">
        {toast && <p role="status" className="mx-auto mb-4 w-fit rounded-full bg-white/15 px-4 py-2 text-sm backdrop-blur">{toast}</p>}
        {pad ? (
          <div className="mx-auto max-w-xs">
            <p className="mb-4 h-9 text-center text-3xl font-light tracking-widest" aria-live="polite">{digits}</p>
            <div className="grid grid-cols-3 gap-x-6 gap-y-4">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"].map((k) => (
                <button key={k} type="button" onClick={() => { audio.dtmf(k); setDigits((d) => (d + k).slice(-16)); }}
                  className="mx-auto flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-full bg-white/15 text-3xl font-light backdrop-blur active:bg-white/35">{k}</button>
              ))}
            </div>
            <button type="button" onClick={() => setPad(false)} className="mx-auto mt-4 block min-h-12 px-4 text-base text-white/85">{t("hidePad")}</button>
          </div>
        ) : (
          <ul className="mx-auto grid max-w-sm grid-cols-3 gap-x-6 gap-y-6">
            {controls.map((c) => {
              const cls = `mx-auto flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-full backdrop-blur transition active:scale-95 ${c.on ? "bg-white text-[#111]" : c.id === "sos" ? "bg-[#ff3b30]/85" : "bg-white/15"}`;
              return (
                <li key={c.id} className="flex flex-col items-center gap-2">
                  {c.href ? <a href={c.href} className={cls} aria-label={c.label}><Icon name={c.icon} className="h-7 w-7" /></a>
                    : <button type="button" onClick={c.act} aria-pressed={c.on} disabled={phase === "ended"} className={cls} aria-label={c.label}><Icon name={c.icon} className="h-7 w-7" /></button>}
                  <span aria-hidden className="text-xs text-white/85">{c.label}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className="flex justify-center pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-8">
        <button type="button" onClick={end} disabled={phase === "ended"} aria-label={t("end")}
          className="flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-full bg-[#ff3b30] shadow-lg active:scale-95 disabled:opacity-60">
          <Icon name="phone" className="h-8 w-8 rotate-[135deg]" />
        </button>
      </div>
    </div>
  );
}
