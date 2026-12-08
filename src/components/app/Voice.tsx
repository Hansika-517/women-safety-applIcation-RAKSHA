"use client";
// Voice assistant (F8, M4). Push-to-talk only, fixed intents, no wake word, no stored audio. The browser's
// speech service may send audio to its provider (Chrome: Google). Every voice action has a touch alternative,
// SOS still shows the cancellable countdown, and "I am safe" still requires the PIN.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useLang } from "@/components/providers/I18n";
import { useSos } from "./SosController";
import { matchIntent, SPEECH_LANG, type Intent } from "@/lib/voice";
import { supabase, rpc } from "@/lib/supabase";
import { telHref } from "@/lib/contacts";
import { Banner, Button } from "@/components/ui/basic";

type Rec = { lang: string; interimResults: boolean; maxAlternatives: number; start: () => void; stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };

function getRecognition(): (new () => Rec) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function VoiceButton() {
  const t = useTranslations("voice");
  const { lang } = useLang();
  const { trigger } = useSos();
  const router = useRouter();
  const [supported, setSupported] = useState<boolean | null>(null);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<Intent[]>([]);
  const [contacts, setContacts] = useState<{ name: string; phone_e164: string | null }[]>([]);
  const rec = useRef<Rec | null>(null);

  useEffect(() => {
    setSupported(!!getRecognition());
    supabase().from("trusted_contacts").select("name,phone_e164").eq("status", "verified").then(({ data }) => setContacts(data ?? []), () => undefined);
  }, []);

  const say = (text: string) => {
    try { const u = new SpeechSynthesisUtterance(text); u.lang = SPEECH_LANG[lang]; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* optional */ }
  };

  const run = async (intent: Intent, contact?: string) => {
    setCandidates([]);
    const label = t(`intent.${intent}`);
    setResult(label); say(label);
    switch (intent) {
      case "start_sos": trigger("voice"); break;
      case "call_112": window.location.href = "tel:112"; break;
      case "call_contact": {
        const c = contacts.find((x) => x.name === contact);
        if (c?.phone_e164) window.location.href = telHref(c.phone_e164); else setResult(t("noPhone"));
        break;
      }
      case "share_location": router.push("/share"); break;
      case "stop_sharing": router.push("/settings#who-can-see-me"); break;
      case "i_am_safe": {
        const cur = await rpc<{ id: string } | null>("incident_current").catch(() => null);
        if (cur?.id) router.push(`/sos/${cur.id}?safe=1`); else setResult(t("noActive"));
        break;
      }
      case "find_help": router.push("/nearby"); break;
      case "start_journey": router.push("/journey"); break;
    }
  };

  const start = () => {
    const R = getRecognition();
    if (!R) return;
    setTranscript(""); setResult(null); setCandidates([]);
    const r = new R();
    r.lang = SPEECH_LANG[lang]; r.interimResults = false; r.maxAlternatives = 1;
    r.onresult = (e) => {
      const text = e.results[0]?.[0]?.transcript ?? "";
      setTranscript(text);
      const m = matchIntent(text, lang, contacts.map((c) => c.name));
      if (m.kind === "match") run(m.match.intent, m.match.contact);
      else if (m.kind === "ambiguous") { setCandidates(m.candidates); setResult(t("ambiguous")); }
      else setResult(t("notUnderstood"));
    };
    r.onerror = (e) => { setListening(false); setResult(e.error === "not-allowed" ? t("denied") : t("error")); };
    r.onend = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  };

  if (supported === null) return null;
  if (!supported) return <p className="text-sm text-muted">{t("unsupported")}</p>;
  return (
    <div className="flex w-full max-w-sm flex-col gap-2">
      <Button variant="secondary" onClick={listening ? () => rec.current?.stop() : start} aria-pressed={listening}>
        <span aria-hidden>🎙</span>{listening ? t("listening") : t("push")}
      </Button>
      <p className="text-xs text-muted">{t("disclosure")}</p>
      <div aria-live="polite" className="text-sm">
        {transcript && <p>{t("heard")}: “{transcript}”</p>}
        {result && <p className="font-semibold">{result}</p>}
      </div>
      {candidates.length > 0 && (
        <Banner tone="warn" title={t("choose")}>
          <div className="mt-1 flex flex-wrap gap-2">{candidates.map((c) => <Button key={c} variant="secondary" onClick={() => run(c)}>{t(`intent.${c}`)}</Button>)}</div>
        </Banner>
      )}
    </div>
  );
}
