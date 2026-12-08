"use client";
// Onboarding: language, consent and 18+ (required), profile, PIN, contacts, permissions with reasons, drill.
// Every step except consent can be skipped. The path line shows progress.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { PublicShell, LanguageSwitch } from "@/components/app/Shells";
import { Banner, Button, PageTitle } from "@/components/ui/basic";
import { StatusPath } from "@/components/ui/status";
import { Checkbox, TextField } from "@/components/ui/forms";
import { useAuth } from "@/components/providers/Auth";
import { useLang } from "@/components/providers/I18n";
import { supabase } from "@/lib/supabase";
import { normalisePhone } from "@/lib/contacts";
import { getFix } from "@/lib/location";
import { PinSetup } from "@/components/app/PinSetup";
import { pushSupported, subscribePush } from "@/lib/push";

const STEPS = ["language", "consent", "profile", "pin", "contacts", "permissions", "done"] as const;
type Step = (typeof STEPS)[number];

export default function Onboarding() {
  const t = useTranslations("onboarding");
  const router = useRouter();
  const { session, profile, ready, refresh } = useAuth();
  const { lang } = useLang();
  const [step, setStep] = useState<Step>("language");
  const [age, setAge] = useState(false);
  const [consent, setConsent] = useState(false);
  const [locConsent, setLocConsent] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [loc, setLoc] = useState<"idle" | "ok" | "denied">("idle");
  const [notif, setNotif] = useState<"idle" | "ok" | "denied" | "unsupported">("idle");

  useEffect(() => { if (ready && !session) router.replace("/sign-in?next=/onboarding"); }, [ready, session, router]);
  useEffect(() => { if (profile) { setName(profile.display_name); setPhone(profile.phone_e164 ?? ""); } }, [profile]);
  if (!session) return null;
  const uid = session.user.id;
  const idx = STEPS.indexOf(step);
  const go = (s: Step) => { setErr(null); setStep(s); window.scrollTo(0, 0); };

  const saveConsent = async () => {
    const sb = supabase();
    const rows = [{ user_id: uid, purpose: "core_service", version: "2026-12-v1" }];
    if (locConsent) rows.push({ user_id: uid, purpose: "location_during_sessions", version: "2026-12-v1" });
    const c = await sb.from("consents").insert(rows);
    const p = await sb.from("profiles").update({ age_confirmed_18: true, language: lang }).eq("user_id", uid);
    if (c.error || p.error) { setErr(t("saveFailed")); return; }
    go("profile");
  };
  const saveProfile = async () => {
    const ph = phone.trim() ? normalisePhone(phone) : null;
    if (phone.trim() && !ph) { setErr(t("phoneInvalid")); return; }
    const { error } = await supabase().from("profiles").update({ display_name: name.trim().slice(0, 60), phone_e164: ph }).eq("user_id", uid);
    if (error) { setErr(t("saveFailed")); return; }
    go("pin");
  };
  const finish = async () => {
    await supabase().from("profiles").update({ onboarded_at: new Date().toISOString(), language: lang }).eq("user_id", uid);
    await refresh();
    router.replace("/home");
  };

  return (
    <PublicShell>
      <PageTitle title={t("title")} />
      <div className="mx-auto flex max-w-lg flex-col gap-5">
        <StatusPath steps={STEPS.map((s) => ({ id: s, label: t(`step.${s}`) }))} current={idx} />
        {step === "language" && (
          <section className="flex flex-col gap-4">
            <h1 className="font-display text-2xl font-semibold">{t("languageTitle")}</h1>
            <LanguageSwitch />
            <p className="text-sm text-muted">{t("languageNote")}</p>
            <Button onClick={() => go("consent")}>{t("continue")}</Button>
          </section>
        )}
        {step === "consent" && (
          <section className="flex flex-col gap-4">
            <h1 className="font-display text-2xl font-semibold">{t("consentTitle")}</h1>
            <Banner tone="info">{t("consentSummary")}</Banner>
            <ul className="list-disc space-y-1 pl-5 text-[0.95rem]">{["c1", "c2", "c3", "c4", "c5"].map((k) => <li key={k}>{t(`consent.${k}`)}</li>)}</ul>
            <Checkbox label={t("age")} checked={age} onChange={(e) => setAge(e.target.checked)} />
            <Checkbox label={t("consentCore")} hint={<Link className="underline" href="/privacy" target="_blank">{t("readPrivacy")}</Link>} checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <Checkbox label={t("consentLocation")} hint={t("consentLocationHint")} checked={locConsent} onChange={(e) => setLocConsent(e.target.checked)} />
            <Button onClick={saveConsent} disabled={!age || !consent}>{t("agree")}</Button>
            <p className="text-sm text-muted">{t("consentRequired")}</p>
          </section>
        )}
        {step === "profile" && (
          <section className="flex flex-col gap-4">
            <h1 className="font-display text-2xl font-semibold">{t("profileTitle")}</h1>
            <TextField label={t("name")} hint={t("nameHint")} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
            <TextField label={t("phone")} hint={t("phoneHint")} type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <div className="flex gap-2"><Button onClick={saveProfile} disabled={!name.trim()}>{t("continue")}</Button></div>
          </section>
        )}
        {step === "pin" && (
          <section className="flex flex-col gap-4">
            <h1 className="font-display text-2xl font-semibold">{t("pinTitle")}</h1>
            <p>{t("pinBody")}</p>
            <PinSetup onDone={() => go("contacts")} />
            <Button variant="ghost" onClick={() => go("contacts")}>{t("skip")}</Button>
          </section>
        )}
        {step === "contacts" && (
          <section className="flex flex-col gap-4">
            <h1 className="font-display text-2xl font-semibold">{t("contactsTitle")}</h1>
            <p>{t("contactsBody")}</p>
            <Link href="/contacts?add=1&from=onboarding" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-ink px-5 font-semibold text-on-ink">{t("addContact")}</Link>
            <Button variant="secondary" onClick={() => go("permissions")}>{t("continue")}</Button>
          </section>
        )}
        {step === "permissions" && (
          <section className="flex flex-col gap-4">
            <h1 className="font-display text-2xl font-semibold">{t("permTitle")}</h1>
            <div className="rounded-xl border border-line p-3">
              <p className="font-semibold">{t("permLocation")}</p><p className="text-sm">{t("permLocationWhy")}</p>
              {loc === "ok" ? <p className="mt-2 font-semibold text-teal">{t("granted")}</p> : loc === "denied" ? <p className="mt-2 font-semibold text-alert-text">{t("deniedHelp")}</p> :
                <Button className="mt-2" variant="secondary" onClick={() => getFix(10000).then(() => setLoc("ok"), (e) => setLoc(e === "denied" ? "denied" : "idle"))}>{t("allow")}</Button>}
            </div>
            <div className="rounded-xl border border-line p-3">
              <p className="font-semibold">{t("permNotif")}</p><p className="text-sm">{t("permNotifWhy")}</p>
              {notif === "ok" ? <p className="mt-2 font-semibold text-teal">{t("granted")}</p> : notif === "unsupported" ? <p className="mt-2 text-sm">{t("notifUnsupported")}</p> : notif === "denied" ? <p className="mt-2 font-semibold text-alert-text">{t("deniedHelp")}</p> :
                <Button className="mt-2" variant="secondary" onClick={async () => {
                  if (!pushSupported()) { setNotif("unsupported"); return; }
                  const s = await subscribePush().catch(() => null);
                  if (!s?.keys) { setNotif("denied"); return; }
                  const { error } = await supabase().from("push_subscriptions").upsert({ user_id: uid, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, ua_summary: navigator.userAgent.slice(0, 80) }, { onConflict: "endpoint" });
                  setNotif(error ? "denied" : "ok");
                }}>{t("allow")}</Button>}
            </div>
            <Button onClick={() => go("done")}>{t("continue")}</Button>
          </section>
        )}
        {step === "done" && (
          <section className="flex flex-col gap-4">
            <h1 className="font-display text-2xl font-semibold">{t("doneTitle")}</h1>
            <p>{t("doneBody")}</p>
            <Banner tone="info" title={t("drillTitle")}>{t("drillBody")}</Banner>
            <Button onClick={finish}>{t("finish")}</Button>
          </section>
        )}
        {err && <p role="alert" className="font-semibold text-alert-text">{err}</p>}
        <p className="text-xs text-muted">{t("pwaNote")}</p>
      </div>
    </PublicShell>
  );
}
