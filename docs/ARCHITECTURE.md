# RAKSHA: Architecture

Status: **Stage 0 draft for approval** (2026-12-07). Nothing here is built yet.

## 1. System overview

```
 Phone (PWA, Next.js client)                     Contact's phone (no account)
 ├─ Service worker (Serwist): shell, /emergency,   ├─ /t/[token] tracking page
 │  SOS screen, numbers, guides, outbox (IndexedDB)├─ /invite/[token]
 └─ Shared client services ──HTTPS──┐              └─ Web Push SW / Telegram app
                                    ▼                         ▲
 Vercel: Next.js server (route handlers, server actions)      │
   validates (Zod), rate-limits, calls Postgres RPCs          │
                                    ▼                         │
 Supabase                                                     │
 ├─ Postgres + PostGIS: tables, RLS, SECURITY DEFINER RPCs    │
 │   state machine functions (server clock = now())           │
 ├─ Realtime: incident & delivery state → sender + tracker    │
 ├─ pg_cron (every 15 s) ─ pg_net ─► Edge Function `dispatch` ─┘
 │   claims jobs FOR UPDATE SKIP LOCKED; sends via providers;
 │   escalates; expires shares; runs journey dead-man checks
 ├─ Edge Function `webhooks` (Telegram updates, provider receipts; signature checked)
 └─ Storage (place/issue photos, EXIF stripped server-side)
```

Main ideas:
- **Postgres is the single source of truth and the scheduler's memory.** Every state change goes through one SQL function (`incident_transition`, `journey_transition`, and so on). Each function checks the transition is allowed, uses `now()`, and writes an append-only `incident_events` row in the same transaction.
- **Sending is asynchronous and durable.** Creating an incident inserts `notifications` rows with status `queued`. The server then pokes `dispatch` straight away so delivery does not wait for the next cron tick. The cron job is the safety net. Delivery and escalation therefore keep working with the sender's phone off.
- **Contacts never get table access.** The tracking and invite pages call SECURITY DEFINER RPCs with the raw token. The RPC hashes the token, checks validity and returns a minimal, purpose-built JSON payload.

## 2. Shared services (one implementation, called by every screen and by voice)

| Service | Client side | Server side |
|---|---|---|
| `incident` | `startSOS()` (idempotency key = UUID made at tap), `cancel`, `end(pin)`, `markSafe(pin)`, local outbox | RPCs `incident_create`, `incident_transition`, `incident_end_with_pin` |
| `location` | fix acquisition (never blocks), last-known cache with age, accuracy, wake lock, sharing banner | `location_post` RPC (rate-limited, accepted only in an active session) |
| `contacts` | list, invite, test alert | `contact_invite`, `invite_accept`, `invite_decline` |
| `notify` | composer previews (M6c) | `NotificationProvider` interface: WebPush, Telegram, Email, SMSGateway (disabled), Mock; each adapter returns `accepted \| failed(retryable?)` |
| `permissions` | readiness checklist (F5) | role checks in RLS and `has_role()` |
| `share` (M5) | RecipientPicker, Stop | `share_start`, `share_stop`, token revoke, expiry job |

## 3. SOS state machine (F1/F5)

```
 draft ──tap──► countdown ──5 s expires (client) / server confirms──► active
   │                │                                                   │
   │                └──Cancel──► cancelled                              ├─contact presses "I'm responding"─► acknowledged
   │                                                                    │                                       │
   └── (never persisted unless countdown ends)                          └──────────── PIN "I'm safe" ───────────┴─► resolved
                                                                         duress PIN ─► stays active, flag duress=true,
                                                                                       UI shows a fake "cancelled" screen
```
- `draft` and `countdown` exist only on the client. The server row is created at countdown expiry with status `active`. This means a cancelled countdown sends nothing and stores nothing. (A setting "notify on countdown start" is out of scope.)
- Allowed server transitions: `active→acknowledged`, `active|acknowledged→resolved` (correct PIN only), `active→cancelled` (only within 30 s of creation, with PIN, after an accidental trigger; contacts receive a "cancelled, false alarm" message). Any other transition raises an exception.
- Idempotency: `unique (user_id, client_key)` on `incidents`. A second tap or a retry returns the existing row. A partial unique index allows only one non-terminal incident per user. A new SOS during an active one opens the existing incident.
- After 5 failed PIN attempts the PIN entry locks with growing delays. The incident **stays active**, so a coerced attempt can never end it. Call 112 stays visible.

## 4. Journey state machine (F6)

```
planned ─start─► active ─arrived/check-in─► completed
                  │ ─extend─► active (new due_at)
                  └ due_at passes ─► overdue (prompt her: push + in-app)
                         └ grace period (default 5 min) passes ─► alerted (server creates incident source='journey', last known location)
                         └ check-in during grace ─► completed
any non-terminal ─cancel(PIN)─► cancelled
```
The `dispatch` job scans `journeys where status in ('active','overdue') and due_at/grace_until <= now()` with `FOR UPDATE SKIP LOCKED`. It needs nothing from the phone.

## 5. Delivery states and what counts as evidence

One `notifications` row per (incident, contact, channel, round). Each provider call writes a `delivery_attempts` row.

| State | Evidence required | Web Push | Telegram | Email | SMS gateway | User-sent `sms:` / share |
|---|---|---|---|---|---|---|
| queued | row exists | ✓ | ✓ | ✓ | ✓ | n/a |
| accepted by provider | provider returned success | push service 201 | `sendMessage` ok | API 2xx | API 2xx | **never** (shown as "You opened SMS app", user-initiated) |
| delivered | channel-specific receipt | the contact's service worker POSTs a signed receipt when the push arrives | **not available** (bots get no delivery receipts) | provider webhook "delivered" (means accepted by the mailbox, not read) | DLR webhook | never |
| link opened | `/t/[token]` fetched by a non-prefetch GET | ✓ | ✓ | ✓ | ✓ | ✓ |
| acknowledged | a human pressed "I'm responding" (POST with the token) | ✓ | ✓ (inline button calls the webhook too) | ✓ | ✓ | ✓ |
| failed | final error or retries exhausted | ✓ | ✓ | ✓ | ✓ | n/a |

The UI never rounds up. If a Telegram message reaches only "accepted", the UI says "Telegram accepted the message". Link previews: `link opened` is recorded only from a JS-executed beacon after page load, but it is still labelled "link opened (may be a preview)" and never treated as acknowledgement.

## 6. Retries, fallback and escalation (dispatch worker)

- Retry schedule per attempt: 0 s, 15 s, 45 s, 2 min, 5 min (max 5). Retries apply only to retryable errors (429, 5xx, timeouts). Permanent errors (403 "bot blocked", 410 push gone) mark the channel unhealthy for that contact and trigger fallback straight away.
- **Fallback**: if a contact has no `delivered`/`acknowledged` on channel A after 60 s, or channel A failed, queue the next enabled channel for that contact.
- **Escalation** (configurable `ack_timeout`, default 3 min; demo 30 s). If nobody has acknowledged:
  1. re-notify all unacknowledged contacts with "Still no response: please open now" (round 2);
  2. alert contacts in the user's *escalation-only* tier, if she set any;
  3. send the user a prompt to call 112, repeated every `ack_timeout` until resolved. The UI never states or implies that anyone else was contacted.
- Concurrency: each tick runs `select … for update skip locked limit N` on due rows, and every send has a unique `(notification_id, attempt_no)`. A duplicate cron run therefore cannot send twice. A provider call that times out *after* the provider accepted is the one gap that cannot be closed. Telegram/Push may then deliver twice, and that is logged and accepted as preferable to not sending.
- pg_net is fire-and-forget, so `dispatch` writes its own heartbeat row. The admin "stuck jobs" panel reads it.

## 7. Offline SOS (M2)

1. At countdown expiry the client writes `{client_key, created_at_device, last_location}` to the IndexedDB outbox, then tries the network.
2. If it fails, the screen shows **NOT SENT YET**, Call 112, and a prefilled `sms:` link listing the verified contacts' numbers (message: name + "needs help" + maps link if a fix exists + time). Tapping it opens her SMS app, and the screen then says "SMS app opened. RAKSHA cannot confirm it was sent".
3. Background Sync (where supported) and the `online` event retry the outbox with the same `client_key`, so there is no duplicate. The server records `device_created_at` and `server_received_at` and shows both to contacts ("triggered 14:02 on her phone, reached RAKSHA 14:09").

## 8. Tokens and links

- 32 random bytes, base64url. Only `sha256(token)` is stored (high entropy, so a fast hash is fine). Tokens are compared in constant time inside the RPC.
- Scope: one token per (contact, incident) or per (recipient, share session). It expires at resolution plus a 15-minute closing view, at share expiry, or on revoke. An invalid token gets the same generic page and status as a missing one.
- Tracking payloads never contain the emergency card unless `incident.status in (active, acknowledged)` and she opted in (M6a).
- `/t/*` and `/invite/*` send `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and `X-Robots-Tag: noindex`.

## 9. Data model (Postgres; every table has `id uuid pk`, `created_at`, `updated_at` unless noted)

### Identity and preferences
| Table | Key columns | Notes / retention |
|---|---|---|
| profiles | user_id fk auth.users, display_name, phone_e164 (optional), language, age_confirmed_18 bool, region_code | Deleted on account deletion |
| preferences | user_id, trigger_style (tap/hold), countdown_s, discreet_default, accessibility_mode, high_contrast, reduced_motion, voice_enabled, quick_actions jsonb, ack_timeout_s | Same |
| pins | user_id, pin_hash (argon2id + server pepper), duress_hash nullable, failed_attempts, locked_until | Same |
| user_roles | user_id, role enum(user, partner, campus_officer, moderator, admin), org_id nullable, granted_by, reason | Only admin RPC writes; nobody can grant themselves a role |
| consents | user_id, purpose enum, version, granted_at, withdrawn_at | Kept 3 y after withdrawal as proof (pseudonymised on deletion) **draft: legal review** |
| devices, push_subscriptions | owner (user_id or contact_id), endpoint, p256dh, auth, ua_summary, last_ok_at, failed_count | Deleted when the endpoint returns 404/410 |

### Contacts
| Table | Key columns | Notes |
|---|---|---|
| trusted_contacts | user_id, name, relationship, language, priority 1–5, tier (immediate/escalation), status (pending/verified/declined/removed), phone_e164, email, telegram_chat_id | Max 5 (enforced by trigger) |
| contact_invites | contact_id, token_hash, expires_at, accepted_at, declined_at | 7-day expiry |
| contact_channels | contact_id, channel enum, enabled, health (ok/failing/unknown), last_ok_at | |

### Incidents and delivery
| Table | Key columns | Notes |
|---|---|---|
| incidents | user_id, client_key, status, source (button/voice/journey/test), is_test, duress, device_created_at, started_at, acknowledged_at, resolved_at, last_location geography(Point), last_accuracy_m, last_fix_at, escalation_level | One non-terminal per user |
| incident_events | incident_id, at, actor_type, actor_id, type, data jsonb | **Append-only** (no UPDATE/DELETE grants; a trigger raises) |
| notifications | incident_id/journey_id/message_id, contact_id, channel, round, status, next_attempt_at, locked_until | |
| delivery_attempts | notification_id, attempt_no, provider, result, provider_ref, error_code, at | No message bodies stored |
| acknowledgements | incident_id, contact_id, at, via (web/telegram) | |
| share_sessions (M5) | user_id, purpose (sos/journey/manual), incident_id/journey_id, started_at, expires_at, stopped_at, stop_pending bool | |
| share_recipients (M5) | session_id, contact_id | Only selected contacts |
| share_tokens | session_id, contact_id, token_hash, expires_at, revoked_at, first_opened_at | |
| location_points | session_id, user_id, captured_at (device), received_at (server), point geography, accuracy_m, battery_pct nullable | **Deleted after 30 days** (configurable 1–90); deleted at once on user request |
| journeys | user_id, destination_label, destination geography nullable, due_at, grace_s, status, share_session_id | 30 days, then destination is nulled |
| emergency_cards (M6a) | user_id, blood_group, allergies_enc, conditions_enc, medicines_enc, notes_enc, share_during_sos bool, consent_id | AES-256-GCM with app key outside DB; reads audited |
| message_templates (M6c) | user_id nullable (null = built-in), key, body per language | |
| battery_alerts (M6d) | session_id, threshold, sent_at | One per session |

### Places and community
| Table | Key columns | Notes |
|---|---|---|
| places | kind (police/hospital/pharmacy/shop/campus_security/safe_place/ngo), name, point geography, address, phone, hours (OSM opening_hours string), source (osm/seed/partner/community), osm_id, tier (public_listing/community_suggestion/verified/partner), verified_until, hidden_reason, last_refreshed_at | GIST index on point |
| place_applications | applicant_user_id, place draft jsonb, offers[] (wait indoors/charge/call), status | |
| place_verifications | place_id, moderator_id, method (visit/phone/document), verified_at, expires_at (+6 months), notes | |
| place_reports | place_id, reporter_id (hidden from moderators by view), severity, category, text | Serious ⇒ place auto-hidden pending review |
| issue_reports | reporter_id, category (lighting/streetlight/…), approx_point (rounded ~100 m), photo_path (EXIF stripped), status, expires_at (90 days) | |
| moderation_actions | moderator_id, target_type, target_id, action, reason (required) | Permanent |
| organisations, organisation_members | org type (campus/ngo/partner), join_code_hash; member user_id, opted_in_alerts | |
| help_points | org_id, place_id | |
| emergency_numbers (M6b) | region_code, number, label per language, source_url, verified_on | Admin-managed, cached offline |
| articles | slug, lang, body_md, source_url, reviewed_on | |
| audit_log | actor_id, action, target, reason, at | Permanent, append-only, no coordinates |

PostGIS: `geography(Point,4326)` with GIST indexes. Nearby search is `ST_DWithin` plus an order by `<->` and a limit.

## 10. Permission matrix (enforced by RLS and RPC checks; each cell has a test)

| Data | Visitor | User (self) | Trusted contact (token) | Partner | Campus officer | Moderator | Admin |
|---|---|---|---|---|---|---|---|
| Public pages, emergency numbers, public places | R | R | R | R | R | R | R+W numbers |
| Own profile, prefs, PIN, card | – | RW | – | own only | own only | own only | – (break-glass with reason, audited) |
| Trusted contacts list | – | RW own | own row via invite token only | – | – | – | – |
| Incident + location | – | R own, create/end via RPC | R the one tied to token, only while valid | – | R **active** incidents of opted-in members of their org; no history, no card | – | aggregate counts only; break-glass audited |
| Emergency card | – | RW own | R only during active SOS if opted in | – | – | – | – |
| Delivery states | – | R own | own ack only | – | – | – | R health aggregates, failed deliveries (no bodies, no coordinates) |
| Places (verified/public) | R | R | R | RW own places/applications | RW campus help points | RW tiers, hide/unhide | RW |
| Place reports / issue reports | – | create; R own status | – | R reports on own places (reporter hidden) | – | RW (reporter identity hidden) | R |
| user_roles | – | R own | – | – | – | – | W via RPC, reason required, cannot target self |
| audit_log | – | – | – | – | – | – | R |

## 11. Endpoints (Next.js route handlers → RPCs; all Zod-validated, authorised and rate-limited)

`POST /api/incidents` (create, idempotent) · `POST /api/incidents/:id/transition` · `POST /api/incidents/:id/end` (PIN) · `POST /api/location` · `POST /api/t/:token/ack` · `POST /api/t/:token/opened` · `GET /api/t/:token` · `POST /api/push/receipt` (signed) · `POST/PATCH/DELETE /api/journeys[/:id]` · `POST /api/contacts/invite` · `POST /api/invite/:token/(accept|decline)` · `POST /api/contacts/:id/test` · `POST /api/shares`, `POST /api/shares/:id/stop` · `GET /api/nearby?lat&lng&kinds` · `POST /api/places/apply` · `POST /api/places/:id/report` · `POST /api/issues` · `POST /api/moderation/:type/:id` · `POST /api/messages` (M6c) · `GET /api/me/export` · `DELETE /api/me` · Edge: `dispatch`, `webhooks/telegram` (secret-token header), `webhooks/email` (signature).

Rate limits come from a Postgres counter table keyed by user or by IP hash. They apply to test alerts, invitations, M6c messages, reports and auth. **A genuine SOS is never rejected.** Past a threshold it is still accepted and flagged for review.

## 12. Privacy, retention, security
- Location is collected only during an SOS, journey or explicit share, always with a visible "Sharing now" banner.
- Nightly retention job: location_points > 30 days; issue_reports past expiry; expired tokens; journeys' destinations after 30 days; delivery_attempts > 90 days. Account deletion cascades (consents pseudonymised; audit_log keeps actor id only).
- Export: JSON + PDF of profile, contacts, incidents, events and location points.
- Headers: strict CSP, HSTS, `Permissions-Policy` limited to geolocation/microphone on self, frame-ancestors none.
- Logs never include coordinates, phone numbers, tokens or message bodies (a logger wrapper redacts them; there is a test).
- Threat model (full version in Stage 9): abusive partner stalking (visible "who can see me" list, share notifications, no hidden sharing *to* anyone); stolen or coerced phone (PIN to end, duress PIN, discreet mode, no card data offline); leaked links (expiry, revoke, minimal payload, noindex); fake safe places (tiers, expiry, reports auto-hide); false reports (rate limits, moderation, no person-targeting); malicious insiders (RLS, break-glass audit, no self-role-grant).

## 13. Browser limits (disclosed on /how-it-works; reasons for a future native app)
No silent SMS. No power-button or hardware trigger. No reliable background or locked-screen location (we use the screen wake lock and "keep this screen open"). iOS Web Push only works for a PWA installed to the Home Screen. Battery Status API is Chromium-only. Web Speech recognition support varies, and Chrome sends audio to Google's servers. No home-screen widget or Quick Settings tile.
