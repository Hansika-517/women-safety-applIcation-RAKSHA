"use client";
// Contact invitation (F3). Explains exactly what the contact may receive, then accept or decline. After
// accepting, the contact connects a Live channel: Telegram (press Start once) or Web Push in this browser.
import { useState } from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Lockup } from "@/components/brand/Logo";
import { LanguageSwitch } from "@/components/app/Shells";
import { PageTitle, Banner, Button, Loading, ErrorState } from "@/components/ui/basic";
import { useAsync } from "@/lib/hooks";
import { useLang } from "@/components/providers/I18n";
import { env, backendConfigured } from "@/lib/env";
import { pushSupported, subscribePush } from "@/lib/push";
import { withBase } from "@/lib/base-path";

interface Invite { valid: boolean; owner_name?: string; contact_name?: string; language?: "en" | "kn" | "hi"; status?: string; accepted?: boolean; has_push?: boolean; has_telegram?: boolean; telegram_bot?: string }

async function anonRpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${env.supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: "POST", headers: { apikey: env.supabaseAnonKey, Authorization: `Bearer ${env.supabaseAnonKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(args), cache: "no-store",
  });
  if (!res.ok) throw new Error(`http_${res.status}`);
  return res.json();
}

export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const t = useTranslations("invite");
  const { lang } = useLang();
  const inv = useAsync(() => anonRpc<Invite>("invite_get", { p_token: token }), [token]);
  const [busy, setBusy] = useState(false);
  const [pushState, setPushState] = useState<"idle" | "busy" | "ok" | "denied" | "unsupported" | "error">("idle");
  const [declined, setDeclined] = useState(false);
  const d = inv.data;
  const name = d?.owner_name || t("someone");
  const ios = typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = typeof window !== "undefined" && window.matchMedia?.("(display-mode: standalone)").matches;

  const respond = async (accept: boolean) => {
    setBusy(true);
    await anonRpc("invite_respond", { p_token: token, p_accept: accept, p_language: lang }).catch(() => undefined);
    setBusy(false);
    if (!accept) setDeclined(true);
    inv.reload();
  };
  const enablePush = async () => {
    if (!pushSupported() || !env.vapidPublicKey) { setPushState("unsupported"); return; }
    setPushState("busy");
    try {
      if ("serviceWorker" in navigator) await navigator.serviceWorker.register(withBase("/sw.js"), { scope: withBase("/") });
      const s = await subscribePush();
      if (!s?.keys) { setPushState("denied"); return; }
      const r = await anonRpc<{ ok: boolean }>("invite_register_push", { p_token: token, p_endpoint: s.endpoint, p_p256dh: s.keys.p256dh, p_auth: s.keys.auth });
      setPushState(r.ok ? "ok" : "error");
      inv.reload();
    } catch { setPushState("error"); }
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 p-4">
      <PageTitle title={t("title")} />
      <header className="flex items-center justify-between gap-2"><Lockup size={32} /><LanguageSwitch compact /></header>
      <main id="main" className="flex flex-col gap-4">
        {!backendConfigured() ? <Banner tone="warn">{t("unavailable")}</Banner> : inv.loading ? <Loading /> : inv.error ? <ErrorState onRetry={inv.reload} /> :
          !d?.valid || declined ? (
            <Banner tone="info" title={declined ? t("declinedTitle") : t("invalidTitle")}>{declined ? t("declinedBody") : t("invalidBody")}</Banner>
          ) : !d.accepted ? (
            <>
              <h1 className="font-display text-2xl font-semibold">{t("heading", { name })}</h1>
              <p>{t("intro", { name })}</p>
              <section className="rounded-xl border border-line bg-surface p-3">
                <h2 className="font-semibold">{t("receiveTitle")}</h2>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-[0.95rem]">{["r1", "r2", "r3", "r4", "r5"].map((k) => <li key={k}>{t(`receive.${k}`, { name })}</li>)}</ul>
              </section>
              <section className="rounded-xl border border-line bg-surface p-3">
                <h2 className="font-semibold">{t("expectTitle")}</h2>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-[0.95rem]">{["e1", "e2", "e3"].map((k) => <li key={k}>{t(`expect.${k}`)}</li>)}</ul>
              </section>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => respond(true)} disabled={busy}>{t("accept")}</Button>
                <Button variant="secondary" onClick={() => respond(false)} disabled={busy}>{t("decline")}</Button>
              </div>
            </>
          ) : (
            <>
              <Banner tone="safe" title={t("acceptedTitle")}>{t("acceptedBody", { name })}</Banner>
              <h2 className="font-display text-xl font-semibold">{t("connectTitle")}</h2>
              <p>{t("connectBody")}</p>
              <section className="rounded-xl border border-line bg-surface p-3">
                <h3 className="font-semibold">{t("telegramTitle")}</h3>
                {d.has_telegram ? <p className="font-semibold text-teal">{t("connected")}</p> : d.telegram_bot ? (
                  <>
                    <p className="text-sm">{t("telegramBody")}</p>
                    <a href={`https://t.me/${d.telegram_bot}?start=${token}`} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-12 items-center rounded-xl bg-ink px-4 font-semibold text-on-ink">{t("telegramOpen")}</a>
                  </>
                ) : <p className="text-sm text-muted">{t("telegramNotConfigured")}</p>}
              </section>
              <section className="rounded-xl border border-line bg-surface p-3">
                <h3 className="font-semibold">{t("pushTitle")}</h3>
                {d.has_push || pushState === "ok" ? <p className="font-semibold text-teal">{t("connected")}</p> : (
                  <>
                    <p className="text-sm">{t("pushBody")}</p>
                    {ios && !standalone && <p className="mt-1 text-sm font-semibold">{t("iosNote")}</p>}
                    <Button className="mt-2" variant="secondary" onClick={enablePush} disabled={pushState === "busy"}>{t("pushEnable")}</Button>
                    {pushState === "denied" && <p role="alert" className="mt-1 text-sm font-semibold text-alert-text">{t("pushDenied")}</p>}
                    {pushState === "unsupported" && <p role="alert" className="mt-1 text-sm">{t("pushUnsupported")}</p>}
                    {pushState === "error" && <p role="alert" className="mt-1 text-sm font-semibold text-alert-text">{t("pushError")}</p>}
                  </>
                )}
              </section>
              <p className="text-sm text-muted">{t("testNote", { name })}</p>
            </>
          )}
      </main>
      <p className="mt-auto pt-6 text-xs text-muted">{t("footer")}</p>
    </div>
  );
}
