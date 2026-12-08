"use client";
// Quick messages (M6c): a template or custom text to chosen contacts, optional location, honest per-contact status.
import { useState } from "react";
import { useTranslations } from "next-intl";
import { PageTitle, PageHeader, Button, Card, Banner } from "@/components/ui/basic";
import { TextArea, Checkbox } from "@/components/ui/forms";
import { RecipientPicker } from "@/components/app/RecipientPicker";
import { useLang } from "@/components/providers/I18n";
import { useAsync, usePoll } from "@/lib/hooks";
import { rpc, supabase, pokeDispatcher } from "@/lib/supabase";
import { getFix } from "@/lib/location";
import { channelStep, type Delivery } from "@/lib/delivery";

interface Tpl { id: string; key: string; body: Record<string, string> }
interface S { contact_name: string; channel: Delivery["channel"]; status: Delivery["status"]; accepted_at: string | null; delivered_at: string | null; last_error: string | null }

function Status({ id }: { id: string }) {
  const t = useTranslations("messages");
  const td = useTranslations("delivery");
  const s = usePoll(() => rpc<S[]>("message_status", { p_message: id }), 3000, [id]);
  return (
    <Card>
      <h2 className="mb-2 font-semibold">{t("statusTitle")}</h2>
      <ul className="flex flex-col gap-1 text-sm" aria-live="polite">
        {(s.data ?? []).map((r, k) => <li key={k}><span className="font-semibold">{r.contact_name}</span> · {td(`channel.${r.channel}`)} · {td(`channelState.${channelStep(r as unknown as Delivery)}`)}</li>)}
      </ul>
      <p className="mt-2 text-xs text-muted">{t("statusNote")}</p>
    </Card>
  );
}

export default function Messages() {
  const t = useTranslations("messages");
  const { lang } = useLang();
  const tpls = useAsync(async () => (await supabase().from("message_templates").select("id,key,body").order("created_at")).data as Tpl[] ?? []);
  const [body, setBody] = useState("");
  const [ids, setIds] = useState<string[]>([]);
  const [loc, setLoc] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const send = async () => {
    setBusy(true); setErr(null);
    try {
      let fix = null;
      if (loc) { try { fix = await getFix(8000); } catch { setErr(t("noFix")); setBusy(false); return; } }
      const r = await rpc<{ ok: boolean; message_id?: string; reason?: string }>("message_send", {
        p_body: body.trim(), p_contact_ids: ids, p_include_location: loc,
        p_lat: fix?.lat ?? null, p_lng: fix?.lng ?? null, p_accuracy: fix?.accuracy_m ?? null, p_fix_at: fix?.at ?? null });
      if (!r.ok) setErr(r.reason === "rate_limited" ? t("rateLimited") : t("noChannel"));
      else { setSent(r.message_id!); pokeDispatcher(); }
    } catch { setErr(t("failed")); }
    setBusy(false);
  };
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} lead={t("lead")} />
      <Banner tone="info">{t("notSos")}</Banner>
      <div className="flex flex-wrap gap-2">
        {(tpls.data ?? []).map((x) => <Button key={x.id} variant="secondary" onClick={() => setBody(x.body[lang] ?? x.body.en)}>{x.body[lang] ?? x.body.en}</Button>)}
      </div>
      <TextArea label={t("body")} rows={3} maxLength={500} value={body} onChange={(e) => setBody(e.target.value)} />
      <RecipientPicker value={ids} onChange={setIds} />
      <Checkbox label={t("includeLocation")} hint={t("includeLocationHint")} checked={loc} onChange={(e) => setLoc(e.target.checked)} />
      {body.trim() && (
        <Card><p className="text-xs font-semibold uppercase text-muted">{t("preview")}</p><p className="whitespace-pre-wrap">{body.trim()}{loc ? `\n${t("previewLocation")}` : ""}</p></Card>
      )}
      {err && <p role="alert" className="font-semibold text-alert-text">{err}</p>}
      <Button onClick={send} disabled={busy || !body.trim() || ids.length === 0}>{t("send")}</Button>
      {sent && <Status id={sent} />}
    </div>
  );
}
