# RAKSHA: Progress

Last updated: 2026-12-08. **All stages built.** Everything below runs locally against Supabase. It has not yet been deployed to the team's Vercel and Supabase accounts (see README → Deploy).

Next steps for the team:
1. Deploy, following the README.
2. Set up Telegram and VAPID keys.
3. Run the release checklist below on two real phones (Android Chrome and iPhone Safari).
4. Have native speakers review Kannada and Hindi.

## Stages
| Stage | Scope | Status |
|---|---|---|
| 0 | Plan and documents | done |
| 1 | Scaffold, tokens, logo, styleguide, layouts, i18n | done (logo was not separately approved: the user asked for all stages at once) |
| 2 | Schema, RLS, auth, roles, onboarding | done |
| 3 | Contacts, invitations, notification providers | done |
| 4 | SOS, reliability, tracking page, live sharing | done |
| 5 | Journey companion | done |
| 6 | Nearby, Safe Places, moderation, issue reporting | done (no places seeded; see D26) |
| 7 | Voice, privacy centre, PWA/offline | done |
| 8 | Admin and supporting features | done |
| 9 | Hardening, a11y, tests, DEMO.md | done locally; deployment is up to the team |

## Test evidence (run on 2026-12-08, local Supabase + production build)
| Suite | Command | Result |
|---|---|---|
| Unit | `npm test` (project `unit`) | 38 passed |
| Database (RLS, roles, state machines) | `npm test` (project `db`) | 29 passed |
| Browser at 360px with axe | `npm run e2e -- --trace off` | 18 passed |
| Typecheck | `npm run typecheck` | clean |
| Lint | `npm run lint` | 0 errors, 18 warnings (`set-state-in-effect`: effects that read browser-only state on mount) |
| Build | `npm run build` | 38 routes |

## Public preview (2026-12-09)

A static copy without a server is published to GitHub Pages (D30). It was checked in Chromium at 360 px against the exported files, served under the repository path:
- Public pages, the emergency page (Call 112), the four guides and /sign-in render with no console errors.
- Sign-in shows "not connected to its server".
- The tracking page shows Call 112 and sends no requests.

Device-only mode (D31) was checked in Chromium at 360 px against the static build:
- Setup; adding a contact, with the number normalised to +91; the countdown; the SOS screen.
- The `sms:` link carries the message and the location link, and "Call Meera" links to `tel:`.
- The SOS stays open after a reload. "I'm safe" ends it, and a cancelled countdown records nothing.
- The `/home?sos=1` shortcut redirects to the countdown.
- axe found no violations on the main and SOS screens.

The device app (D32) was also checked in Chromium against the static build:
- setup; adding a contact; the test alert link
- text size, countdown and safe word settings
- Caution level: a 3 s countdown, then cancel
- Danger level: starts at once, and the SMS carries the Danger message and location
- fake call: ring, accept, timer, speaker, keypad, end
- starting a journey
- axe: no violations on Home, Contacts, Settings, the SOS screen, the incoming call and the in-call screen
- no horizontal scrolling at 320 and 768 px; desktop layout uses a side rail
- D35 fixes (browser-checked on the static build): adding a contact from inside an active SOS; "I'm safe" ends the SOS; the fake call makes no speech-synthesis calls; Home and Settings render fully in Kannada and Hindi with no English left on Home
- D36 self-defense (browser-checked on the static build): intro hidden on first open, shown on the second with the SOS button still reachable; Later = 24 h; Don't show again; Watch now; Help menu → cards; next/dots/arrow keys/touch swipe; offline full load and offline in-app navigation; website page and nav link; Kannada; axe clean on intro, menu and both pages
Unit tests: `tests/unit/device.test.ts`. The full app still needs the hosted Supabase and Vercel steps in the README.

## Features
| Feature | Status | Class | Tests | Known limits |
|---|---|---|---|---|
| F1 One-tap SOS, countdown, PIN, duress PIN | Live | WEB | unit sos-machine; db SOS/duress/PIN; e2e full flow | Haptics only where supported |
| F2 Live location page for contacts | Live | WEB | db tokens/expiry/revoke; e2e contact view + "I've seen this" | Updates only while her screen is on |
| F3 Trusted contacts + invitations | Live | WEB | db invitations, max 5, RLS; e2e add + accept | Contact must accept first |
| F4 Help nearby | Live (data needs import) | WEB, EXTERNAL | e2e page renders; unit hours/geo | No places until `scripts/import-osm.mjs` is run |
| F5 Reliability (outbox, retries, escalation, evidence) | Live | WEB, EXTERNAL | unit delivery; db escalation, dispatcher locking, backoff | Supabase Free pauses after 7 idle days |
| F6 Journey companion (dead-man's switch) | Live | WEB | db overdue → grace → alert with last location | No route-deviation detection |
| F7 Safe Places network + moderation | Live | WEB | db serious report hides; e2e moderate/partner pages | Needs moderators and real applications |
| F8 Voice commands | Demo | WEB, DEMO | unit voice intents (en/kn/hi) | Browser speech service; test per language on devices |
| F8 Privacy centre | Live | WEB | db retention, viewers, duress masking | — |
| M3 Issue reporting (photos with EXIF stripped) | Live | WEB | db rounding to 3 dp | — |
| M5 Privacy-first sharing | Live | WEB | db stop revokes | — |
| M6a Emergency card | Live | WEB | db encrypted at rest | Self-reported |
| M6b Quick dial (offline) | Live | WEB | e2e offline /emergency | — |
| M6c Quick messages | Live | WEB, EXTERNAL | unit compose | — |
| M6d Low-battery alert | Demo | WEB, DEMO | — | Chromium only, app open |
| M6e Accessibility mode | Live | WEB | e2e axe on every page | — |
| Web Push channel | Live (needs VAPID keys) | EXTERNAL | unit interop with http_ece, VAPID JWT | iPhone: Home Screen install |
| Telegram channel | Live (needs bot token) | EXTERNAL | — (needs a real bot) | No delivery receipts |
| Email channel | Needs key (Resend) | EXTERNAL | — | Backup only |
| Automated SMS | Not built | EXTERNAL, NATIVE | — | DLT registration |
| Police / NGO integration | Not built | — | unit: texts never claim it | — |

## Release checklist (brief §18)
- [x] One tap + countdown → contact gets an alert on a Live channel and opens tracking without signing in. *Simulated channel in e2e; repeat with Telegram/Push on real phones.*
- [x] Sender sees the acknowledgement within 5 s (e2e: 2 s polling)
- [x] Escalation runs on schedule with the sender's browser closed (db: server-side tick)
- [x] A missed check-in alerts contacts with her phone off (db: dead-man's switch)
- [x] Offline SOS shows NOT SENT YET with call and SMS fallbacks (unit state machine; offline e2e covers /emergency)
- [x] Double taps / repeated jobs → one incident, no duplicate messages (db)
- [x] Expired or revoked links reveal nothing (db + e2e)
- [x] Permission tests pass for every role (db)
- [x] Unverified places never appear as verified (tier labels; serious report hides)
- [x] Core journeys at 360px. *Keyboard: axe only. en/kn/hi: needs a manual pass.*
- [x] No serious or critical axe violations (e2e, every page)
- [x] Every control is real or labelled Demo / Needs key
- [ ] A fresh clone deploys from the README alone. *The team should verify this on their own accounts.*
- [x] Branding check: RAKSHA everywhere except the neutral discreet and duress screens
