"use client";
import { useTranslations } from "next-intl";
import { channelReportsDelivery, channelStep, contactStep, STEPS, type ContactDelivery, type Step } from "@/lib/delivery";

/** The signature path line: progress through states, shown as a route with nodes. */
export function StatusPath({ steps, current, failed, orientation = "horizontal", unavailable = [] }:
  { steps: { id: string; label: string }[]; current: number; failed?: boolean; orientation?: "horizontal" | "vertical"; unavailable?: string[] }) {
  const vertical = orientation === "vertical";
  return (
    <ol className={`flex ${vertical ? "flex-col" : "flex-row items-start"} w-full`}>
      {steps.map((s, i) => {
        const done = i <= current && !failed;
        const isCur = i === current;
        const na = unavailable.includes(s.id);
        return (
          <li key={s.id} className={`relative flex ${vertical ? "flex-row items-start gap-3 pb-4" : "flex-1 flex-col items-center text-center"}`}
            aria-current={isCur ? "step" : undefined}>
            {i < steps.length - 1 && (
              <span aria-hidden className={`absolute ${vertical ? "left-[11px] top-6 h-[calc(100%-12px)] w-[3px]" : "left-1/2 top-[11px] h-[3px] w-full"} ${i < current && !failed ? "bg-ink" : "bg-line"}`} />
            )}
            <span aria-hidden className={`relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-[3px] text-xs font-bold
              ${failed && isCur ? "border-alert bg-alert text-on-alert" : done ? (isCur ? "border-ink bg-marigold text-[#1F1B3A]" : "border-ink bg-ink text-on-ink") : "border-line bg-surface"}`}>
              {failed && isCur ? "!" : done ? "✓" : ""}
            </span>
            <span className={`${vertical ? "" : "mt-1 px-1"} text-xs sm:text-sm ${done ? "font-semibold" : "text-muted"} ${na ? "line-through" : ""}`}>{s.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** One contact's alert progress, with the evidence for each channel spelled out. */
export function DeliveryRow({ c, ownerName }: { c: ContactDelivery; ownerName?: string }) {
  const t = useTranslations("delivery");
  const step = contactStep(c);
  const idx = step === "failed" || step === "none" ? 0 : STEPS.indexOf(step as Step);
  const steps = STEPS.map((s) => ({ id: s, label: t(`step.${s}`) }));
  const latest = new Map<string, (typeof c.deliveries)[number]>();
  for (const d of c.deliveries) latest.set(d.channel, d);
  return (
    <li className="rounded-xl border border-line bg-surface p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="font-semibold">{c.name}</p>
        <p className="text-sm font-semibold" aria-live="polite">
          {c.acknowledged_at ? <span className="text-teal">{t("seenBy", { name: c.name })}</span>
            : step === "failed" ? <span className="text-alert-text">{t("failedAll")}</span>
            : c.no_live_channel && c.deliveries.length === 0 ? <span className="text-alert-text">{t("noChannel")}</span>
            : <span>{t(`summary.${step === "none" ? "queued" : step}`)}</span>}
        </p>
      </div>
      <StatusPath steps={steps} current={idx} failed={step === "failed"} />
      <ul className="mt-2 flex flex-col gap-1 text-sm">
        {[...latest.values()].map((d) => {
          const st = channelStep(d);
          return (
            <li key={d.channel} className="flex flex-wrap items-baseline justify-between gap-x-2">
              <span>{t(`channel.${d.channel}`)}{d.channel === "mock" && <span className="ml-1 rounded bg-marigold px-1 text-xs font-bold text-[#1F1B3A]">DEMO</span>}</span>
              <span className={st === "failed" ? "font-semibold text-alert-text" : st === "delivered" ? "text-teal" : "text-muted"}>
                {t(`channelState.${st}`)}{d.status === "retry" ? ` · ${t("retrying", { n: d.attempts })}` : ""}
                {st === "accepted" && !channelReportsDelivery(d.channel) ? ` · ${t("noReceipts")}` : ""}
              </span>
            </li>
          );
        })}
        {c.opened_at && !c.acknowledged_at && <li className="text-muted">{t("openedMaybePreview")}</li>}
      </ul>
      {ownerName === undefined ? null : null}
    </li>
  );
}
