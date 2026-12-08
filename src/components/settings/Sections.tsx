"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations, useFormatter } from "next-intl";
import { Button, Card, Banner, Loading } from "@/components/ui/basic";
import { TextField, Select, Switch, RadioCards } from "@/components/ui/forms";
import { ConfirmDialog } from "@/components/ui/dialogs";
import { PinSetup } from "@/components/app/PinSetup";
import { LANGS, useLang, type Lang } from "@/components/providers/I18n";
import { useAuth, type Prefs } from "@/components/providers/Auth";
import { useAsync, usePoll } from "@/lib/hooks";
import { rpc, supabase } from "@/lib/supabase";
import { normalisePhone } from "@/lib/contacts";
import { pushSupported, subscribePush } from "@/lib/push";
import { forgetLocation } from "@/lib/location";
import type { Viewer } from "@/components/app/SharingBanner";

export function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-20">
      <Card className="flex flex-col gap-3">
        <h2 id={`${id}-h`} className="font-display text-xl font-semibold">{title}</h2>
        {children}
      </Card>
    </section>
  );
}

function usePrefs() {
  const { prefs, session, refresh } = useAuth();
  const [err, setErr] = useState(false);
  const set = async (patch: Partial<Prefs>) => {
    if (!session) return;
    setErr(false);
    const { error } = await supabase().from("preferences").update(patch).eq("user_id", session.user.id);
    if (error) setErr(true);
    await refresh();
  };
  return { prefs, set, err };
}

export function ProfileSection() {
  const t = useTranslations("settings");
  const { profile, session, refresh } = useAuth();
  const [name, setName] = useState(profile?.display_name ?? "");
  const [phone, setPhone] = useState(profile?.phone_e164 ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setErr(null); setMsg(null);
    const p = phone.trim() ? normalisePhone(phone) : null;
    if (phone.trim() && !p) { setErr(t("phoneInvalid")); return; }
    const { error } = await supabase().from("profiles").update({ display_name: name.trim().slice(0, 60), phone_e164: p }).eq("user_id", session!.user.id);
    if (error) setErr(t("saveFailed")); else { setMsg(t("saved")); refresh(); }
  };
  return (
    <Section id="profile" title={t("profile")}>
      <TextField label={t("displayName")} hint={t("displayNameHint")} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      <TextField label={t("phone")} hint={t("phoneHint")} type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} error={err} />
      <p className="text-sm text-muted">{t("email", { email: session?.user.email ?? "" })}</p>
      <Button variant="secondary" onClick={save} disabled={!name.trim()}>{t("save")}</Button>
      {msg && <p role="status" className="font-semibold text-safe-text">{msg}</p>}
    </Section>
  );
}

export function LanguageSection() {
  const t = useTranslations("settings");
  const { lang, setLang } = useLang();
  const { session } = useAuth();
  const [theme, setTheme] = useState<string>(() => (typeof window === "undefined" ? "system" : localStorage.getItem("raksha.theme") ?? "system"));
  const change = async (l: Lang) => {
    setLang(l);
    if (session) await supabase().from("profiles").update({ language: l }).eq("user_id", session.user.id);
  };
  const applyTheme = (v: string) => {
    setTheme(v);
    if (v === "system") localStorage.removeItem("raksha.theme"); else localStorage.setItem("raksha.theme", v);
    const dark = v === "system" ? window.matchMedia("(prefers-color-scheme: dark)").matches : v === "dark";
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  };
  return (
    <Section id="language" title={t("languageTheme")}>
      <Select label={t("language")} hint={t("languageHint")} value={lang} onChange={(e) => change(e.target.value as Lang)} options={LANGS.map((l) => ({ value: l.id, label: l.label }))} />
      <Select label={t("theme")} value={theme} onChange={(e) => applyTheme(e.target.value)} options={["system", "light", "dark"].map((v) => ({ value: v, label: t(`themes.${v}`) }))} />
    </Section>
  );
}

export function SosSection() {
  const t = useTranslations("settings");
  const { prefs, set, err } = usePrefs();
  if (!prefs) return <Loading />;
  return (
    <Section id="sos" title={t("sosTitle")}>
      <RadioCards legend={t("triggerStyle")} value={prefs.trigger_style} onChange={(v) => set({ trigger_style: v })}
        options={[{ value: "tap", label: t("tap"), hint: t("tapHint") }, { value: "hold", label: t("hold"), hint: t("holdHint") }]} />
      <Select label={t("countdown")} hint={t("countdownHint")} value={String(prefs.countdown_s)} onChange={(e) => set({ countdown_s: Number(e.target.value) })}
        options={[3, 5, 7, 10].map((s) => ({ value: String(s), label: t("seconds", { n: s }) }))} />
      <Select label={t("ackTimeout")} hint={t("ackTimeoutHint")} value={String(prefs.ack_timeout_s)} onChange={(e) => set({ ack_timeout_s: Number(e.target.value) })}
        options={[60, 120, 180, 300, 600].map((s) => ({ value: String(s), label: t("minutesN", { n: s / 60 }) }))} />
      <Switch label={t("discreet")} hint={t("discreetHint")} isSelected={prefs.discreet_default} onChange={(v) => set({ discreet_default: v })} />
      <Switch label={t("voice")} hint={t("voiceHint")} isSelected={prefs.voice_enabled} onChange={(v) => set({ voice_enabled: v })} />
      {err && <p role="alert" className="font-semibold text-alert-text">{t("saveFailed")}</p>}
    </Section>
  );
}

export function AccessibilitySection() {
  const t = useTranslations("settings");
  const { prefs, set } = usePrefs();
  if (!prefs) return null;
  return (
    <Section id="accessibility" title={t("accessibility")}>
      <Switch label={t("a11yMode")} hint={t("a11yModeHint")} isSelected={prefs.accessibility_mode} onChange={(v) => set({ accessibility_mode: v })} />
      <Switch label={t("contrast")} isSelected={prefs.high_contrast} onChange={(v) => set({ high_contrast: v })} />
      <Switch label={t("motion")} isSelected={prefs.reduced_motion} onChange={(v) => set({ reduced_motion: v })} />
    </Section>
  );
}

export function PinSection() {
  const t = useTranslations("settings");
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <Section id="pin" title={t("pinTitle")}>
      <p>{t("pinBody")}</p>
      {done && <p role="status" className="font-semibold text-safe-text">{t("pinSaved")}</p>}
      {open ? <PinSetup onDone={() => { setOpen(false); setDone(true); }} /> : <Button variant="secondary" onClick={() => setOpen(true)}>{t("pinChange")}</Button>}
    </Section>
  );
}

export function NotificationsSection() {
  const t = useTranslations("settings");
  const { session } = useAuth();
  const subs = useAsync(async () => (await supabase().from("push_subscriptions").select("id,created_at,ua_summary").is("contact_id", null)).data ?? []);
  const [msg, setMsg] = useState<string | null>(null);
  const enable = async () => {
    setMsg(null);
    const s = await subscribePush().catch(() => null);
    if (!s?.endpoint || !s.keys) { setMsg(t("pushDenied")); return; }
    const { error } = await supabase().from("push_subscriptions").upsert({ user_id: session!.user.id, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, ua_summary: navigator.userAgent.slice(0, 80) }, { onConflict: "endpoint" });
    setMsg(error ? t("saveFailed") : t("pushOn")); subs.reload();
  };
  const remove = async (id: string) => { await supabase().from("push_subscriptions").delete().eq("id", id); subs.reload(); };
  return (
    <Section id="notifications" title={t("notifications")}>
      <p>{t("notificationsBody")}</p>
      {!pushSupported() ? <Banner tone="warn">{t("pushUnsupported")}</Banner> : <Button variant="secondary" onClick={enable}>{t("pushEnable")}</Button>}
      {msg && <p role="status" className="font-semibold">{msg}</p>}
      <ul className="flex flex-col gap-1 text-sm">
        {(subs.data ?? []).map((s) => <li key={s.id} className="flex items-center justify-between gap-2"><span className="truncate">{s.ua_summary ?? t("thisDevice")}</span><Button variant="ghost" onClick={() => remove(s.id)}>{t("remove")}</Button></li>)}
      </ul>
    </Section>
  );
}

export function ViewersSection() {
  const t = useTranslations("settings");
  const f = useFormatter();
  const v = usePoll(() => rpc<Viewer[]>("my_viewers"), 15000);
  const revoke = async (id: string) => { await rpc("revoke_viewer", { p_token_id: id }); v.reload(); };
  return (
    <Section id="who-can-see-me" title={t("viewers")}>
      <p>{t("viewersBody")}</p>
      {!v.data?.length ? <p className="font-semibold">{t("noViewers")}</p> : (
        <ul className="flex flex-col gap-2">
          {v.data.map((x) => (
            <li key={x.token_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3">
              <div>
                <p className="font-semibold">{x.contact_name}</p>
                <p className="text-sm text-muted">{t(`purpose.${x.purpose}`)} · {t("since", { time: f.dateTime(new Date(x.since), { timeStyle: "short" }) })}{x.expires_at ? ` · ${t("until", { time: f.dateTime(new Date(x.expires_at), { timeStyle: "short" }) })}` : ""}{x.opened ? ` · ${t("opened")}` : ""}</p>
              </div>
              <Button variant="secondary" onClick={() => revoke(x.token_id)}>{t("revoke")}</Button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export function CampusSection() {
  const t = useTranslations("settings");
  const orgs = useAsync(() => rpc<{ org_id: string; name: string; kind: string; opted_in: boolean }[]>("my_orgs"));
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const join = async () => {
    const r = await rpc<{ ok: boolean; reason?: string; name?: string }>("org_join", { p_code: code });
    setMsg(r.ok ? t("joined", { name: r.name ?? "" }) : t("badCode")); if (r.ok) { setCode(""); orgs.reload(); }
  };
  const opt = async (id: string, v: boolean) => { await rpc("org_set_opt_in", { p_org: id, p_opt_in: v }); orgs.reload(); };
  return (
    <Section id="campus" title={t("campus")}>
      <p>{t("campusBody")}</p>
      {(orgs.data ?? []).map((o) => (
        <Switch key={o.org_id} label={t("campusOptIn", { name: o.name })} hint={t("campusOptInHint")} isSelected={o.opted_in} onChange={(v) => opt(o.org_id, v)} />
      ))}
      <div className="flex items-end gap-2">
        <div className="flex-1"><TextField label={t("joinCode")} value={code} maxLength={20} autoCapitalize="characters" onChange={(e) => setCode(e.target.value)} /></div>
        <Button variant="secondary" onClick={join} disabled={code.trim().length < 4}>{t("join")}</Button>
      </div>
      {msg && <p role="status" className="font-semibold">{msg}</p>}
    </Section>
  );
}

export function DataSection() {
  const t = useTranslations("settings");
  const router = useRouter();
  const { prefs, set } = usePrefs();
  const { signOut } = useAuth();
  const [confirm, setConfirm] = useState<null | "history" | "account">(null);
  const [typed, setTyped] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const exportData = async () => {
    const d = await rpc("export_my_data");
    const url = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = `raksha-export-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  const delHistory = async () => { await rpc("delete_my_location_history"); forgetLocation(); setConfirm(null); setMsg(t("historyDeleted")); };
  const delAccount = async () => {
    await rpc("delete_my_account", { p_confirm: "DELETE" });
    try { localStorage.clear(); sessionStorage.clear(); } catch { /* ignore */ }
    await signOut(); router.replace("/");
  };
  return (
    <Section id="data" title={t("data")}>
      {prefs && <Select label={t("retention")} hint={t("retentionHint")} value={String(prefs.retention_days)} onChange={(e) => set({ retention_days: Number(e.target.value) })}
        options={[1, 7, 30, 90].map((d) => ({ value: String(d), label: t("days", { n: d }) }))} />}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={exportData}>{t("export")}</Button>
        <Button variant="secondary" onClick={() => setConfirm("history")}>{t("deleteHistory")}</Button>
        <Button variant="ghost" onClick={() => signOut().then(() => router.replace("/"))}>{t("signOut")}</Button>
      </div>
      {msg && <p role="status" className="font-semibold text-safe-text">{msg}</p>}
      <div className="mt-2 border-t border-line pt-3">
        <h3 className="font-semibold text-alert-text">{t("deleteAccount")}</h3>
        <p className="text-sm">{t("deleteAccountBody")}</p>
        <TextField label={t("typeDelete")} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        <Button variant="alert" className="mt-2" disabled={typed !== "DELETE"} onClick={() => setConfirm("account")}>{t("deleteAccount")}</Button>
      </div>
      <ConfirmDialog open={confirm === "history"} onOpenChange={(o) => !o && setConfirm(null)} title={t("deleteHistory")} body={t("deleteHistoryBody")} confirmLabel={t("delete")} tone="alert" onConfirm={delHistory} />
      <ConfirmDialog open={confirm === "account"} onOpenChange={(o) => !o && setConfirm(null)} title={t("deleteAccount")} body={t("deleteAccountConfirm")} confirmLabel={t("delete")} tone="alert" onConfirm={delAccount} />
    </Section>
  );
}
