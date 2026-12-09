"use client";
// One-tap light/dark switch (D34). Shows the theme you will switch TO; Settings also offers "Match device".
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { onThemeChange, resolvedTheme, setThemeChoice } from "@/lib/theme";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const t = useTranslations("theme");
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => { const u = () => setDark(resolvedTheme() === "dark"); u(); return onThemeChange(u); }, []);
  const label = dark ? t("toLight") : t("toDark");
  return (
    <button type="button" onClick={() => setThemeChoice(dark ? "light" : "dark")} aria-label={label} title={label}
      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink transition hover:bg-surface-2 ${className}`}>
      <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        {dark
          ? <><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></>
          : <path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z" />}
      </svg>
    </button>
  );
}
