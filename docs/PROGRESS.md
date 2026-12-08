# RAKSHA: Progress

Last updated: 2026-12-07. Current stage: **0 (plan) complete, awaiting approval.**
Next step: once the plan is approved, start Stage 1. Scaffold Next.js, add tokens, logo SVGs and /styleguide, then **stop for logo approval**.

## Stages
| Stage | Scope | Modules | Status |
|---|---|---|---|
| 0 | Plan and documents | — | done, awaiting approval |
| 1 | Scaffold, tokens, logo, styleguide (stop for approval), layouts, i18n, CI | M6e foundations, M6b | not started |
| 2 | Schema, RLS, auth, roles, onboarding | M6a (form, storage) | not started |
| 3 | Contacts, invitations, notification providers | M6c | not started |
| 4 | SOS, reliability, tracking page, live sharing | M1, M2, M5, M6a display | not started |
| 5 | Journey companion | M6d | not started |
| 6 | Nearby, Safe Places, moderation, issue reporting | M3 | not started |
| 7 | Voice, privacy centre, PWA/offline | M4, M6e complete | not started |
| 8 | Admin, then supporting features (§5) | — | not started |
| 9 | Hardening, a11y, tests, deployment, DEMO.md | — | not started |

## Features
| Feature | Status | Live / Needs key / Demo | Tests | Known issues |
|---|---|---|---|---|
| F1 One-tap SOS | not started | target Live | — | — |
| F2 Live location | not started | target Live | — | screen must stay open |
| F3 Trusted contacts | not started | target Live | — | — |
| F4 Help nearby | not started | target Live | — | — |
| F5 Reliability system | not started | target Live | — | free-plan pause risk (SPEC C11) |
| F6 Journey companion | not started | target Live | — | — |
| F7 Safe Places | not started | target Live | — | — |
| F8 Voice + privacy | not started | voice Demo, privacy Live | — | — |
| M1–M6e | not started | see SPEC §2 | — | — |

## Release checklist (brief §18)
- [ ] One tap + countdown → contact receives on a Live channel and opens tracking without signing in
- [ ] Sender sees acknowledgement within 5 s
- [ ] Escalation on schedule with sender's browser closed
- [ ] Missed check-in alerts contacts with phone off
- [ ] Offline SOS says NOT SENT with call and SMS fallbacks
- [ ] Double taps / repeated jobs → one incident, no duplicate messages
- [ ] Expired or revoked links reveal nothing
- [ ] Permission tests pass for every role
- [ ] Unverified places never appear as verified
- [ ] Core journeys at 360px, keyboard, en/kn/hi
- [ ] No critical axe violations
- [ ] Every control is real or labelled Demo / Needs key
- [ ] Fresh clone deploys from README alone
- [ ] Branding check: RAKSHA everywhere except neutral screens; no other product name in repo
