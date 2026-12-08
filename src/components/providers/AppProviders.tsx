"use client";
import { useEffect } from "react";
import { I18nProvider } from "./I18n";
import { AuthProvider } from "./Auth";
import { DisplaySettings } from "./Display";

export function AppProviders({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Always registered so contacts can enable push. In development it skips all caching (?dev).
    if ("serviceWorker" in navigator) {
      const url = process.env.NODE_ENV === "production" ? "/sw.js" : "/sw.js?dev=1";
      navigator.serviceWorker.register(url, { scope: "/" }).catch(() => undefined);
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
