-- =============================================================================
-- UMMABot · Migration 1 · Core schema
-- Tables, enums, constraints and indexes. Security (RLS) is in migration 2.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists btree_gist with schema extensions;
create extension if not exists citext with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('student', 'counsellor', 'admin');
create type public.account_status as enum ('active', 'deactivated');
create type public.counselling_reason as enum ('academic_stress', 'anxiety', 'personal_concern', 'relationship_concern', 'emotional_wellbeing', 'other');
create type public.counselling_status as enum ('pending', 'assigned', 'scheduled', 'completed', 'cancelled');
create type public.preferred_time as enum ('morning', 'afternoon', 'evening');
create type public.session_mode as enum ('in_person', 'video', 'phone');
create type public.request_urgency as enum ('routine', 'priority');
create type public.appointment_status as enum ('scheduled', 'completed', 'cancelled');
create type public.resource_category as enum (
  'mental_health', 'academic_stress', 'anxiety', 'sleep', 'relationships',
  'emotional_wellbeing', 'study_life_balance', 'self_care', 'counselling', 'emergency_support'
);
create type public.publish_status as enum ('draft', 'published');
create type public.checkin_type as enum ('general', 'academic', 'anxiety', 'sleep', 'social', 'balance');
create type public.checkin_band as enum ('steady', 'moderate', 'attention');
create type public.exercise_kind as enum ('breathing', 'grounding', 'mindfulness', 'study', 'sleep', 'journaling');
create type public.notification_kind as enum ('appointment', 'counselling', 'checkin', 'recommendation', 'system');
create type public.contact_kind as enum ('emergency', 'counselling', 'campus', 'crisis_line');
create type public.message_role as enum ('user', 'assistant');

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'student',
  full_name text not null check (char_length(full_name) between 2 and 80),
  email extensions.citext not null unique,
  student_id text check (student_id ~ '^[A-Z]{2,6}/(19|20)[0-9]{2}/[0-9]{3,8}$'), -- e.g. BBIT/2024/53438
  faculty text check (char_length(faculty) <= 80),
  programme text check (char_length(programme) <= 80),
  year_of_study smallint check (year_of_study between 1 and 8),
  phone text check (phone ~ '^\+?[0-9 ()-]{3,20}$'),
  title text check (char_length(title) <= 60),
  status public.account_status not null default 'active',
  preferences jsonb not null default '{}'::jsonb,
  consent_accepted_at timestamptz,
  onboarding_completed boolean not null default true,
  last_active_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_student_id_key on public.profiles (student_id) where student_id is not null;
create index profiles_role_status_idx on public.profiles (role, status);

-- ---------------------------------------------------------------------------
-- AI chat
-- ---------------------------------------------------------------------------
create table public.chat_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null default 'New conversation' check (char_length(title) between 1 and 60),
  topic text check (char_length(topic) <= 60),
  last_message_preview text check (char_length(last_message_preview) <= 120),
  highest_risk_level smallint not null default 1 check (highest_risk_level between 1 and 3),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index chat_sessions_user_updated_idx on public.chat_sessions (user_id, updated_at desc);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.chat_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade, -- denormalised for RLS
  role public.message_role not null,
  content text not null check (char_length(content) between 1 and 4000),
  risk_level smallint check (risk_level between 1 and 3),
  reported boolean not null default false,
  created_at timestamptz not null default now()
);
create index chat_messages_session_created_idx on public.chat_messages (session_id, created_at);
create index chat_messages_user_idx on public.chat_messages (user_id);

create table public.message_reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.chat_messages (id) on delete cascade,
  reporter_id uuid references public.profiles (id) on delete set null,
  reason text not null check (char_length(reason) between 2 and 200),
  reviewed boolean not null default false,
  created_at timestamptz not null default now()
);

-- Aggregate-only safety log: deliberately NO user id and NO content.
create table public.safety_events (
  id bigint generated always as identity primary key,
  level smallint not null check (level in (2, 3)),
  source text not null default 'chat',
  created_at timestamptz not null default now()
);
create index safety_events_created_idx on public.safety_events (created_at);

-- ---------------------------------------------------------------------------
-- Wellbeing
-- ---------------------------------------------------------------------------
create table public.mood_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  mood smallint not null check (mood between 1 and 5),
  stress smallint check (stress between 1 and 5),
  sleep_quality smallint check (sleep_quality between 1 and 5),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index mood_entries_user_created_idx on public.mood_entries (user_id, created_at desc);

create table public.wellness_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type public.checkin_type not null,
  answers jsonb not null,
  score smallint not null default 0 check (score between 0 and 100), -- computed by trigger
  band public.checkin_band not null default 'steady',                -- computed by trigger
  created_at timestamptz not null default now()
);
create index wellness_checkins_user_created_idx on public.wellness_checkins (user_id, created_at desc);

create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index journal_entries_user_created_idx on public.journal_entries (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Content
-- ---------------------------------------------------------------------------
create table public.wellness_exercises (
  id text primary key default gen_random_uuid()::text,
  kind public.exercise_kind not null,
  title text not null check (char_length(title) between 3 and 120),
  summary text not null check (char_length(summary) <= 240),
  duration_min smallint not null check (duration_min between 1 and 60),
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array'),
  pattern smallint[] check (pattern is null or cardinality(pattern) = 4),
  status public.publish_status not null default 'draft',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.resources (
  id text primary key default gen_random_uuid()::text,
  category public.resource_category not null,
  title text not null check (char_length(title) between 3 and 120),
  summary text not null check (char_length(summary) between 10 and 240),
  body text not null check (char_length(body) between 40 and 12000),
  recommended_actions text[] not null default '{}' check (cardinality(recommended_actions) <= 10),
  related_ids text[] not null default '{}' check (cardinality(related_ids) <= 6),
  read_minutes smallint not null default 3 check (read_minutes between 1 and 60),
  status public.publish_status not null default 'draft',
  views integer not null default 0 check (views >= 0),
  is_demo boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index resources_status_category_idx on public.resources (status, category);

-- ---------------------------------------------------------------------------
-- Counselling
-- ---------------------------------------------------------------------------
create table public.counselling_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  reason public.counselling_reason not null,
  preferred_date date not null,
  preferred_time public.preferred_time not null,
  preferred_mode public.session_mode not null default 'in_person',
  details text check (char_length(details) <= 1000),
  urgency public.request_urgency not null default 'routine',
  status public.counselling_status not null default 'pending',
  counsellor_id uuid references public.profiles (id) on delete set null,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint assigned_requires_counsellor check (status in ('pending', 'cancelled') or counsellor_id is not null)
);
create index counselling_requests_student_idx on public.counselling_requests (student_id, created_at desc);
create index counselling_requests_counsellor_idx on public.counselling_requests (counsellor_id, status);
create index counselling_requests_queue_idx on public.counselling_requests (status, urgency, created_at) where counsellor_id is null;

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.counselling_requests (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  counsellor_id uuid not null references public.profiles (id) on delete cascade,
  starts_at timestamptz not null,
  duration_min smallint not null check (duration_min between 15 and 120),
  ends_at timestamptz not null, -- maintained by trigger (timestamptz + interval is not immutable)
  mode public.session_mode not null,
  location text not null check (char_length(location) between 2 and 120),
  status public.appointment_status not null default 'scheduled',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A counsellor can never be double-booked.
  constraint appointments_no_overlap exclude using gist (
    counsellor_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status = 'scheduled')
);
create index appointments_student_idx on public.appointments (student_id, starts_at);
create index appointments_counsellor_idx on public.appointments (counsellor_id, starts_at);
create index appointments_request_idx on public.appointments (request_id);

create table public.follow_up_tasks (
  id uuid primary key default gen_random_uuid(),
  counsellor_id uuid not null references public.profiles (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  due_at timestamptz not null,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index follow_up_tasks_counsellor_idx on public.follow_up_tasks (counsellor_id, done, due_at);

create table public.counsellor_availability (
  counsellor_id uuid not null references public.profiles (id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  start_time time not null,
  end_time time not null,
  primary key (counsellor_id, weekday),
  check (start_time < end_time)
);

-- ---------------------------------------------------------------------------
-- Notifications, settings, contacts
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.notification_kind not null,
  title text not null check (char_length(title) <= 80),
  body text not null check (char_length(body) <= 240),
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);

create table public.emergency_contacts (
  id text primary key default gen_random_uuid()::text,
  kind public.contact_kind not null,
  label text not null check (char_length(label) between 2 and 80),
  description text not null default '' check (char_length(description) <= 200),
  phone text not null check (phone ~ '^\+?[0-9 ()-]{3,20}$'),
  availability text not null default '' check (char_length(availability) <= 80),
  sort_order smallint not null default 10 check (sort_order between 0 and 99),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

-- Singleton row (id is always true). Contains NO secrets: the Gemini API key
-- lives only in Edge Function secrets.
create table public.admin_settings (
  id boolean primary key default true check (id),
  ai_enabled boolean not null default true,
  ai_model text not null default 'gemini-3.5-flash' check (ai_model ~ '^[a-z0-9.-]{3,60}$'),
  ai_disclaimer text not null check (char_length(ai_disclaimer) between 10 and 400),
  max_messages_per_hour smallint not null default 60 check (max_messages_per_hour between 5 and 500),
  university_support_email text not null,
  university_support_phone text not null,
  counselling_office_location text not null default '',
  privacy_contact_email text not null,
  app_version text not null default '1.0.0',
  notifications_enabled boolean not null default true,
  default_checkin_reminder_time text not null default '19:00' check (default_checkin_reminder_time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  data_retention_days integer not null default 365 check (data_retention_days between 30 and 3650),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Operations: audit, rate limiting, client logs
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  actor_name text not null default 'system',
  action text not null,
  target text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (key, window_start)
);

create table public.client_logs (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete set null,
  level text not null check (level in ('warn', 'error')),
  event text not null check (char_length(event) <= 80),
  data jsonb not null default '{}'::jsonb,
  platform text check (char_length(platform) <= 20),
  app_version text check (char_length(app_version) <= 20),
  created_at timestamptz not null default now()
);
create index client_logs_created_idx on public.client_logs (created_at desc);
