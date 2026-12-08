# CLAUDE.md: RAKSHA

RAKSHA (always in capitals) is a women's safety and emergency alert Progressive Web App (PWA). It is a college Community Project at RNS Institute of Technology, CSE (SDGs 5, 11, 16). Tagline: "Safety. Support. Solidarity."
The synopsis describes an Android app. This build is an installable, mobile-first PWA, and the product and docs say so openly.

## Start of every session
1. Read this file, `docs/PROGRESS.md` and `docs/DECISIONS.md`.
2. Run `git status` and the test suite (`npm test`, then `npm run e2e -- --trace off` once it exists).
3. State the next task from PROGRESS.md before writing code.

## Stack (see docs/DECISIONS.md; versions are verified at scaffold time)
- Next.js App Router, React, TypeScript strict, Tailwind CSS v4 with RAKSHA tokens, React Aria Components, next-intl (en, kn, hi), Zod.
- Supabase: Postgres with PostGIS, Auth (email OTP/link and Google), Realtime, Storage, RLS on every table, pg_cron + pg_net that call the `dispatch` Edge Function.
- MapLibre GL with OpenFreeMap tiles (no key) and a MapTiler fallback (Needs key).
- Hand-written service worker (`public/sw.js`, see D19). Vitest, Playwright, @axe-core/playwright.
- Hosting: Vercel (Hobby) for the app; all scheduling runs on Supabase, because Vercel Hobby cron runs only once a day.

## Commands
`npm run dev` · `npm test` · `npm run e2e -- --trace off` · `npm run lint` · `npm run typecheck` · `npx supabase start` · `npx supabase db reset` · `npm run seed` · `npm run test:db` · `npm run icons` · `node scripts/vapid.mjs`

## Conventions
- Vertical slices: migration, RLS policy, server function or route, UI, then tests. One feature per commit.
- Every user string goes through next-intl. Kannada and Hindi are marked "pending native-speaker review".
- Shared services only: `lib/incident`, `lib/location`, `lib/contacts`, `lib/notify` (NotificationProvider), `lib/permissions`. Screens and voice commands call these and never duplicate logic.
- Reuse the components in `/styleguide` before you create new ones.
- The server's clock decides every state transition. Clients only display state.
- Each capability has a status (Live / Needs key / Demo) and a class (WEB / NATIVE / EXTERNAL / DEMO). Record both in docs/SPEC.md §2 and on /how-it-works.

## Non-negotiables
- Never claim that police, an NGO or any authority was contacted. This version has no such integration.
- Show "sent", "delivered" or "seen" only when there is evidence for that exact state (see ARCHITECTURE §5).
- The SOS screen always shows Call 112 (`tel:112`), whether or not the user is signed in, online or connected to the backend.
- No dead buttons, placeholders, lorem ipsum, invented statistics, testimonials or partners.
- Secrets stay on the server. RLS is enabled on every table. Logs and analytics never contain coordinates or phone numbers.
- Discreet and duress screens are brand-neutral. Every other surface says RAKSHA.
- Never claim a test passed unless you ran it.

## Pointers
- Product spec and page specs: `docs/SPEC.md`
- Architecture, data model, permissions, state machines: `docs/ARCHITECTURE.md`
- Decisions log: `docs/DECISIONS.md`
- Progress table: `docs/PROGRESS.md`
