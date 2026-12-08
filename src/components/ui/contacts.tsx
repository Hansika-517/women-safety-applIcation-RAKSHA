"use client";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

export interface Contact {
  id: string; name: string; relationship: string | null; language: "en" | "kn" | "hi"; priority: number; tier: "immediate" | "escalation";
  status: "pending" | "verified" | "declined" | "removed"; phone_e164: string | null; email: string | null; telegram_chat_id: number | null;
}

export function ContactStatus({ status }: { status: Contact["status"] }) {
  const t = useTranslations("contacts.status");
  const cls = { verified: "border-teal text-teal", pending: "border-marigold-deep text-marigold-deep", declined: "border-alert text-alert-text", removed: "border-line text-muted" }[status];
  return <span className={`rounded-full border-2 px-2 py-0.5 text-xs font-semibold ${cls}`}>{t(status)}</span>;
}

export function ContactItem({ c, channels, actions }: { c: Contact; channels?: ReactNode; actions?: ReactNode }) {
  const t = useTranslations("contacts");
  return (
    <li className="rounded-xl border border-line bg-surface p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{c.priority}. {c.name}</p>
          <p className="text-sm text-muted">{[c.relationship, t(`tier.${c.tier}`)].filter(Boolean).join(" · ")}</p>
        </div>
        <ContactStatus status={c.status} />
      </div>
      {channels && <div className="mt-2 text-sm">{channels}</div>}
      {actions && <div className="mt-2 flex flex-wrap gap-2">{actions}</div>}
    </li>
  );
}
