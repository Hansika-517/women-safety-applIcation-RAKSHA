"use client";
import { useEffect } from "react";
import { I18nProvider } from "./I18n";
import { AuthProvider } from "./Auth";
import { DisplaySettings } from "./Display";
import { withBase } from "@/lib/base-path";

export function AppProviders({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Always registered so contacts can enable push. In development it skips all caching (?dev).
    if ("serviceWorker" in navigator) {
      const url = process.env.NODE_ENV === "production" ? withBase("/sw.js") : withBase("/sw.js?dev=1");
      navigator.serviceWorker.register(url, { scope: withBase("/") }).catch(() => undefined);
    }
  }, []);
  return (
    <I18nProvider>
      <AuthProvider>
        <DisplaySettings />
        {children}
      </AuthProvider>
    </I18nProvider>
  );
}
