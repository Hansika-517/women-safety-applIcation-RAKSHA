"use client";
// Emergency card (M6a): optional medical details, encrypted at rest, shared only during an SOS if she opts in.
import { Fragment, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { PageTitle, PageHeader, Button, Banner, Card, Loading } from "@/components/ui/basic";
import { Select, TextArea, Switch } from "@/components/ui/forms";
import { ConfirmDialog } from "@/components/ui/dialogs";
import { useAsync } from "@/lib/hooks";
import { rpc } from "@/lib/supabase";

interface C { blood_group: string | null; allergies: string | null; conditions: string | null; medicines: string | null; notes: string | null; share_during_sos: boolean }
const BLOOD = ["unknown", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export default function CardPage() {
  const t = useTranslations("card");
  const q = useAsync(() => rpc<C | null>("card_get"));
  const [c, setC] = useState<C>({ blood_group: "unknown", allergies: "", conditions: "", medicines: "", notes: "", share_during_sos: false });
  const [msg, setMsg] = useState<string | null>(null);
  const [del, setDel] = useState(false);
  useEffect(() => { if (q.data) setC({ ...q.data, blood_group: q.data.blood_group ?? "unknown" }); }, [q.data]);
  if (q.loading) return <Loading />;
  const save = async () => {
    await rpc("card_save", { p_blood: c.blood_group, p_allergies: c.allergies, p_conditions: c.conditions, p_medicines: c.medicines, p_notes: c.notes, p_share: c.share_during_sos });
    setMsg(t("saved"));
  };
  const remove = async () => { await rpc("card_delete"); setDel(false); setC({ blood_group: "unknown", allergies: "", conditions: "", medicines: "", notes: "", share_during_sos: false }); setMsg(t("deleted")); };
  const field = (k: "allergies" | "conditions" | "medicines" | "notes") =>
    <TextArea label={t(k)} rows={2} maxLength={300} value={c[k] ?? ""} onChange={(e) => setC({ ...c, [k]: e.target.value })} />;
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} lead={t("lead")} />
      <Banner tone="info">{t("privacy")}</Banner>
      <Select label={t("blood")} value={c.blood_group ?? "unknown"} onChange={(e) => setC({ ...c, blood_group: e.target.value })} options={BLOOD.map((b) => ({ value: b, label: b === "unknown" ? t("bloodUnknown") : b }))} />
      {field("allergies")}{field("conditions")}{field("medicines")}{field("notes")}
      <Switch label={t("share")} hint={t("shareHint")} isSelected={c.share_during_sos} onChange={(v) => setC({ ...c, share_during_sos: v })} />
      <Card>
        <p className="text-xs font-semibold uppercase text-muted">{t("preview")}</p>
        {c.share_during_sos ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-sm">
            {c.blood_group && c.blood_group !== "unknown" && <><dt className="font-semibold">{t("blood")}</dt><dd>{c.blood_group}</dd></>}
            {(["allergies", "conditions", "medicines", "notes"] as const).filter((k) => c[k]).map((k) => <Fragment key={k}><dt className="font-semibold">{t(k)}</dt><dd>{c[k]}</dd></Fragment>)}
          </dl>
        ) : <p>{t("previewOff")}</p>}
      </Card>
      <div className="flex flex-wrap gap-2"><Button onClick={save}>{t("save")}</Button><Button variant="ghost" onClick={() => setDel(true)}>{t("delete")}</Button></div>
      {msg && <p role="status" className="font-semibold text-safe-text">{msg}</p>}
      <ConfirmDialog open={del} onOpenChange={setDel} title={t("delete")} body={t("deleteBody")} confirmLabel={t("delete")} tone="alert" onConfirm={remove} />
    </div>
  );
}
