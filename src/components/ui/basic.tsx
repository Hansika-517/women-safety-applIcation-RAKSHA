"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, type ReactNode } from "react";

type Variant = "primary" | "secondary" | "safe" | "alert" | "ghost" | "highlight";
const variants: Record<Variant, string> = {
  primary: "bg-ink text-on-ink hover:opacity-90",
  secondary: "border-2 border-ink text-ink bg-transparent hover:bg-surface-2",
  safe: "bg-teal text-white hover:opacity-90 dark:text-paper",
  alert: "bg-alert text-on-alert hover:opacity-90",
  ghost: "text-ink underline-offset-4 hover:underline",
  highlight: "bg-marigold text-[#1F1B3A] hover:opacity-90",
};
const base = "motion-state inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 py-3 text-base font-semibold disabled:cursor-not-allowed disabled:opacity-50";

export function Button({ variant = "primary", className = "", children, ...p }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" {...p} className={`${base} ${variants[variant]} ${className}`}>{children}</button>;
}

export function LinkButton({ href, variant = "primary", className = "", children, external, ...p }:
  { href: string; variant?: Variant; className?: string; children: ReactNode; external?: boolean } & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  const cls = `${base} ${variants[variant]} ${className}`;
  if (external || /^(tel:|sms:|mailto:|https?:)/.test(href)) {
    return <a href={href} className={cls} {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})} {...p}>{children}</a>;
  }
  return <Link href={href} className={cls} {...p}>{children}</Link>;
}

export function Card({ children, className = "", as: As = "section" }: { children: ReactNode; className?: string; as?: "section" | "div" | "article" | "li" }) {
  return <As className={`rounded-[var(--radius-card)] border border-line bg-surface p-4 ${className}`}>{children}</As>;
}

export function PageHeader({ title, lead, action }: { title: string; lead?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-[1.75rem] font-semibold leading-tight">{title}</h1>
        {lead && <p className="mt-1 max-w-prose text-muted">{lead}</p>}
      </div>
      {action}
    </header>
  );
}

type Tone = "info" | "safe" | "warn" | "alert" | "demo";
const tones: Record<Tone, string> = {
  info: "border-line bg-surface-2 text-ink",
  safe: "border-teal bg-teal-soft text-ink",
  warn: "border-marigold bg-warn-soft text-ink",
  alert: "border-alert bg-alert-soft text-ink",
  demo: "border-marigold bg-marigold text-[#1F1B3A]",
};
const icons: Record<Tone, string> = { info: "i", safe: "✓", warn: "!", alert: "!", demo: "D" };
export function Banner({ tone = "info", title, children, action, role }: { tone?: Tone; title?: ReactNode; children?: ReactNode; action?: ReactNode; role?: "status" | "alert" }) {
  return (
    <div role={role} className={`flex gap-3 rounded-xl border-2 p-3 ${tones[tone]}`}>
      <span aria-hidden className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-current text-sm font-bold">{icons[tone]}</span>
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="text-[0.95rem]">{children}</div>}
        {action && <div className="mt-2 flex flex-wrap gap-2">{action}</div>}
      </div>
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-xl border-2 border-dashed border-line p-5">
      <p className="font-display text-lg font-semibold">{title}</p>
      {body && <div className="text-muted">{body}</div>}
      {action && <div className="mt-2 flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <div role="status" className="flex items-center gap-3 py-6 text-muted">
      <span aria-hidden className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-ink" />
      <span>{label}</span>
    </div>
  );
}

export function Loading() {
  const t = useTranslations("common");
  return <Spinner label={t("loading")} />;
}

export function ErrorState({ onRetry, detail }: { onRetry?: () => void; detail?: string }) {
  const t = useTranslations("common");
  return (
    <Banner tone="alert" role="alert" title={t("errorTitle")} action={onRetry && <Button variant="secondary" onClick={onRetry}>{t("retry")}</Button>}>
      {detail ?? t("errorBody")}
    </Banner>
  );
}

/** Capability status labels: Live / Needs key / Demo / Not built. */
export function StatusBadge({ status }: { status: "live" | "needs_key" | "demo" | "native" | "not_built" }) {
  const t = useTranslations("status");
  const cls = {
    live: "border-teal text-teal",
    needs_key: "border-marigold-deep text-marigold-deep",
    demo: "border-marigold bg-marigold text-[#1F1B3A]",
    native: "border-muted text-muted",
    not_built: "border-muted text-muted",
  }[status];
  return <span className={`inline-flex items-center rounded-full border-2 px-2 py-0.5 text-sm font-semibold ${cls}`}>{t(status)}</span>;
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "safe" | "warn" | "alert" }) {
  const cls = { neutral: "border-line text-ink", safe: "border-teal text-teal", warn: "border-marigold-deep text-marigold-deep", alert: "border-alert text-alert-text" }[tone];
  return <span className={`inline-flex items-center rounded-full border-2 px-2 py-0.5 text-sm font-semibold ${cls}`}>{children}</span>;
}

export function DemoBanner() {
  const t = useTranslations("common");
  return <Banner tone="demo" title={t("demoTitle")}>{t("demoBody")}</Banner>;
}

/** Sets the browser title. Every surface carries the RAKSHA name, except neutral screens (pass neutral). */
export function PageTitle({ title, neutral }: { title: string; neutral?: boolean }) {
  useTitleEffect(neutral ? title : `${title} · RAKSHA`);
  return null;
}
function useTitleEffect(t: string) { useEffect(() => { document.title = t; }, [t]); }
