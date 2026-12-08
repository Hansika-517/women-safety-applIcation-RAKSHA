-- RAKSHA core schema: extensions, enums, identity, preferences, roles, consents.
-- Every table has RLS enabled (see 20261208000006_rls.sql).

create extension if not exists postgis with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Secrets used by SECURITY DEFINER functions only. Never exposed through the API.
create table private.app_secrets (
  key text primary key,
  value text not null
);
insert into private.app_secrets(key, value) values
  ('pin_pepper', encode(extensions.gen_random_bytes(32), 'hex')),
  ('token_hmac', encode(extensions.gen_random_bytes(32), 'hex')),
  ('receipt_hmac', encode(extensions.gen_random_bytes(32), 'hex')),
  ('card_key', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict do nothing;

create or replace function private.secret(k text) returns text
language sql stable security definer set search_path = '' as
$$ select value from private.app_secrets where key = k $$;

-- Enums ---------------------------------------------------------------
create type public.app_role as enum ('user','partner','campus_officer','moderator','admin');
create type public.lang as enum ('en','kn','hi');
create type public.contact_status as enum ('pending','verified','declined','removed');
create type public.contact_tier as enum ('immediate','escalation');
create type public.channel as enum ('push','telegram','email','sms_gateway','mock');
create type public.incident_status as enum ('active','acknowledged','resolved','cancelled');
create type public.incident_source as enum ('button','voice','journey','drill');
create type public.notification_kind as enum (
  'sos','sos_escalation','sos_resolved','sos_cancelled','journey_prompt','journey_overdue',
  'share_started','share_stopped','test','message','battery_low','invite');
create type public.notification_status as enum ('queued','retry','sending','accepted','delivered','failed','skipped');
create type public.journey_status as enum ('active','overdue','alerted','completed','cancelled');
create type public.share_purpose as enum ('sos','journey','manual');
create type public.place_kind as enum ('police','hospital','pharmacy','shop','campus_security','safe_place','ngo','other');
create type public.place_tier as enum ('public_listing','community_suggestion','verified','partner');
create type public.moderation_status as enum ('pending','approved','rejected','needs_info','suspended');

-- Utility ---------------------------------------------------------------
create or replace function private.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- Identity ---------------------------------------------------------------
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  phone_e164 text check (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  language public.lang not null default 'en',
  region_code text not null default 'IN-KA',
  age_confirmed_18 boolean not null default false,
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles for each row execute function private.touch_updated_at();

create table public.preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  trigger_style text not null default 'tap' check (trigger_style in ('tap','hold')),
  countdown_s int not null default 5 check (countdown_s between 3 and 10),
  discreet_default boolean not null default false,
  accessibility_mode boolean not null default false,
  high_contrast boolean not null default false,
  reduced_motion boolean not null default false,
  voice_enabled boolean not null default false,
  ack_timeout_s int not null default 180 check (ack_timeout_s between 30 and 1800),
  retention_days int not null default 30 check (retention_days between 1 and 90),
  share_card_during_sos boolean not null default false,
  quick_actions jsonb not null default '["call112","contacts","share"]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger preferences_touch before update on public.preferences for each row execute function private.touch_updated_at();

-- PINs: bcrypt (pgcrypto) over pin || server pepper. Never readable by clients.
create table private.pins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pin_hash text not null,
  duress_hash text,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  org_id uuid,
  granted_by uuid references auth.users(id) on delete set null,
  reason text not null,
  created_at timestamptz not null default now(),
  unique (user_id, role, org_id)
);

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  purpose text not null check (purpose in ('core_service','location_during_sessions','emergency_card','voice','campus_alerts')),
  version text not null,
  granted_at timestamptz not null default now(),
  withdrawn_at timestamptz
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  contact_id uuid, -- FK added in contacts migration
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  ua_summary text,
  last_ok_at timestamptz,
  failed_count int not null default 0,
  created_at timestamptz not null default now(),
  check ((user_id is null) <> (contact_id is null))
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  target_type text,
  target_id text,
  reason text,
  at timestamptz not null default now()
);

-- Role helpers ---------------------------------------------------------------
create or replace function public.has_role(r public.app_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role = r)
$$;

-- New user bootstrap ----------------------------------------------------------
create or replace function private.on_auth_user_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(user_id, display_name)
    values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(coalesce(new.email,''),'@',1)))
    on conflict do nothing;
  insert into public.preferences(user_id) values (new.id) on conflict do nothing;
  insert into public.user_roles(user_id, role, reason) values (new.id, 'user', 'signup') on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.on_auth_user_created();

-- Rate limiting (never used to reject a genuine SOS) ---------------------------
create table private.rate_counters (
  key text not null,
  window_start timestamptz not null,
  count int not null default 0,
  primary key (key, window_start)
);
create or replace function private.rate_ok(k text, window_s int, max_n int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare ws timestamptz := to_timestamp(floor(extract(epoch from now()) / window_s) * window_s);
        n int;
begin
  insert into private.rate_counters(key, window_start, count) values (k, ws, 1)
    on conflict (key, window_start) do update set count = private.rate_counters.count + 1
    returning count into n;
  return n <= max_n;
end $$;
