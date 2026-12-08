# RAKSHA demo script (about 10 minutes)

Use this script for the project review or a viva. It runs entirely on test data. The **simulated channel** marks every message DEMO and sends nothing to anyone. The app shows a DEMO banner while `NEXT_PUBLIC_RAKSHA_DEMO=true`.

## Setup (before the audience arrives)

1. Start the local stack and the functions with demo mode on, as described in the README under "Run it locally". Alternatively, use a hosted *staging* project with `RAKSHA_DEMO_MODE=true` and `RAKSHA_ENV` not set to `production`.
2. Phone A is **the user**. Sign in and finish onboarding (name, 18+ confirmation, SOS PIN).
3. Phone B is **the trusted contact**. It needs no account.
4. On phone A, add phone B's owner as a contact. Open the invitation link on phone B and accept it. If you have a VAPID key, turn on push on phone B as well.
5. Open /readiness on phone A. Every check should be green, or show an honest explanation.

## Script

| Step | Do | Point out |
|---|---|---|
| 1 | Show the landing page and /how-it-works | Every capability is labelled Live, Needs key or Demo. RAKSHA **never contacts the police**: Call 112 is always one tap away. |
| 2 | Phone A: press SOS | A 5-second countdown, which she can cancel. Call 112 stays on screen. |
| 3 | Let the countdown finish | The alert screen shows per-contact status: *Queued → Sent → Seen*. Each state appears only with evidence. |
| 4 | Phone B: open the link (DEMO message or push) | Live location, accuracy circle, "last update N s ago". No app and no account needed. |
| 5 | Phone B: tap "I've seen this" | Phone A shows **Seen** for that contact within seconds. |
| 6 | Phone A: turn on airplane mode, then press SOS | The "NOT SENT YET" outbox and a prefilled SMS from her own phone. It is sent automatically when she is back online. |
| 7 | Phone A: end the alert with the PIN | Her contacts see "{name} marked themselves safe". The link stops sharing location. |
| 8 | Start a journey with a 2-minute check-in and don't check in | The **server** escalates even if phone A is switched off. It is a dead-man's switch. |
| 9 | Show /discreet and the duress PIN (optional) | The screens are brand-neutral. A duress PIN "ends" the alert on screen while contacts keep receiving it. |
| 10 | Show /places and /emergency | Places are labelled Partner, Verified, Community or Public listing. Helpline numbers show their source and the date they were checked. |

## Things to say honestly

- Alerts reach contacts through Web Push, Telegram, email (if configured) and her own SMS app. **Automatic SMS is not built.** It needs DLT registration in India.
- Background tracking stops when the browser is closed. A native app would be needed for that.
- The Kannada and Hindi text is pending review by native speakers.
- RAKSHA supplements 112. It does not replace it.
