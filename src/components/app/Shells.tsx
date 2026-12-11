"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import { Lockup, LogoSymbol } from "@/components/brand/Logo";
import { LANGS, useLang, type Lang } from "@/components/providers/I18n";
import { useAuth } from "@/components/providers/Auth";
import { useOnline } from "@/lib/hooks";
import { Banner, DemoBanner, LinkButton, Loading } from "@/components/ui/basic";
import { Call112 } from "@/components/ui/sos";
import { SosProvider, useSos } from "./SosController";
import { SharingBanner } from "./SharingBanner";
import { ThemeToggle } from "./ThemeToggle";
import { env } from "@/lib/env";

export function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useLang();
  const t = useTranslations("common");
  return (
    <label className="inline-flex items-center gap-2">
      <span className={compact ? "sr-only" : "text-sm font-semibold"}>{t("language")}</span>
      <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} aria-label={t("language")}
        className="min-h-12 rounded-xl border-2 border-line bg-surface px-2 font-semibold text-ink">
        {LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
      </select>
    </label>
  );
}

export function OfflineBanner() {
  const online = useOnline();
  const t = useTranslations("common");
  if (online) return null;
  return <div role="status" className="bg-ink px-4 py-2 text-center text-sm font-semibold text-on-ink">{t("offline")}</div>;
}

function SkipLink() {
  const t = useTranslations("common");
  return <a href="#main" className="sr-only-focusable fixed left-2 top-2 z-[70] rounded-lg bg-ink px-4 py-3 font-semibold text-on-ink">{t("skip")}</a>;
}

export function PublicShell({ children }: { children: ReactNode }) {
  const t = useTranslations("nav");
  const { session, configured } = useAuth();
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <OfflineBanner />
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="rounded-lg" aria-label={t("homeAria")}><Lockup size={36} /></Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LanguageSwitch compact />
            <Link href={!configured ? "/device" : session ? "/home" : "/sign-in"} className="inline-flex min-h-12 items-center rounded-xl bg-ink px-4 font-semibold text-on-ink">{!configured ? t("deviceSos") : session ? t("openApp") : t("signIn")}</Link>
          </div>
        </div>
        <nav aria-label={t("publicNav")} className="mx-auto max-w-5xl overflow-x-auto px-2 pb-2">
          <ul className="flex gap-1 whitespace-nowrap text-sm font-semibold">
            {[["/how-it-works", "howItWorks"], ["/emergency", "emergency"], ["/places", "places"], ["/learn", "learn"], ["/self-defense", "selfDefense"], ["/about", "about"]].map(([h, k]) => (
              <li key={h}><Link href={h} className="inline-flex min-h-12 items-center rounded-lg px-3 hover:bg-surface-2">{t(k)}</Link></li>
            ))}
          </ul>
        </nav>
      </header>
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
      <Footer />
    </div>
  );
}

function Footer() {
  const t = useTranslations("nav");
  const tf = useTranslations("footer");
  return (
    <footer className="mt-8 border-t border-line bg-surface-2">
      <div className="mx-auto grid max-w-5xl gap-4 px-4 py-6 sm:grid-cols-[1fr_auto]">
        <div>
          <Lockup size={28} tagline />
          <p className="mt-2 max-w-prose text-sm text-muted">{tf("disclaimer")}</p>
          <p className="mt-1 text-sm text-muted">{tf("project")}</p>
        </div>
        <div className="flex flex-col gap-2">
          <Call112 />
          <ul className="flex flex-wrap gap-x-4 text-sm font-semibold">
            <li><Link className="inline-flex min-h-12 items-center underline-offset-4 hover:underline" href="/privacy">{t("privacy")}</Link></li>
            <li><Link className="inline-flex min-h-12 items-center underline-offset-4 hover:underline" href="/terms">{t("terms")}</Link></li>
            <li><Link className="inline-flex min-h-12 items-center underline-offset-4 hover:underline" href="/styleguide">{t("styleguide")}</Link></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}

const NAV = [
  { href: "/home", key: "home", icon: "⌂" },
  { href: "/journey", key: "journey", icon: "⟶" },
  { href: "/nearby", key: "places", icon: "⌖" },
  { href: "/contacts", key: "contacts", icon: "☺" },
  { href: "/more", key: "more", icon: "≡" },
];

function PersistentSos() {
  const { trigger, state } = useSos();
  const t = useTranslations("sos");
  const path = usePathname();
  if (path === "/home" || path.startsWith("/sos/") || state.s !== "idle") return null;
  return (
    <button type="button" onClick={() => trigger("button")}
      className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-16 w-16 items-center justify-center rounded-full bg-alert font-display text-lg font-bold text-on-alert shadow-lg lg:bottom-6">
      SOS<span className="sr-only"> {t("buttonTapAria")}</span>
    </button>
  );
}

/** Signed-in shell. Mobile: bottom navigation + persistent SOS. Desktop: slim side rail. */
export function AppShell({ children, requireOnboarded = true }: { children: ReactNode; requireOnboarded?: boolean }) {
  const t = useTranslations("nav");
  const { ready, session, profile, configured } = useAuth();
  const path = usePathname();
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    if (!configured) {
      // No server (GitHub Pages build, D31): Home and the SOS shortcut go to device-only mode.
      if (path.replace(/\/$/, "") === "/home") router.replace(`/device${window.location.search}`);
      return;
    }
    if (!ready) return;
    if (!session) { router.replace(`/sign-in?next=${encodeURIComponent(path)}`); return; }
    if (requireOnboarded && profile && !profile.onboarded_at && path === "/home") { router.replace("/onboarding"); return; }
    setChecked(true);
  }, [configured, ready, session, profile, requireOnboarded, router, path]);

  if (!configured) {
    return <PublicShell><div className="flex flex-col gap-4"><Banner tone="warn" title={t("backendMissingTitle")}>{t("backendMissingBody")}</Banner><Call112 /><LinkButton href="/device">{t("useDevice")}</LinkButton></div></PublicShell>;
  }
  const bare = path.startsWith("/discreet"); // brand-neutral screen: no RAKSHA name, logo or navigation
  if (!checked) {
    if (bare) return <div className="flex min-h-dvh items-center justify-center bg-[#f4f4f4] p-6"><a href="tel:112" className="min-h-12 rounded-lg border border-[#999] bg-white px-4 py-3 text-[#333]">112</a></div>;
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6">
        <LogoSymbol size={56} title="RAKSHA" />
        <Loading />
        <Call112 />
      </div>
    );
  }
  if (bare) return <SosProvider>{children}</SosProvider>;
  return (
    <SosProvider>
      <div className="flex min-h-dvh">
        <SkipLink />
        <nav aria-label={t("appNav")} className="sticky top-0 hidden h-dvh w-24 shrink-0 flex-col items-center gap-2 border-r border-line bg-surface py-4 lg:flex">
          <Link href="/home" aria-label={t("homeAria")} className="mb-4"><LogoSymbol size={40} /></Link>
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={path.startsWith(n.href) ? "page" : undefined}
              className={`flex w-20 flex-col items-center rounded-xl px-1 py-2 text-xs font-semibold ${path.startsWith(n.href) ? "bg-ink text-on-ink" : "hover:bg-surface-2"}`}>
              <span aria-hidden className="text-xl">{n.icon}</span>{t(n.key)}
            </Link>
          ))}
        </nav>
        <div className="flex min-w-0 flex-1 flex-col">
          <OfflineBanner />
          {env.demoBanner && <div className="px-4 pt-3"><DemoBanner /></div>}
          <SharingBanner />
          <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 pb-28 pt-4 lg:pb-8">{children}</main>
        </div>
        <nav aria-label={t("appNav")} className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
          <ul className="grid grid-cols-5">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link href={n.href} aria-current={path.startsWith(n.href) ? "page" : undefined}
                  className={`flex min-h-16 flex-col items-center justify-center text-xs font-semibold ${path.startsWith(n.href) ? "text-ink" : "text-muted"}`}>
                  <span aria-hidden className={`text-xl ${path.startsWith(n.href) ? "rounded-full bg-marigold px-3 text-[#1F1B3A]" : ""}`}>{n.icon}</span>{t(n.key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <PersistentSos />
      </div>
    </SosProvider>
  );
}
