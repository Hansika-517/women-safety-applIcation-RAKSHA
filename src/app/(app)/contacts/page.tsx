"use client";
// Trusted contacts (F3). Up to five, with priority, relationship, language, tier and channels. A contact
// must accept the invitation before they can receive alerts. "Send test alert" is labelled TEST everywhere.
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations, useFormatter } from "next-intl";
import { PageTitle, PageHeader, Banner, Button, EmptyState, Loading, ErrorState } from "@/components/ui/basic";
import { ContactItem, type Contact } from "@/components/ui/contacts";
import { BottomSheet, ConfirmDialog } from "@/components/ui/dialogs";
import { Select, TextField } from "@/components/ui/forms";
import { useAsync } from "@/lib/hooks";
import { supabase, rpc, pokeDispatcher, RakshaError } from "@/lib/supabase";
import { inviteUrl, normalisePhone, smsHref, telHref } from "@/lib/contacts";

interface Channel { contact_id: string; channel: string; health: string; last_ok_at: string | null }
interface TestRow { channel: string; status: string; created_at: string; accepted_at: string | null; delivered_at: string | null; last_error: string | null }

function ContactsInner() {
  const t = useTranslations("contacts");
  const f = useFormatter();
  const params = useSearchParams();
  const router = useRouter();
  const list = useAsync(async () => {
    const sb = supabase();
    const [c, ch] = await Promise.all([
      sb.from("trusted_contacts").select("*").neq("status", "removed").order("priority"),
      sb.from("contact_channels").select("*"),
    ]);
    if (c.error) throw c.error;
    const contacts = c.data as Contact[];
    // Cache verified numbers on this device for the offline sms: fallback (never sent anywhere).
    localStorage.setItem("raksha.contactNumbers", JSON.stringify(contacts.filter((x) => x.status === "verified" && x.phone_e164).map((x) => x.phone_e164)));
    return { contacts, channels: (ch.data ?? []) as Channel[] };
  });
  const [adding, setAdding] = useState(params.get("add") === "1");
  const [editing, setEditing] = useState<Contact | null>(null);
  const [invite, setInvite] = useState<{ name: string; phone: string | null; token: string } | null>(null);
  const [removing, setRemoving] = useState<Contact | null>(null);
  const [test, setTest] = useState<{ c: Contact; rows: TestRow[]; msg?: string } | null>(null);

  const contacts = list.data?.contacts ?? [];
  const full = contacts.length >= 5;

  const sendTest = async (c: Contact) => {
    try {
      const r = await rpc<{ ok: boolean; reason?: string }>("contact_test", { p_contact: c.id });
      pokeDispatcher();
      setTest({ c, rows: [], msg: r.ok ? undefined : t(`testFail.${r.reason ?? "error"}`) });
      if (r.ok) setTimeout(async () => setTest({ c, rows: await rpc<TestRow[]>("contact_test_status", { p_contact: c.id }) }), 4000);
    } catch { setTest({ c, rows: [], msg: t("testFail.error") }); }
  };
  const reinvite = async (c: Contact) => {
    const r = await rpc<{ invite_token: string }>("contact_reinvite", { p_contact: c.id });
    setInvite({ name: c.name, phone: c.phone_e164, token: r.invite_token });
  };

  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} lead={t("lead")} action={!full && <Button onClick={() => setAdding(true)}>{t("add")}</Button>} />
      {params.get("from") === "onboarding" && <Button variant="secondary" onClick={() => router.push("/onboarding")}>{t("backToOnboarding")}</Button>}
      {list.loading ? <Loading /> : list.error ? <ErrorState onRetry={list.reload} /> : contacts.length === 0 ? (
        <EmptyState title={t("emptyTitle")} body={t("emptyBody")} action={<Button onClick={() => setAdding(true)}>{t("add")}</Button>} />
      ) : (
        <ul className="flex flex-col gap-3">
          {contacts.map((c) => {
            const chans = list.data!.channels.filter((x) => x.contact_id === c.id);
            return (
              <ContactItem key={c.id} c={c}
                channels={c.status === "verified" ? (
                  chans.length === 0 ? <p className="font-semibold text-alert-text">{t("noChannel")}</p> :
                  <ul className="flex flex-wrap gap-2">{chans.map((x) => (
                    <li key={x.channel} className={`rounded-full border-2 px-2 text-xs font-semibold ${x.health === "failing" ? "border-alert text-alert-text" : x.health === "ok" ? "border-teal text-teal" : "border-line"}`}>
                      {t(`channel.${x.channel}`)} · {t(`health.${x.health}`)}</li>))}</ul>
                ) : c.status === "pending" ? <p>{t("pendingHelp")}</p> : c.status === "declined" ? <p>{t("declinedHelp")}</p> : null}
                actions={<>
                  {c.phone_e164 && <a href={telHref(c.phone_e164)} className="inline-flex min-h-12 items-center rounded-xl bg-ink px-4 font-semibold text-on-ink">{t("call")}</a>}
                  {c.status === "verified" && <Button variant="secondary" onClick={() => sendTest(c)}>{t("test")}</Button>}
                  {c.status !== "verified" && <Button variant="secondary" onClick={() => reinvite(c)}>{t("resendInvite")}</Button>}
                  {c.status === "verified" && <Button variant="ghost" onClick={() => reinvite(c)}>{t("channelsLink")}</Button>}
                  <Button variant="ghost" onClick={() => setEditing(c)}>{t("edit")}</Button>
                  <Button variant="ghost" onClick={() => setRemoving(c)}>{t("remove")}</Button>
                </>} />
            );
          })}
        </ul>
      )}
      {full && <Banner tone="info">{t("max")}</Banner>}
      <Banner tone="info" title={t("howTitle")}>{t("howBody")}</Banner>

      <ContactForm open={adding || !!editing} contact={editing} count={contacts.length}
        onClose={() => { setAdding(false); setEditing(null); }}
        onSaved={(inv) => { setAdding(false); setEditing(null); list.reload(); if (inv) setInvite(inv); }} />

      <BottomSheet open={!!invite} onOpenChange={(o) => !o && setInvite(null)} title={t("inviteTitle", { name: invite?.name ?? "" })}>
        {invite && <InviteShare invite={invite} />}
      </BottomSheet>

      <BottomSheet open={!!test} onOpenChange={(o) => !o && setTest(null)} title={t("testTitle", { name: test?.c.name ?? "" })}>
        {test?.msg ? <Banner tone="warn">{test.msg}</Banner> : (
          <div className="flex flex-col gap-2" aria-live="polite">
            <p>{t("testSent")}</p>
            {test?.rows.length ? (
              <ul className="flex flex-col gap-1 text-sm">{test.rows.map((r, i) => (
                <li key={i}>{t(`channel.${r.channel}`)}: <span className="font-semibold">{t(`testStatus.${r.status}`)}</span> · {f.dateTime(new Date(r.created_at), { timeStyle: "short" })}{r.last_error ? ` (${r.last_error})` : ""}</li>
              ))}</ul>
            ) : <Loading />}
            <Button variant="secondary" onClick={async () => test && setTest({ ...test, rows: await rpc<TestRow[]>("contact_test_status", { p_contact: test.c.id }) })}>{t("refresh")}</Button>
          </div>
        )}
      </BottomSheet>

      <ConfirmDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)} title={t("removeTitle", { name: removing?.name ?? "" })}
        body={t("removeBody")} confirmLabel={t("remove")} tone="alert"
        onConfirm={async () => { if (removing) await supabase().from("trusted_contacts").delete().eq("id", removing.id); setRemoving(null); list.reload(); }} />
    </div>
  );
}

function InviteShare({ invite }: { invite: { name: string; phone: string | null; token: string } }) {
  const t = useTranslations("contacts");
  const url = inviteUrl(invite.token);
  const text = t("inviteMessage", { url });
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== "undefined" && !!navigator.share;
  return (
    <div className="flex flex-col gap-3">
      <p>{t("inviteBody", { name: invite.name })}</p>
      <p className="break-all rounded-lg bg-surface-2 p-2 text-sm">{url}</p>
      {canShare && <Button onClick={() => navigator.share({ title: "RAKSHA", text }).catch(() => undefined)}>{t("shareInvite")}</Button>}
      {invite.phone && <a href={smsHref([invite.phone], text)} className="inline-flex min-h-12 items-center justify-center rounded-xl border-2 border-ink font-semibold">{t("smsInvite")}</a>}
      <Button variant="secondary" onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true); }}>{copied ? t("copied") : t("copy")}</Button>
      <p className="text-sm text-muted">{t("inviteNote")}</p>
    </div>
  );
}

function ContactForm({ open, contact, count, onClose, onSaved }: { open: boolean; contact: Contact | null; count: number; onClose: () => void; onSaved: (inv?: { name: string; phone: string | null; token: string }) => void }) {
  const t = useTranslations("contacts");
  const [name, setName] = useState(""); const [rel, setRel] = useState(""); const [phone, setPhone] = useState(""); const [email, setEmail] = useState("");
  const [lang, setLang] = useState<"en" | "kn" | "hi">("en"); const [prio, setPrio] = useState(1); const [tier, setTier] = useState<"immediate" | "escalation">("immediate");
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => {
    setErr(null);
    if (contact) { setName(contact.name); setRel(contact.relationship ?? ""); setPhone(contact.phone_e164 ?? ""); setEmail(contact.email ?? ""); setLang(contact.language); setPrio(contact.priority); setTier(contact.tier); }
    else { setName(""); setRel(""); setPhone(""); setEmail(""); setLang("en"); setPrio(Math.min(5, count + 1)); setTier("immediate"); }
  }, [contact, open, count]);
  const save = async () => {
    const ph = phone.trim() ? normalisePhone(phone) : null;
    if (phone.trim() && !ph) return setErr(t("phoneInvalid"));
    setBusy(true); setErr(null);
    try {
      if (contact) {
        const { error } = await supabase().from("trusted_contacts").update({ name: name.trim(), relationship: rel || null, phone_e164: ph, email: email.trim() || null, language: lang, priority: prio, tier }).eq("id", contact.id);
        if (error) throw error;
        onSaved();
      } else {
        const r = await rpc<{ contact_id: string; invite_token: string }>("contact_create", { p_name: name.trim(), p_relationship: rel, p_language: lang, p_priority: prio, p_tier: tier, p_phone: ph ?? "", p_email: email.trim() });
        onSaved({ name: name.trim(), phone: ph, token: r.invite_token });
      }
    } catch (e) { setErr(e instanceof RakshaError && e.code === "RAKSHA_MAX_CONTACTS" ? t("max") : t("saveFailed")); }
    setBusy(false);
  };
  return (
    <BottomSheet open={open} onOpenChange={(o) => !o && onClose()} title={contact ? t("editTitle") : t("addTitle")}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <TextField label={t("name")} required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        <TextField label={t("relationship")} maxLength={40} value={rel} onChange={(e) => setRel(e.target.value)} />
        <TextField label={t("phone")} hint={t("phoneHint")} type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <TextField label={t("email")} hint={t("emailHint")} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Select label={t("language")} hint={t("languageHint")} value={lang} onChange={(e) => setLang(e.target.value as "en")} options={[{ value: "en", label: "English" }, { value: "kn", label: "ಕನ್ನಡ" }, { value: "hi", label: "हिन्दी" }]} />
        <Select label={t("priority")} value={String(prio)} onChange={(e) => setPrio(Number(e.target.value))} options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: String(n) }))} />
        <Select label={t("tierLabel")} hint={t("tierHint")} value={tier} onChange={(e) => setTier(e.target.value as "immediate")} options={[{ value: "immediate", label: t("tier.immediate") }, { value: "escalation", label: t("tier.escalation") }]} />
        {err && <p role="alert" className="font-semibold text-alert-text">{err}</p>}
        <Button type="submit" disabled={busy || !name.trim()}>{contact ? t("save") : t("createInvite")}</Button>
      </form>
    </BottomSheet>
  );
}

export default function ContactsPage() { return <Suspense><ContactsInner /></Suspense>; }
