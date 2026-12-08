# RAKSHA: Decisions log

Never reverse a decision silently. To reverse one, add a new entry that names the one it replaces.

| # | Date | Decision | Reason | Status |
|---|---|---|---|---|
| D1 | 2026-12-07 | Build an installable PWA, not the Android app in the synopsis; disclose this in /about and /how-it-works | Brief requirement. One codebase for students. Native-only capabilities are listed as NATIVE | Proposed |
| D2 | 2026-12-07 | Next.js App Router (16.x at time of check) + React 19 + TypeScript strict | Brief recommendation; Vercel-native | Proposed |
| D3 | 2026-12-07 | Pin TypeScript to the latest version that Next.js officially supports (npm `latest` is 7.0.2, the new native compiler) | We can't assume TS 7 works with the Next.js toolchain. Checked at scaffold time | Proposed (verify Stage 1) |
| D4 | 2026-12-07 | Scheduling (escalation, retries, journey dead-man's switch, expiry, retention) on Supabase pg_cron every 15 s + pg_net + Edge Function `dispatch`, using `FOR UPDATE SKIP LOCKED` | Vercel Hobby cron runs at most once a day; this works with her phone off | Proposed |
| D5 | 2026-12-07 | Contacts never get table access; tokens are hashed (SHA-256 of 32 random bytes) and resolved only by SECURITY DEFINER RPCs that return minimal payloads | Least privilege; revocation and expiry enforced in one place | Proposed |
| D6 | 2026-12-07 | Countdown is client-only; the incident is created on the server at expiry with an idempotency key | A cancelled countdown stores and sends nothing; a double tap creates one incident | Proposed |
| D7 | 2026-12-07 | Primary live channels: Web Push and Telegram bot. Email Needs key. Automated SMS disabled (India DLT). `sms:`/`tel:`/share are user-initiated and never marked sent | Free, real, and honest about delivery evidence | Proposed |
| D8 | 2026-12-07 | Web Push "delivered" only from a signed receipt sent by the contact's service worker; Telegram never shows "delivered" | No receipts exist for Telegram bots; avoids false states | Proposed |
| D9 | 2026-12-07 | Maps: MapLibre GL + OpenFreeMap tiles (no key, OSM attribution); MapTiler free key as optional fallback; list view always works without the map | Free and keyless; public OSM tile servers forbidden for production traffic | Proposed |
| D10 | 2026-12-07 | Police/hospital data: a one-off Overpass import script run by us (not per-request), stored in `places` with `source`, `osm_id`, `last_refreshed_at`; respect ODbL attribution | Public Overpass/Nominatim must not serve production traffic | Proposed |
| D11 | 2026-12-07 | Accessible primitives: React Aria Components | Strong screen-reader and keyboard behaviour; headless so our tokens apply | Proposed |
| D12 | 2026-12-07 | Service worker: Serwist | Maintained Workbox successor with Next.js integration | Proposed |
| D13 | 2026-12-07 | PINs hashed with argon2id + server-side pepper, server-side attempt limits; wrong PINs never end an active SOS | Short PINs are brute-forceable offline without a pepper and limits | Proposed |
| D14 | 2026-12-07 | Emergency card sensitive fields encrypted in the app layer (AES-256-GCM, key in server env), decrypted only by the tracking RPC path during an active SOS | pgsodium column encryption is deprecated on Supabase | Proposed |
| D15 | 2026-12-07 | Contact tiers Immediate / Escalation-only (resolves C3) | Reconciles F5 and M2 | Proposed |
| D16 | 2026-12-07 | Sign-in: Google + email OTP; pilot testers added to Supabase team until custom SMTP is configured | Built-in mailer only reaches team members | Proposed |
| D17 | 2026-12-07 | No analytics SDK in v1; aggregate metrics computed in SQL | Avoids leaking coordinates or numbers to third parties | Proposed |
