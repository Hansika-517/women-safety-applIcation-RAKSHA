"use client";
// Sends location for a share or journey session while the screen is open (wake lock where supported).
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { watch, keepAwake, batteryLevel, type GeoError } from "@/lib/location";
import { postLocation } from "@/lib/incident";
import { useOnline } from "@/lib/hooks";

export function LiveSender({ sessionId, onStopped }: { sessionId: string; onStopped?: () => void }) {
  const t = useTranslations("share");
  const online = useOnline();
  const [last, setLast] = useState<string | null>(null);
  const [err, setErr] = useState<GeoError | null>(null);
  const [awake, setAwake] = useState<boolean | null>(null);
  const sent = useRef(0);
  useEffect(() => {
    let release: (() => void) | null = null;
    keepAwake().then((r) => { release = r; setAwake(!!r); });
    const stop = watch(async (f) => {
      setErr(null);
      if (Date.now() - sent.current < 10000) return;
      sent.current = Date.now();
      try {
        const r = await postLocation(sessionId, f, await batteryLevel());
        if (r.stopped) onStopped?.(); else setLast(new Date().toLocaleTimeString());
      } catch { /* next fix retries */ }
    }, setErr);
    return () => { stop(); release?.(); };
  }, [sessionId, onStopped]);
  return (
    <div className="rounded-xl border-2 border-teal bg-teal-soft p-3 text-sm" aria-live="polite">
      <p className="font-semibold">{last ? t("lastSent", { time: last }) : t("waitingFix")}</p>
      {!online && <p className="font-semibold text-alert-text">{t("offlinePaused")}</p>}
      {err === "denied" && <p className="font-semibold text-alert-text">{t("geoDenied")}</p>}
      <p>{awake ? t("keepOpenAwake") : t("keepOpen")}</p>
    </div>
  );
}
