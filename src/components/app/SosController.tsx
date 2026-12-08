"use client";
// One SOS flow for every entry point (Home button, persistent SOS control, voice, drill, app shortcut).
// countdown (device only) -> sending -> active (server confirmed) | NOT SENT YET (stored, retried).
import { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { sosReducer, secondsLeft, type SosState } from "@/lib/sos-machine";
import { newKey, startSos, retryPending } from "@/lib/incident";
import { getPending, clearPending } from "@/lib/outbox";
import { useAuth } from "@/components/providers/Auth";
import { useNow, useOnline } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { smsHref } from "@/lib/contacts";
import { osmLink } from "@/lib/geo";
import { lastKnown, getFix } from "@/lib/location";
import { Call112 } from "@/components/ui/sos";

type Source = "button" | "voice" | "drill";
const Ctx = createContext<{ trigger: (s: Source) => void; state: SosState }>({ trigger: () => undefined, state: { s: "idle" } });
export const useSos = () => useContext(Ctx);

export function SosProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(sosReducer, { s: "idle" } as SosState);
  const { prefs, session } = useAuth();
  const router = useRouter();
  const online = useOnline();
  const sendingRef = useRef(false);

  const trigger = useCallback((source: Source) => {
    // Warm up GPS now; the alert never waits for it.
    getFix(8000).catch(() => undefined);
    dispatch({ t: "trigger", key: newKey(), now: Date.now(), countdownS: prefs?.countdown_s ?? 5, source });
  }, [prefs?.countdown_s]);

  // Countdown ticks.
  useEffect(() => {
    if (state.s !== "countdown") return;
    const id = setInterval(() => dispatch({ t: "tick", now: Date.now() }), 200);
    return () => clearInterval(id);
  }, [state.s]);

  // Sending.
  useEffect(() => {
    if (state.s !== "sending" || sendingRef.current) return;
    sendingRef.current = true;
    startSos(state.key, state.source).then((r) => {
      sendingRef.current = false;
      if (r.ok) { dispatch({ t: "sent", incidentId: r.incidentId }); router.push(window.location.pathname.startsWith("/discreet") ? `/discreet?i=${r.incidentId}` : `/sos/${r.incidentId}`); }
      else dispatch({ t: "failed", reason: r.reason });
    });
  }, [state, router]);

  // Retry a stored SOS when the connection returns or the app restarts.
  useEffect(() => {
    if (!online || !session) return;
    getPending().then(async (p) => {
      if (!p) return;
      if (state.s === "not_sent") { dispatch({ t: "retry" }); return; }
      if (state.s === "idle") {
        const r = await retryPending();
        if (r?.ok) router.push(`/sos/${r.incidentId}`);
      }
    });
  }, [online, session, state.s, router]);

  return (
    <Ctx.Provider value={{ trigger, state }}>
      {children}
      {(state.s === "countdown" || state.s === "sending") && (
        <CountdownOverlay state={state} discreet={!!prefs?.discreet_default} onCancel={() => dispatch({ t: "cancel" })} />
      )}
      {state.s === "not_sent" && <NotSentOverlay reason={state.reason} onRetry={() => dispatch({ t: "retry" })}
        onDiscard={async () => { await clearPending(); dispatch({ t: "reset" }); }} />}
    </Ctx.Provider>
  );
}

function CountdownOverlay({ state, discreet, onCancel }: { state: SosState; discreet: boolean; onCancel: () => void }) {
  const t = useTranslations("sos");
  const now = useNow(200);
  const left = secondsLeft(state, now);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { cancelRef.current?.focus(); }, []);
  useEffect(() => { if (left > 0 && !discreet) navigator.vibrate?.(80); }, [left, discreet]);
  if (discreet) {
    // Neutral screen: no branding, no sound, no red.
    return (
      <div role="dialog" aria-modal="true" aria-label={t("discreetAria")} className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-6 bg-[#f4f4f4] p-6 text-[#333]">
        <p className="text-lg">{state.s === "sending" ? t("discreetSending") : t("discreetCountdown", { n: left })}</p>
        {state.s === "countdown" && <button ref={cancelRef} type="button" onClick={onCancel} className="min-h-14 w-full max-w-xs rounded-lg border border-[#999] bg-white text-lg">{t("discreetCancel")}</button>}
      </div>
    );
  }
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="sos-cd-title" className="fixed inset-0 z-[60] flex flex-col items-center justify-between bg-alert p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-on-alert">
      <div className="mt-8 text-center">
        <h2 id="sos-cd-title" className="font-display text-2xl font-semibold">{state.s === "sending" ? t("sending") : t("countdownTitle")}</h2>
        {state.s === "countdown" && <p aria-live="assertive" className="font-display text-[7rem] font-bold leading-none">{left}</p>}
        <p className="mx-auto mt-2 max-w-xs">{state.s === "sending" ? t("sendingBody") : t("countdownBody")}</p>
      </div>
      <div className="flex w-full max-w-sm flex-col gap-3">
        {state.s === "countdown" && (
          <button ref={cancelRef} type="button" onClick={onCancel} className="min-h-20 w-full rounded-2xl bg-white text-2xl font-bold text-[#1F1B3A]">{t("cancel")}</button>
        )}
        <a href="tel:112" className="flex min-h-14 w-full items-center justify-center rounded-2xl border-2 border-white text-lg font-bold">{t("call112")}</a>
      </div>
    </div>
  );
}

function NotSentOverlay({ reason, onRetry, onDiscard }: { reason: "offline" | "server" | "auth"; onRetry: () => void; onDiscard: () => void }) {
  const t = useTranslations("sos");
  const { profile } = useAuth();
  const [numbers, setNumbers] = useState<string[]>([]);
  useEffect(() => {
    // Contacts' phone numbers come from the last loaded copy if offline.
    try {
      const cached = JSON.parse(localStorage.getItem("raksha.contactNumbers") ?? "[]");
      if (Array.isArray(cached)) setNumbers(cached);
    } catch { /* ignore */ }
    supabase().from("trusted_contacts").select("phone_e164,status").eq("status", "verified")
      .then(({ data }) => { if (data) setNumbers(data.map((d) => d.phone_e164).filter(Boolean) as string[]); }, () => undefined);
  }, []);
  const fix = lastKnown();
  const body = t("smsBody", { name: profile?.display_name ?? "", time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) })
    + (fix ? ` ${osmLink(fix.lat, fix.lng)}` : ` ${t("smsNoLocation")}`);
  const [opened, setOpened] = useState(false);
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="not-sent-title" className="fixed inset-0 z-[60] overflow-y-auto bg-paper p-5 text-ink">
      <div className="mx-auto flex max-w-md flex-col gap-4">
        <div className="rounded-2xl border-4 border-alert bg-alert-soft p-4">
          <h2 id="not-sent-title" className="font-display text-3xl font-bold text-alert-text">{t("notSent")}</h2>
          <p className="mt-1">{t(`notSentReason.${reason}`)}</p>
          <p className="mt-1 text-sm">{t("notSentStored")}</p>
        </div>
        <Call112 className="min-h-16 text-xl" />
        {numbers.length > 0 ? (
          <a href={smsHref(numbers, body)} onClick={() => setOpened(true)} className="flex min-h-14 items-center justify-center rounded-xl bg-ink px-4 text-lg font-semibold text-on-ink">{t("smsFallback")}</a>
        ) : <p className="text-sm text-muted">{t("smsNoNumbers")}</p>}
        {opened && <p role="status" className="text-sm">{t("smsOpened")}</p>}
        <button type="button" onClick={onRetry} className="min-h-12 rounded-xl border-2 border-ink font-semibold">{t("retryNow")}</button>
        <button type="button" onClick={onDiscard} className="min-h-12 font-semibold underline underline-offset-4">{t("discard")}</button>
      </div>
    </div>
  );
}
