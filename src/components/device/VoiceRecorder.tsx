"use client";
// Records the fake call's caller voice (D35): up to 60 s from the microphone, kept only on this phone.
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/basic";
import { deleteCallerVoice, getCallerVoice, saveCallerVoice } from "@/lib/caller-voice";
import { Icon } from "./Icon";

const MAX_S = 60;
export function VoiceRecorder() {
  const t = useTranslations("device.rec");
  const [has, setHas] = useState(false);
  const [state, setState] = useState<"idle" | "recording" | "error" | "unsupported">("idle");
  const [secs, setSecs] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    getCallerVoice().then((b) => setHas(!!b));
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) setState("unsupported");
    return () => { if (timer.current) clearInterval(timer.current); rec.current?.stop(); player.current?.pause(); };
  }, []);

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const r = new MediaRecorder(stream);
      const parts: Blob[] = [];
      r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      r.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        if (timer.current) clearInterval(timer.current);
        if (parts.length) { await saveCallerVoice(new Blob(parts, { type: r.mimeType || "audio/webm" })); setHas(true); }
        setState("idle");
      };
      rec.current = r; r.start(); setSecs(0); setState("recording");
      timer.current = setInterval(() => setSecs((s) => { if (s + 1 >= MAX_S) r.stop(); return s + 1; }), 1000);
    } catch { setState("error"); }
  };
  const play = async () => {
    const b = await getCallerVoice();
    if (!b) return;
    player.current?.pause();
    player.current = new Audio(URL.createObjectURL(b));
    void player.current.play();
  };

  if (state === "unsupported") return <p className="text-sm text-muted">{t("unsupported")}</p>;
  return (
    <div className="rounded-2xl border border-line bg-surface-2 p-3">
      <p className="font-semibold">{t("title")}</p>
      <p className="text-sm text-muted">{t("hint", { s: String(MAX_S) })}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {state === "recording" ? (
          <Button variant="alert" onClick={() => rec.current?.stop()}><span aria-hidden className="h-3 w-3 rounded-sm bg-white" />{t("stop", { s: String(secs) })}</Button>
        ) : (
          <Button variant="secondary" onClick={start}><Icon name="mic" className="h-5 w-5" />{has ? t("again") : t("record")}</Button>
        )}
        {has && state !== "recording" && <>
          <Button variant="secondary" onClick={play}>{t("play")}</Button>
          <Button variant="ghost" onClick={async () => { await deleteCallerVoice(); setHas(false); }}>{t("delete")}</Button>
        </>}
      </div>
      <p role="status" className="mt-2 text-sm">{state === "error" ? t("error") : state === "recording" ? t("recording") : has ? t("saved") : t("none")}</p>
    </div>
  );
}
