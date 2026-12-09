# RAKSHA

**Safety. Support. Solidarity.**

RAKSHA is a women's safety and emergency alert app, built as an installable, mobile-first web app (PWA). With one tap she can alert the people she trusts, and they get her live location. They open it in any browser without installing anything. Journey check-ins alert her contacts if she does not arrive, and safe places are labelled by how they were checked.

> RAKSHA supplements emergency services and never replaces them. It **does not contact the police or any authority**. In an emergency, call **112**.

This is a Community Project by Computer Science and Engineering students at RNS Institute of Technology (SDGs 5, 11, 16). The synopsis describes an Android app. This build is a PWA, and the app says so openly (see /about and /how-it-works).

| | |
|---|---|
| ![Landing](docs/screenshots/01-landing.png) | ![Alert](docs/screenshots/04-alert-active.png) |
| ![Contact's view](docs/screenshots/05-contact-tracking.png) | ![Seen](docs/screenshots/06-alert-seen.png) |

*Screens at 360 px from the automated tests. Maps are blank here because the test machine has no access to the map tiles.*

## What works, what is simulated, what needs keys

| Capability | Status |
|---|---|
| One-tap / hold SOS with a cancellable countdown, PIN to end it, optional duress PIN | Live |
| Call 112 from every SOS screen, signed in or not, online or not | Live |
| Live location page for contacts (no app, no account), "I've seen this" button | Live |
| Escalation every 15 s on the server (works with her phone off), retries with backoff | Live |
| Journey check-in with server-side dead-man's switch | Live |
| Offline outbox ("NOT SENT YET") plus a prefilled SMS from her own phone | Live |
| Web Push alerts to contacts | Live, **needs VAPID keys** |
| Telegram alerts | Live, **needs a bot token** |
| Email alerts | **Needs key** (Resend) |
| Nearby police, hospitals and pharmacies | Live. Run the OSM import for your area first |
| Safe places (Partner / Verified / Community), moderation, issue reports | Live |
| Voice commands, low-battery alert | **Demo**: browser support varies |
| Simulated channel (marked DEMO) | Testing only, refused in production |
| Automatic SMS, background tracking, widgets, police dispatch | **Not built**: needs native apps, DLT registration or authority partnerships |

The full table with limits is in [docs/SPEC.md §2](docs/SPEC.md) and on the /how-it-works page. Test evidence is in [docs/PROGRESS.md](docs/PROGRESS.md).

## Stack

- **App:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, React Aria Components, next-intl (English, Kannada, Hindi), MapLibre GL with OpenFreeMap tiles, and a hand-written service worker.
- **Backend:** Supabase.
  - Postgres with PostGIS, and row-level security on every table.
  - Auth with a 6-digit email code, plus optional Google sign-in.
  - Storage.
  - `pg_cron` and `pg_net`, which call the `dispatch` and `telegram` Edge Functions.
- **Tests:** Vitest for unit and database tests, Playwright with axe for browser tests.

Architecture, the data model and the state machines are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Decisions are in [docs/DECISIONS.md](docs/DECISIONS.md).

## Run it locally

Requirements: Node 22+, Docker, Git.

```bash
npm install
npx supabase start            # Postgres, Auth, Storage, Edge runtime and Mailpit (http://127.0.0.1:54324)
npx supabase db reset         # applies supabase/migrations and supabase/seed.sql
cp .env.example .env.local    # then fill NEXT_PUBLIC_SUPABASE_ANON_KEY from `npx supabase status`
npm run dev                   # http://localhost:3000
```

Sign in with any email address. The 6-digit code arrives in Mailpit at http://127.0.0.1:54324.

To test alerts without Telegram or Push keys, turn on the **simulated channel**. Messages are marked DEMO and reach no one.

```bash
cp supabase/functions/.env.example supabase/functions/.env   # set RAKSHA_DEMO_MODE=true, DISPATCH_SECRET=<see below>
npx supabase functions serve --env-file supabase/functions/.env
```

```sql
-- in `psql postgresql://postgres:postgres@127.0.0.1:54322/postgres`
update public.app_config set value = 'true' where key = 'demo_mode';
update private.app_secrets set value = 'http://supabase_kong_<project-dir-name>:8000/functions/v1' where key = 'functions_url';
select value from private.app_secrets where key = 'dispatch_secret';   -- put this in DISPATCH_SECRET
```

### Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm test` | Unit tests, plus database tests if local Supabase is running |
| `npm run e2e -- --trace off` | Browser tests at 360 px with axe. Needs `npm run build`, local Supabase and Mailpit |
| `npm run lint` / `npm run typecheck` | Lint and type checks |
| `npm run seed` | Reset the local database (migrations + seed) |
| `npm run icons` | Regenerate the icons from the logo geometry |
| `node scripts/vapid.mjs` | Generate Web Push keys |
| `node scripts/import-osm.mjs <bbox>` | Import police, hospitals and pharmacies from OpenStreetMap |

## Public preview (GitHub Pages)

**https://hansika-517.github.io/women-safety-applIcation-RAKSHA/**

This copy has **no server** (D30). It runs in **device-only mode** (D31):
- **Sign-in:** there are no accounts. "Get started" opens /device, where she enters her name and up to 5 trusted contacts. They are stored only in her browser.
- **SOS:** a cancellable 5-second countdown, then Call 112, "Text all my contacts" and per-contact text and call buttons. Her SMS app opens with the message and her location link, and **she presses send**. RAKSHA marks nothing as sent.
- **Also on the phone:**
  - emergency levels (Unsafe, Caution, Danger)
  - a realistic **fake call** with a ringtone, a caller voice, a timer and in-call controls
  - Safe Journey check-ins
  - shake to alert, and a voice assistant with a safe word
  - text size, high contrast and voice guidance
  - a test alert, and a pinned lock-screen SOS notification (D32)
- **Not available:** automatic alerts, the live tracking page, journeys, places and the rest of the signed-in app. These need the Supabase backend, and those screens say so.

The public pages all work: how it works, emergency numbers, guides, about, privacy and terms. Every push to `main` rebuilds it with `.github/workflows/pages.yml`, which publishes to the `gh-pages` branch. To build it yourself:

```bash
NEXT_PUBLIC_BASE_PATH=/women-safety-applIcation-RAKSHA npm run build:pages   # static site in out/
```

For the full app, follow the steps below.

## Deploy (free tiers)

You need a Supabase project and a Vercel account. Choose the Supabase region **Mumbai (ap-south-1)**.

1. **Database.**
   ```bash
   npx supabase link --project-ref <ref>
   npx supabase db push
   ```
   Then run `supabase/seed.sql` once in the SQL editor. It adds the emergency numbers, message templates and articles.
2. **Auth.**
   - Under Authentication → URL Configuration, set the Site URL to your Vercel URL.
   - Under Email Templates, paste `supabase/templates/magic_link.html` into **Magic Link** and **Confirm signup**. The app asks for the 6-digit code, and the default template sends only a link.
   - The built-in mailer only reaches project team members and sends a few emails an hour. For a pilot, set up custom SMTP (for example Resend) under Authentication → SMTP.
   - Optional: enable Google sign-in and set `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true`.
3. **Edge Functions.**
   ```bash
   cp supabase/functions/.env.example supabase/functions/.env   # fill it in; RAKSHA_ENV=production, RAKSHA_DEMO_MODE=false
   npx supabase secrets set --env-file supabase/functions/.env
   npx supabase functions deploy dispatch --no-verify-jwt
   npx supabase functions deploy telegram --no-verify-jwt
   ```
4. **Web Push.** Run `node scripts/vapid.mjs`. Put `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` in the function secrets, and `NEXT_PUBLIC_VAPID_PUBLIC_KEY` in Vercel.
5. **Connect the scheduler to the functions.** In the SQL editor:
   ```sql
   update private.app_secrets set value = 'https://<ref>.supabase.co/functions/v1' where key = 'functions_url';
   select value from private.app_secrets where key = 'dispatch_secret';      -- must equal DISPATCH_SECRET in the function secrets
   update public.app_config set value = 'https://<your-app>.vercel.app' where key = 'site_url';
   ```
   `pg_cron` now runs every 15 seconds. To check it: `select * from public.job_heartbeats;` should update each minute. The admin page shows the same data.
6. **Telegram.**
   - Create a bot with @BotFather and put `TELEGRAM_BOT_TOKEN` and a random `TELEGRAM_WEBHOOK_SECRET` in the function secrets.
   - Register the webhook:
     ```bash
     curl "https://api.telegram.org/bot<TOKEN>/setWebhook" \
       -d "url=https://<ref>.supabase.co/functions/v1/telegram" -d "secret_token=<TELEGRAM_WEBHOOK_SECRET>"
     ```
   - Run `update public.app_config set value = '<bot_username>' where key = 'telegram_bot_username';`
7. **Email (optional).** Set `RESEND_API_KEY` and `EMAIL_FROM`, then run `update public.app_config set value = 'true' where key = 'email_enabled';`
8. **Vercel.** Import the GitHub repository and set the variables from `.env.example`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, and `NEXT_PUBLIC_RAKSHA_DEMO=false`. Then deploy.
9. **First admin.** Sign in once with the team's email, then in the SQL editor:
   ```sql
   insert into public.user_roles(user_id, role, reason)
   select id, 'admin', 'bootstrap' from auth.users where email = 'team-admin@example.org';
   ```
   From then on, admins grant roles from the /admin page. Every grant needs a reason and is logged.
10. **Places.** Run `SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/import-osm.mjs 12.88,77.42,13.02,77.62` with your area's bounding box. Listings appear as "Public map listing (not checked by RAKSHA)".

Supabase Free **pauses a project after 7 days without activity**. A paused project cannot run escalations or journey timers, so keep the pilot project in use or upgrade it.

## Before a real pilot

- Run the release checklist in [docs/PROGRESS.md](docs/PROGRESS.md) on two real phones: Android Chrome, and iPhone Safari installed to the Home Screen.
- Have native speakers review the Kannada and Hindi text (`src/messages/kn.json`, `hi.json`), which is marked *pending native-speaker review*.
- Have someone qualified review the privacy notice and terms. Both are marked as drafts.
- Check the helpline numbers in the seed against their sources, then click "Mark checked today" on /admin.

## Repository layout

```
src/app            pages (public, signed-in app, /t tracking, /invite)
src/components     UI components (see /styleguide) and app components
src/lib            shared services: incident, location, contacts, delivery, voice, geo
src/messages       en / kn / hi
supabase/          migrations, seed, Edge Functions, email templates
tests/             unit, db (RLS and state machines), e2e (Playwright + axe)
docs/              SPEC, ARCHITECTURE, DECISIONS, PROGRESS, DEMO, screenshots
```

## Licence and data

Map data © OpenStreetMap contributors (ODbL), tiles by OpenFreeMap. Fonts are open source (Bricolage Grotesque, Noto Sans, Noto Sans Kannada, Noto Sans Devanagari).
