import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppProviders } from "@/components/providers/AppProviders";
import { THEME_BOOT } from "@/lib/theme";
import { withBase } from "@/lib/base-path";

export const metadata: Metadata = {
  title: { default: "RAKSHA · Safety. Support. Solidarity.", template: "%s · RAKSHA" },
  description: "RAKSHA is a community-powered safety app: one-tap SOS to the people you trust, live location they can open without an app, journey check-ins and verified safe places. It supplements emergency services and never replaces them.",
  applicationName: "RAKSHA",
  manifest: withBase("/manifest.webmanifest"),
  icons: {
    icon: [{ url: withBase("/icons/favicon.svg"), type: "image/svg+xml" }, { url: withBase("/icons/icon-192.png"), sizes: "192x192", type: "image/png" }],
    apple: [{ url: withBase("/icons/apple-touch-icon.png"), sizes: "180x180" }],
  },
  appleWebApp: { capable: true, title: "RAKSHA", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#FAF7F2" }, { media: "(prefers-color-scheme: dark)", color: "#12100E" }],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} /></head>
      <body className="min-h-dvh antialiased">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
