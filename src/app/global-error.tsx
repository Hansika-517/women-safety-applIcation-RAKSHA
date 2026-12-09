"use client";
import { withBase } from "@/lib/base-path";
// Last-resort error page: no providers, no translations, so it can never fail itself. Call 112 always works.
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en"><body style={{ fontFamily: "system-ui", padding: 24, maxWidth: 480, margin: "0 auto" }}>
      <h1>Something went wrong</h1>
      <p>RAKSHA could not load this screen. If you are in danger, call 112 now.</p>
      <p><a href="tel:112" style={{ display: "inline-block", padding: "14px 20px", background: "#B3261E", color: "#fff", borderRadius: 12, fontWeight: 700, textDecoration: "none" }}>Call 112</a></p>
      <p><button onClick={reset} style={{ minHeight: 48, padding: "0 16px" }}>Try again</button> · <a href={withBase("/emergency")}>Emergency numbers</a></p>
    </body></html>
  );
}
