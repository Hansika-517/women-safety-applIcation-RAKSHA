# RAKSHA: Product Specification

Status: **Built** (2026-12-08). Section 2 shows the status actually shipped; PROGRESS.md has test evidence.
RAKSHA is an installable, mobile-first **Progressive Web App**. Our synopsis describes an Android app. This build is a PWA, and /about and /how-it-works say so. A native Android companion is a later, optional project (reasons in ARCHITECTURE §13).
RAKSHA supplements emergency services and never replaces them. There is no age gate (D38). On the full version with accounts, people under 18 need a parent's or guardian's consent before signing up.

## 1. Brief conflicts and how we resolve them (please confirm)
| # | Conflict | Proposed resolution |
|---|---|---|
| C1 | The project synopsis (Word document, kept out of the repo because it contains students' personal details) describes (a) an **Android app**, (b) an **automatic SMS fallback**, and (c) in its literature review, apps that **dispatch police**. | (a) Built as an installable PWA, disclosed on /about and /how-it-works. (b) Automatic SMS needs DLT registration in India, so it is *Not built*; instead she can open her own SMS app with a prefilled message (`sms:`), which is never marked sent. (c) No police or authority integration exists; every alert screen says so. |
| C2 | F7 tiers (Suggested/Verified/Partner) vs M3 labels (Verified / Public map listing / Community suggestion). M3 wins. | Four tiers: **Partner** (verified + signed commitment), **Verified** (moderator-checked, method + date, 6-month expiry), **Public map listing (not checked by RAKSHA)** for OSM data, **Community suggestion (unverified)**. Only Partner and Verified appear under "Safe places". |
| C3 | F5 "escalate to the next contact" vs M2 "all selected contacts are notified". | Each contact gets a tier. **Immediate** (default for all) is alerted at once. **Escalation-only** is alerted if nobody acknowledges in time. Escalation also re-notifies everyone else and prompts her to call 112. |
| C4 | F8 voice intents vs M4 intents. M4 wins. | M4 list: start SOS, call 112, call a named contact, share my location, stop sharing, I am safe, find help. |
| C5 | Issue reporting is in §5 (after F1–F8) but marked mandatory under M3. | We build it in Stage 6 with M3. |
| C6 | §9 table list omits module tables. | Added: preferences, pins, contact_channels, share_sessions, share_recipients, emergency_cards, emergency_numbers, message_templates, battery_alerts (ARCHITECTURE §9). |
| C7 | M6a (Stage 2) is shown on the tracking page, which is built in Stage 4. | Stage 2 builds the form, storage, encryption and preview. Stage 4 adds display on /t and its tests. |
| C8 | Logo approval is required "before building other pages" but layouts are part of Stage 1. | Stage 1 stops halfway for logo and token approval, then continues with layouts. |
| C9 | "Delivered" is requested as a state, but Telegram bots get no delivery receipts. | Telegram can only ever reach "accepted by Telegram". Web Push "delivered" comes from a receipt the contact's service worker sends (ARCHITECTURE §5). |
| C10 | The acceptance test "escalation with the sender's browser closed" and the dead-man's switch both need a reliable scheduler. Vercel Hobby cron runs **once per day**. | All scheduling runs on Supabase pg_cron (every 15 s) + pg_net + Edge Function. |
| C11 | Supabase Free **pauses a project after 7 days of low activity**. A paused project cannot run the dead-man's switch. | This is acceptable for the pilot and the demo if the project stays in use. Before any real-world use, upgrade to a paid plan. /how-it-works states this risk while we are on the free plan. |
| C12 | Email sign-in with Supabase's built-in mailer **only delivers to project team members** and is limited to a few emails an hour. | For testers: Google sign-in + adding testers to the Supabase team. For real users: custom SMTP (Needs key, e.g. Brevo free tier). |

## 2. Capability status table (also rendered at /how-it-works)
Class: WEB / NATIVE / EXTERNAL / DEMO. Status: **Live**, **Needs key**, **Demo**. As built on 2026-12-08, the "Target status" column is the shipped status. The same table is rendered from `src/lib/capabilities.ts` at /how-it-works.

| Capability | Class | Target status | Limits shown to users |
|---|---|---|---|
| One-tap / hold SOS with countdown (F1, M1) | WEB | Live | Haptics only where supported |
| Call 112 / any number (tel:) | WEB | Live | Opens the dialer; RAKSHA cannot confirm a call |
| Web Push alerts to contacts | WEB, EXTERNAL | Live | iOS: contact must install RAKSHA to Home Screen (iOS 16.4+) |
| Telegram bot alerts | EXTERNAL | Live (needs bot token from us) | Contact must press Start once; no delivery receipts |
| Email alerts | EXTERNAL | Needs key | Needs SMTP/API key, usually a verified domain |
| Automated SMS | EXTERNAL, NATIVE | Needs key, shipped **disabled** | India requires DLT registration of entity + templates |
| User-sent SMS (`sms:` link) and share sheet | WEB | Live | She must press Send; never marked "sent" by RAKSHA |
| Device-only mode (`/device`, no account, no server) | WEB | Live | Used when the copy has no server (GitHub Pages). Name, up to 5 contacts and settings are stored in the browser. Emergency levels and hold-to-send; the countdown is set in Settings and Danger starts at once. Then her SMS app opens with the message and an OpenStreetMap link. Also: Safe Journey on the phone, fake call, shake, safe word, voice assistant and a lock-screen SOS notification. Nothing is automatic, and there is no tracking page for contacts (D31, D32) |
| Self-defense moves (`/self-defense`, `/device/self-defense`) | WEB | Live | Swipeable cards for Palm Strike, Wrist Escape and Knee Strike: an animated line illustration, a title and three steps each, in en/kn/hi. Opened from the Help (?) menu in the phone app, the website navigation and More. A non-modal intro sheet (Watch now / Later / Don't show again) appears from the second visit; Later asks again after 24 hours. The service worker caches the pages and their scripts for offline use (D36) |
| Live location tracking page (F2) | WEB | Live | Updates only while her screen is open |
| Background / locked-screen location | NATIVE | Not available | Browser limit |
| Escalation and retries (F5, M2) | WEB, EXTERNAL | Live | Server-side; free-plan pause risk (C11) |
| Offline SOS outbox | WEB | Live | Shows NOT SENT YET until the server confirms |
| Journey check-in dead-man's switch (F6) | WEB | Live | Route deviation is not detected |
| Nearby help (F4) | WEB, EXTERNAL | Live | OSM data, refreshed date shown; unverified labelled |
| Safe places network (F7, M3) | WEB | Live | A listing never guarantees safety |
| Voice assistant (F8, M4) | WEB, DEMO | Demo until tested per language on real devices | Browser may send audio to its speech service; Firefox unsupported |
| Privacy-first sharing (M5) | WEB | Live | Recipients may already have seen positions |
| Emergency info card (M6a) | WEB | Live | Self-reported |
| Quick emergency dial (M6b) | WEB | Live | Numbers verified on listed date |
| Predefined messages (M6c) | WEB, EXTERNAL | Live on Push/Telegram | |
| Low-battery alert (M6d) | WEB, DEMO | Demo | Chromium only; only while the app is open |
| Accessibility mode (M6e) | WEB | Live | |
| Home-screen widget, Quick Settings tile, power-button trigger | NATIVE | Not built | Future Android companion |
| PWA shortcut to SOS | WEB | Live where supported (Android Chrome) | |
| Police / NGO integration | — | **Not built** | RAKSHA never contacts authorities |
| MockProvider | DEMO | Dev only | Visible DEMO banner; refused in production builds |

## 3. Sitemap and page specs
Every page has the states **loading, empty, error, offline and permission-denied**. The table lists what is specific to each page. Each page gets a full spec in §4 before its stage starts.

| Route | Purpose | Primary action | Data | Who | Specific states |
|---|---|---|---|---|---|
| `/` | Explain RAKSHA honestly | Get started / Try the demo (labelled DEMO, runs on mock data only) | static | all | — |
| `/how-it-works` | Status table and limits | — | §2 table | all | — |
| `/places` | Public directory of help | Call / Directions | places (public tiers) | all | location denied → area search; map fails → list |
| `/learn`, `/learn/[slug]` | Offline guides | Read | articles | all | cached copy labelled with date |
| `/privacy`, `/terms` | Draft legal text (marked "draft, needs qualified review") | — | static | all | — |
| `/about` | Project, PWA vs Android, what we refuse to build and why | — | static | all | — |
| `/emergency` | Static numbers, works offline | Tap a number | emergency_numbers (cached) | all | offline → cached list with verified date |
| `/sign-in` | Email OTP / Google | Sign in | auth | visitor | SMTP limited → explain |
| `/onboarding` | Language and consent (required), profile, PIN, contacts, permissions with reasons, drill | Continue / Skip | profile, prefs | user | each step skippable except consent |
| `/home` | SOS, start journey, readiness line, nearby help | SOS | prefs, readiness, nearest 3 | user | signed out → Call 112 + sign-in |
| `/sos/[id]` | Active alert | Call 112 / I'm safe | incident, deliveries (Realtime) | owner | NOT SENT YET, no location, location stale, duress (neutral), discreet |
| `/journey`, `/journey/[id]` | Plan and run a journey | Start / Check in / Extend | journeys | owner | overdue prompt, alerted |
| `/nearby` | Personal map and list of help | Call / Directions | places | user | as /places |
| `/contacts` | Manage up to 5 contacts | Invite / Send test | contacts, invites, channel health | owner | Pending / Verified / Declined |
| `/readiness` | Checklist with fixes | Fix item | derived | owner | — |
| `/history` | Timeline, notes, PDF export | Export | incidents, events | owner | — |
| `/settings` | Language, trigger, PIN, privacy, who can see me, channels, data export and delete, accessibility | Save | prefs | owner | — |
| `/t/[token]` | Contact tracking, no login | I'm responding / Call her / Call 112 | RPC payload | token holder | expired/revoked = generic "link not available"; stale position; resolved |
| `/invite/[token]` | Explain what they will receive; accept/decline; connect Push/Telegram | Accept | RPC payload | token holder | expired |
| `/partner/apply`, `/partner/places` | Apply and manage places | Submit | applications, places | user / partner | pending review |
| `/campus` | Active opted-in member alerts, help points | Open alert | org view | campus officer | no alerts |
| `/moderate` | Queues | Approve / Reject (reason required) | applications, reports, issues | moderator | empty queue |
| `/admin` | Roles, numbers, articles, channel health, stuck jobs, metrics | — | aggregates | admin | — |
| `/styleguide` | Tokens and components (dev and review) | — | — | all (noindex) | — |
| `/discreet` | Neutral screen (no RAKSHA branding) | — | — | owner | — |

Mobile navigation: bottom bar **Home · Journey · Places (→ /nearby) · Contacts · More**, with a persistent SOS control. Desktop: slim side rail.

## 4. Detailed page specs
To be written per stage, before building each page. Stage 1 writes `/styleguide`, `/emergency`, `/`, `/how-it-works`.

## 5. Design system (draft tokens: contrast measured 2026-12-07, WCAG 2.x ratio)

| Token | Light | Dark | Measured |
|---|---|---|---|
| ink (text, primary surface) | #1F1B3A | #F3EFE7 on bg #14122A | 15.40 / 15.93 |
| paper (bg) | #FAF7F2 | #14122A | — |
| muted text | #5B5670 | #B9B4CC | 6.53 / 9.10 |
| marigold (fills, highlights) | #F2A93B | #F2A93B | **1.87 on paper: fails even 3:1**, 8.24 on ink, 9.14 on dark bg |
| marigold-deep (new: marigold text/icons on light) | #8A5A0B | — | 5.54 |
| teal (safe/confirmed) | #146C63 | #4FC3B3 | 5.86 / 8.51; white on teal 6.26 |
| alert (SOS only) | #C62828 | #FF6B5E (text) / #C62828 (button) | 5.26; white on alert 5.62 |

Rules that follow from the measurements: on light backgrounds Marigold is used **only as a fill with Ink text on it** (8.24), never as text, icon or focus ring. Focus ring: 3px Ink on light, 3px Marigold on dark.
Type: Bricolage Grotesque (display, Latin only), Noto Sans / Noto Sans Kannada / Noto Sans Devanagari (text), body 16px min, line height 1.5 (1.6 for Indic scripts). Spacing on a 4px scale. Radius 12 (cards), 999 (SOS). Motion 150–250 ms ease-out; `prefers-reduced-motion` turns it off.
Signature: the **path line**, a 3px Ink/Marigold route line with nodes. StatusPath uses it for delivery states (queued → accepted → delivered → opened → acknowledged), journeys and onboarding progress.
Logo: "her, protected" (D34, replaces the Stage 1 "open circle of care"). A shield in ink holds a woman's figure in marigold, and her shoulders meet the shield's base. The outline is thicker below 24px. It is original SVG (`src/lib/logo.ts`), shown on /styleguide.

## 6. Acceptance criteria
As listed in the brief, §18 (copied into PROGRESS.md as the release checklist), plus each module's ten points.
