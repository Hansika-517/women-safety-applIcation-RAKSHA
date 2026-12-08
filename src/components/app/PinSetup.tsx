"use client";
// PIN and optional duress PIN (F1). The PIN ends an SOS. The duress PIN makes the screen look as if the
// alert ended while it silently continues and contacts are told a duress code was used. Opt-in.
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Banner, Button } from "@/components/ui/basic";
import { Checkbox, TextField } from "@/components/ui/forms";
import { rpc } from "@/lib/supabase";
import { useAsync } from "@/lib/hooks";

export function PinSetup({ onDone }: { onDone: () => void }) {
  const t = useTranslations("pin");
  const status = useAsync(() => rpc<{ has_pin: boolean; has_duress: boolean }>("pin_status"));
  const [current, setCurrent] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [useDuress, setUseDuress] = useState(false);
  const [duress, setDuress] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const digits = (s: string) => s.replace(/\D/g, "").slice(0, 8);
  const save = async () => {
    setErr(null);
    if (!/^\d{4,8}$/.test(pin)) return setErr(t("format"));
    if (pin !== pin2) return setErr(t("mismatch"));
    if (useDuress && (!/^\d{4,8}$/.test(duress) || duress === pin)) return setErr(t("duressFormat"));
    setBusy(true);
    try {
      const r = await rpc<{ ok: boolean; error?: string }>("pin_set", { p_new_pin: pin, p_duress_pin: useDuress ? duress : null, p_current_pin: status.data?.has_pin ? current : null });
      if (!r.ok) setErr(t("currentWrong")); else { setSaved(true); onDone(); }
    } catch { setErr(t("saveFailed")); }
    setBusy(false);
  };
  if (saved) return <Banner tone="safe" role="status">{t("saved")}</Banner>;
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
      {status.data?.has_pin && <TextField label={t("current")} type="password" inputMode="numeric" autoComplete="off" value={current} onChange={(e) => setCurrent(digits(e.target.value))} />}
      <TextField label={t("new")} hint={t("newHint")} type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={(e) => setPin(digits(e.target.value))} />
      <TextField label={t("repeat")} type="password" inputMode="numeric" autoComplete="new-password" value={pin2} onChange={(e) => setPin2(digits(e.target.value))} />
      <Checkbox label={t("duressOpt")} hint={t("duressExplain")} checked={useDuress} onChange={(e) => setUseDuress(e.target.checked)} />
      {useDuress && (
        <>
          <Banner tone="warn">{t("duressWarn")}</Banner>
          <TextField label={t("duress")} type="password" inputMode="numeric" autoComplete="off" value={duress} onChange={(e) => setDuress(digits(e.target.value))} />
        </>
      )}
      {err && <p role="alert" className="font-semibold text-alert-text">{err}</p>}
      <Button type="submit" disabled={busy}>{t("save")}</Button>
    </form>
  );
}
