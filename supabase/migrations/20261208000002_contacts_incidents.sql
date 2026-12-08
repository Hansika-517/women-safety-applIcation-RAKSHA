-- RAKSHA: trusted contacts, incidents, delivery, sharing, journeys, emergency card, messages.

create table public.trusted_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  relationship text check (char_length(relationship) <= 40),
  language public.lang not null default 'en',
  priority int not null default 1 check (priority between 1 and 5),
  tier public.contact_tier not null default 'immediate',
  status public.contact_status not null default 'pending',
  phone_e164 text check (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  email text check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  telegram_chat_id bigint,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.trusted_contacts(user_id);
create trigger trusted_contacts_touch before update on public.trusted_contacts for each row execute function private.touch_updated_at();

create or replace function private.enforce_max_contacts() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.trusted_contacts where user_id = new.user_id and status <> 'removed') >= 5 then
    raise exception 'RAKSHA_MAX_CONTACTS' using hint = 'A maximum of five trusted contacts is allowed';
  end if;
  return new;
end $$;
create trigger trusted_contacts_max before insert on public.trusted_contacts for each row execute function private.enforce_max_contacts();

alter table public.push_subscriptions
  add constraint push_subscriptions_contact_fk foreign key (contact_id) references public.trusted_contacts(id) on delete cascade;

create table public.contact_invites (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.trusted_contacts(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  declined_at timestamptz,
  created_at timestamptz not null default now()
);

-- Channel health per contact and channel.
create table public.contact_channels (
  contact_id uuid not null references public.trusted_contacts(id) on delete cascade,
  channel public.channel not null,
  health text not null default 'unknown' check (health in ('ok','failing','unknown')),
  last_ok_at timestamptz,
  last_error text,
  primary key (contact_id, channel)
);

-- Sharing (M5) -------------------------------------------------------------
create table public.share_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  purpose public.share_purpose not null,
  started_at timestamptz not null default now(),
  expires_at timestamptz,
  stopped_at timestamptz,
  battery_alert_threshold int check (battery_alert_threshold between 5 and 50),
  battery_alert_sent_at timestamptz,
  last_battery_pct int,
  created_at timestamptz not null default now()
);
create index on public.share_sessions(user_id) where stopped_at is null;

create table public.share_recipients (
  session_id uuid not null references public.share_sessions(id) on delete cascade,
  contact_id uuid not null references public.trusted_contacts(id) on delete cascade,
  primary key (session_id, contact_id)
);

-- The raw token is never stored: it is HMAC(secret, id) recomputed server-side when
-- a message is composed. Only sha256(token) is stored for lookup.
create table public.share_tokens (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.share_sessions(id) on delete cascade,
  contact_id uuid not null references public.trusted_contacts(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz,
  revoked_at timestamptz,
  first_opened_at timestamptz,
  created_at timestamptz not null default now(),
  unique (session_id, contact_id)
);

create table public.location_points (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.share_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  captured_at timestamptz not null,
  received_at timestamptz not null default now(),
  point extensions.geography(Point, 4326) not null,
  accuracy_m real check (accuracy_m >= 0),
  battery_pct int check (battery_pct between 0 and 100)
);
create index on public.location_points(session_id, captured_at desc);
create index on public.location_points(received_at);

-- Incidents ---------------------------------------------------------------
create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_key uuid not null,
  status public.incident_status not null default 'active',
  -- What the owner's own device is shown. Differs from status only after a duress PIN.
  display_status public.incident_status not null default 'active',
  source public.incident_source not null default 'button',
  is_test boolean not null default false,
  duress boolean not null default false,
  share_session_id uuid references public.share_sessions(id) on delete set null,
  journey_id uuid,
  device_created_at timestamptz,
  started_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  resolved_at timestamptz,
  escalation_level int not null default 0,
  next_escalation_at timestamptz,
  last_point extensions.geography(Point, 4326),
  last_accuracy_m real,
  last_fix_at timestamptz,
  notes text check (char_length(notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, client_key)
);
create unique index incidents_one_open on public.incidents(user_id) where status in ('active','acknowledged');
create index incidents_escalation_due on public.incidents(next_escalation_at) where status = 'active';
create trigger incidents_touch before update on public.incidents for each row execute function private.touch_updated_at();

create table public.incident_events (
  id bigint generated always as identity primary key,
  incident_id uuid not null references public.incidents(id) on delete cascade,
  at timestamptz not null default now(),
  actor_type text not null check (actor_type in ('user','contact','system','campus')),
  actor_id uuid,
  type text not null,
  data jsonb not null default '{}'
);
create index on public.incident_events(incident_id, at);

create or replace function private.forbid_change() returns trigger language plpgsql as $$
begin
  -- Allow deletion only via cascade from account deletion (incident row gone).
  if tg_op = 'DELETE' and not exists (select 1 from public.incidents where id = old.incident_id) then
    return old;
  end if;
  raise exception 'RAKSHA_APPEND_ONLY';
end $$;
create trigger incident_events_append_only before update or delete on public.incident_events
  for each row execute function private.forbid_change();

create table public.acknowledgements (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  contact_id uuid not null references public.trusted_contacts(id) on delete cascade,
  via text not null check (via in ('web','telegram')),
  at timestamptz not null default now(),
  unique (incident_id, contact_id)
);

-- Journeys (F6) ---------------------------------------------------------------
create table public.journeys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  destination_label text check (char_length(destination_label) <= 120),
  destination extensions.geography(Point, 4326),
  status public.journey_status not null default 'active',
  started_at timestamptz not null default now(),
  due_at timestamptz not null,
  grace_s int not null default 300 check (grace_s between 60 and 3600),
  grace_until timestamptz,
  completed_at timestamptz,
  share_session_id uuid references public.share_sessions(id) on delete set null,
  incident_id uuid references public.incidents(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index journeys_due on public.journeys(due_at) where status in ('active','overdue');
create unique index journeys_one_open on public.journeys(user_id) where status in ('active','overdue');
create trigger journeys_touch before update on public.journeys for each row execute function private.touch_updated_at();
alter table public.incidents add constraint incidents_journey_fk foreign key (journey_id) references public.journeys(id) on delete set null;

create table public.journey_contacts (
  journey_id uuid not null references public.journeys(id) on delete cascade,
  contact_id uuid not null references public.trusted_contacts(id) on delete cascade,
  primary key (journey_id, contact_id)
);

-- Predefined messages (M6c) ------------------------------------------------------
create table public.message_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade, -- null = built-in
  key text not null,
  body jsonb not null, -- {"en": "...", "kn": "...", "hi": "..."}
  created_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  include_location boolean not null default false,
  point extensions.geography(Point, 4326),
  accuracy_m real,
  fix_at timestamptz,
  created_at timestamptz not null default now()
);

-- Notifications and attempts -------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade, -- owner (the woman)
  kind public.notification_kind not null,
  channel public.channel not null,
  contact_id uuid references public.trusted_contacts(id) on delete cascade, -- null => to the owner herself
  incident_id uuid references public.incidents(id) on delete cascade,
  journey_id uuid references public.journeys(id) on delete cascade,
  share_session_id uuid references public.share_sessions(id) on delete cascade,
  message_id uuid references public.messages(id) on delete cascade,
  share_token_id uuid references public.share_tokens(id) on delete set null,
  round int not null default 0,
  is_test boolean not null default false,
  status public.notification_status not null default 'queued',
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  locked_until timestamptz,
  accepted_at timestamptz,
  delivered_at timestamptz,
  failed_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- No duplicate sends of the same logical message.
create unique index notifications_dedupe on public.notifications
  (kind, channel, coalesce(contact_id, '00000000-0000-0000-0000-000000000000'::uuid),
   coalesce(incident_id, journey_id, share_session_id, message_id, '00000000-0000-0000-0000-000000000000'::uuid), round);
create index notifications_due on public.notifications(next_attempt_at) where status in ('queued','retry','sending');
create index on public.notifications(incident_id);
create trigger notifications_touch before update on public.notifications for each row execute function private.touch_updated_at();

create table public.delivery_attempts (
  id bigint generated always as identity primary key,
  notification_id uuid not null references public.notifications(id) on delete cascade,
  attempt_no int not null,
  provider text not null,
  result text not null check (result in ('accepted','failed','skipped')),
  provider_ref text,
  error_code text,
  at timestamptz not null default now(),
  unique (notification_id, attempt_no)
);

-- Emergency card (M6a): sensitive fields encrypted with pgp_sym_encrypt.
create table public.emergency_cards (
  user_id uuid primary key references auth.users(id) on delete cascade,
  blood_group text check (blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-','unknown')),
  allergies_enc bytea,
  conditions_enc bytea,
  medicines_enc bytea,
  notes_enc bytea,
  consent_id uuid references public.consents(id),
  updated_at timestamptz not null default now()
);

-- Dispatcher heartbeat (admin "stuck jobs").
create table public.job_heartbeats (
  job text primary key,
  last_run_at timestamptz not null,
  last_result jsonb
);
