-- RAKSHA: places, safe-place network, moderation, issue reports, organisations, directory, articles.

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  kind text not null check (kind in ('campus','ngo','business')),
  join_code_hash text unique,
  verified_method text,
  verified_at timestamptz,
  website text,
  phone text,
  services text,
  created_at timestamptz not null default now()
);

create table public.organisation_members (
  org_id uuid not null references public.organisations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  opted_in_alerts boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
alter table public.user_roles add constraint user_roles_org_fk foreign key (org_id) references public.organisations(id) on delete cascade;

create table public.places (
  id uuid primary key default gen_random_uuid(),
  kind public.place_kind not null,
  name text not null check (char_length(name) between 1 and 160),
  point extensions.geography(Point, 4326) not null,
  address text,
  phone text,
  hours text, -- OSM opening_hours syntax or free text
  offers text[] not null default '{}', -- wait_indoors, charge_phone, make_call
  source text not null check (source in ('osm','seed','partner','community','campus')),
  source_ref text, -- e.g. osm node/way id
  tier public.place_tier not null default 'public_listing',
  verified_until timestamptz,
  partner_commitment_at timestamptz,
  owner_user_id uuid references auth.users(id) on delete set null,
  org_id uuid references public.organisations(id) on delete set null,
  hidden boolean not null default false,
  hidden_reason text,
  last_refreshed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, source_ref)
);
create index places_point on public.places using gist(point);
create trigger places_touch before update on public.places for each row execute function private.touch_updated_at();

create table public.place_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('partner_application','community_suggestion')),
  place_kind public.place_kind not null,
  name text not null check (char_length(name) between 2 and 160),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  address text check (char_length(address) <= 300),
  phone text check (char_length(phone) <= 30),
  hours text check (char_length(hours) <= 200),
  offers text[] not null default '{}',
  contact_person text check (char_length(contact_person) <= 80),
  commitment_accepted boolean not null default false,
  status public.moderation_status not null default 'pending',
  moderator_note text,
  place_id uuid references public.places(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger place_applications_touch before update on public.place_applications for each row execute function private.touch_updated_at();

create table public.place_verifications (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places(id) on delete cascade,
  moderator_id uuid references auth.users(id) on delete set null,
  method text not null check (method in ('visit','phone','document')),
  verified_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '6 months',
  notes text
);

create table public.place_reports (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places(id) on delete cascade,
  reporter_id uuid references auth.users(id) on delete set null,
  category text not null check (category in ('closed','wrong_info','unsafe','refused_help','other')),
  serious boolean not null default false,
  details text check (char_length(details) <= 1000),
  status public.moderation_status not null default 'pending',
  created_at timestamptz not null default now()
);

create table public.issue_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users(id) on delete set null,
  category text not null check (category in ('poor_lighting','broken_streetlight','unsafe_footpath','no_shelter','other')),
  approx_point extensions.geography(Point, 4326) not null, -- rounded to ~100 m before storing
  details text check (char_length(details) <= 500),
  photo_path text,
  status public.moderation_status not null default 'pending',
  expires_at timestamptz not null default now() + interval '90 days',
  created_at timestamptz not null default now()
);

create table public.moderation_actions (
  id bigint generated always as identity primary key,
  moderator_id uuid references auth.users(id) on delete set null,
  target_type text not null,
  target_id uuid not null,
  action text not null,
  reason text not null check (char_length(reason) between 3 and 500),
  at timestamptz not null default now()
);

create table public.help_points (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations(id) on delete cascade,
  place_id uuid not null references public.places(id) on delete cascade,
  unique (org_id, place_id)
);

create table public.emergency_numbers (
  id uuid primary key default gen_random_uuid(),
  region_code text not null, -- 'IN' for national, 'IN-KA' for Karnataka
  number text not null check (number ~ '^[0-9+ ]{3,16}$'),
  label jsonb not null, -- {"en": "...", "kn": "...", "hi": "..."}
  description jsonb not null default '{}',
  sort int not null default 0,
  source_url text not null,
  verified_on date not null,
  unique (region_code, number)
);

create table public.articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  lang public.lang not null,
  title text not null,
  summary text not null,
  body_md text not null,
  source_url text not null,
  reviewed_on date not null,
  published boolean not null default true,
  unique (slug, lang)
);
