-- =============================================================================
-- UMMABot · Migration 6 · Client feature set
--   * Self-service counselling booking (slots, instant booking, references,
--     student reschedule/cancel, waiting list, availability blocks)
--   * Counsellor statistics
--   * Exams, personal goals, activity log, wellness challenges
--   * Anonymous peer support with moderation
--   * UMMA support directory
--   * Push-notification tokens + delivery hook
--   * Admin-editable crisis messages (English / Somali) and booking rules
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------
alter table public.admin_settings
  add column if not exists crisis_message_en text not null default
    E'I''m really glad you told me, and I''m concerned about your safety right now.\n\nI''m an AI and can''t provide emergency help, but you deserve immediate support from a person.\n\nPlease contact emergency services or the university counselling service now — the support options are on your screen. If you can, reach out to someone you trust and let them know how you are feeling.\n\nYou don''t have to go through this alone.',
  add column if not exists crisis_message_so text not null default
    E'Waad ku mahadsan tahay inaad ii sheegtay. Waxaan aad uga walaacsanahay badbaadadaada hadda.\n\nAnigu waxaan ahay caawiye AI ah, mana bixin karo caawimaad degdeg ah, laakiin waxaad mudan tahay taageero degdeg ah oo qof ka timaada.\n\nFadlan hadda la xiriir adeegyada gurmadka degdegga ah ama xafiiska la-talinta jaamacadda — xulashooyinka taageerada waxay ku yaalliin shaashaddaada. Haddii aad awooddo, la xiriir qof aad ku kalsoon tahay oo u sheeg sida aad dareemayso.\n\nKaligaa uma baahnid inaad tan marto.',
  add column if not exists booking_slot_minutes smallint not null default 60 check (booking_slot_minutes between 30 and 120),
  add column if not exists max_active_bookings_per_student smallint not null default 2 check (max_active_bookings_per_student between 1 and 5);

-- Local time zone for counsellor availability (UMMA University, Kenya).
create or replace function public.app_timezone()
returns text language sql immutable set search_path = ''
as $$ select 'Africa/Nairobi'::text $$;

-- ---------------------------------------------------------------------------
-- Appointments: booking reference
-- ---------------------------------------------------------------------------
create or replace function public.gen_booking_reference()
returns text language sql volatile set search_path = ''
as $$ select 'UMB-' || upper(substr(translate(encode(extensions.gen_random_bytes(6), 'base64'), '+/=0O1Il', 'XYZQRSTU'), 1, 6)) $$;

alter table public.appointments add column if not exists reference text;
update public.appointments set reference = public.gen_booking_reference() where reference is null;
alter table public.appointments alter column reference set default public.gen_booking_reference();
alter table public.appointments alter column reference set not null;
create unique index if not exists appointments_reference_key on public.appointments (reference);

-- ---------------------------------------------------------------------------
-- Availability blocks (leave, meetings, training)
-- ---------------------------------------------------------------------------
create table public.availability_blocks (
  id uuid primary key default gen_random_uuid(),
  counsellor_id uuid not null references public.profiles (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text check (char_length(reason) <= 120),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (ends_at - starts_at <= interval '62 days')
);
create index availability_blocks_counsellor_idx on public.availability_blocks (counsellor_id, starts_at);

alter table public.availability_blocks enable row level security;
grant select, delete on public.availability_blocks to authenticated;
create policy blocks_counsellor_select on public.availability_blocks for select to authenticated using (counsellor_id = auth.uid() and public.is_counsellor());
create policy blocks_counsellor_delete on public.availability_blocks for delete to authenticated using (counsellor_id = auth.uid() and public.is_counsellor());
create policy blocks_admin_read on public.availability_blocks for select to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Waiting list
-- ---------------------------------------------------------------------------
create table public.waitlist_entries (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  counsellor_id uuid references public.profiles (id) on delete set null, -- null = any counsellor
  preferred_date date,                                                   -- null = earliest available
  reason public.counselling_reason not null default 'other',
  status text not null default 'waiting' check (status in ('waiting', 'notified', 'booked', 'cancelled')),
  notified_at timestamptz,
  created_at timestamptz not null default now()
);
create index waitlist_waiting_idx on public.waitlist_entries (status, created_at) where status = 'waiting';

alter table public.waitlist_entries enable row level security;
grant select on public.waitlist_entries to authenticated;
create policy waitlist_owner_select on public.waitlist_entries for select to authenticated using (student_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Exams, goals, activities, challenges (owner-only)
-- ---------------------------------------------------------------------------
create table public.exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 80),
  exam_at timestamptz not null,
  location text check (char_length(location) <= 80),
  created_at timestamptz not null default now()
);
create index exams_user_idx on public.exams (user_id, exam_at);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 80),
  target_per_week smallint not null default 5 check (target_per_week between 1 and 7),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create index goals_user_idx on public.goals (user_id, archived);

create table public.goal_checkins (
  goal_id uuid not null references public.goals (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  primary key (goal_id, day)
);

create table public.activity_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('exercise', 'focus', 'journal', 'checkin')),
  ref_id text check (char_length(ref_id) <= 80),
  duration_min smallint not null default 0 check (duration_min between 0 and 240),
  created_at timestamptz not null default now()
);
create index activity_user_idx on public.activity_completions (user_id, created_at desc);

create table public.challenge_enrollments (
  user_id uuid not null references public.profiles (id) on delete cascade,
  challenge_id text not null check (char_length(challenge_id) <= 40),
  started_at timestamptz not null default now(),
  primary key (user_id, challenge_id)
);

do $$
declare t text;
begin
  foreach t in array array['exams', 'goals', 'goal_checkins', 'activity_completions', 'challenge_enrollments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format($p$create policy %I on public.%I for all to authenticated
      using (user_id = auth.uid() and public.is_active_user())
      with check (user_id = auth.uid() and public.current_app_role() = 'student')$p$, t || '_owner_all', t);
  end loop;
end $$;

-- A goal check-in must belong to the student's own goal.
create or replace function public.guard_goal_checkin()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.goals where id = new.goal_id and user_id = new.user_id) then
    raise exception 'That goal could not be found.';
  end if;
  return new;
end $$;
create trigger goal_checkins_guard before insert on public.goal_checkins for each row execute function public.guard_goal_checkin();

-- Rate-limit activity logging (stops inflated challenge progress / storage abuse).
create or replace function public.guard_activity_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null then
    perform public.enforce_rate_limit('activity:' || auth.uid(), 60, 3600);
    new.created_at := now();
  end if;
  return new;
end $$;
create trigger activity_guard before insert on public.activity_completions for each row execute function public.guard_activity_insert();

-- ---------------------------------------------------------------------------
-- Support directory
-- ---------------------------------------------------------------------------
create table public.support_services (
  id text primary key default gen_random_uuid()::text,
  name text not null check (char_length(name) between 2 and 100),
  category text not null default 'other' check (category in ('counselling', 'health', 'academic', 'welfare', 'spiritual', 'safety', 'other')),
  description text not null default '' check (char_length(description) <= 300),
  phone text check (phone ~ '^\+?[0-9 ()-]{3,20}$'),
  email text check (char_length(email) <= 120),
  location text check (char_length(location) <= 120),
  hours text check (char_length(hours) <= 80),
  sort_order smallint not null default 10 check (sort_order between 0 and 99),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.support_services enable row level security;
grant select on public.support_services to anon, authenticated;
grant insert, update, delete on public.support_services to authenticated;
create policy services_read on public.support_services for select to anon, authenticated using (active or public.is_admin());
create policy services_admin_insert on public.support_services for insert to authenticated with check (public.is_admin());
create policy services_admin_update on public.support_services for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy services_admin_delete on public.support_services for delete to authenticated using (public.is_admin());
create trigger support_services_touch before update on public.support_services for each row execute function public.touch_updated_at();
create trigger support_services_audit after insert or update or delete on public.support_services for each row execute function public.audit_content_change();

-- PLACEHOLDER details — an administrator must verify every entry before go-live.
insert into public.support_services (id, name, category, description, phone, email, location, hours, sort_order) values
  ('svc-counselling', 'Counselling & Psychological Services', 'counselling', 'Free, confidential counselling for all students. Book through UMMABot or visit the office.', '+254 700 000 000', 'counselling@umma.ac.ke', 'Student Affairs Block, Ground Floor', 'Mon–Fri, 8:00 AM – 5:00 PM', 1),
  ('svc-dean', 'Dean of Students', 'welfare', 'Student welfare, accommodation, conduct and general concerns.', '+254 700 000 002', 'deanofstudents@umma.ac.ke', 'Administration Block', 'Mon–Fri, 8:00 AM – 5:00 PM', 2),
  ('svc-health', 'University Health Centre', 'health', 'Medical care, first aid and referrals.', '+254 700 000 003', null, 'Health Centre, Main Campus', 'Mon–Sat, 8:00 AM – 6:00 PM', 3),
  ('svc-academic', 'Academic Advising', 'academic', 'Help with course planning, deferrals, academic difficulties and appeals.', null, 'academics@umma.ac.ke', 'Registry / Faculty offices', 'Mon–Fri, 9:00 AM – 4:00 PM', 4),
  ('svc-finance', 'Finance & Bursaries Office', 'welfare', 'Fees, bursaries, scholarships and financial hardship support.', '+254 700 000 004', 'finance@umma.ac.ke', 'Administration Block', 'Mon–Fri, 8:00 AM – 4:30 PM', 5),
  ('svc-chaplaincy', 'Spiritual & Religious Support', 'spiritual', 'Spiritual guidance and pastoral care.', null, null, 'University Mosque', 'Daily', 6),
  ('svc-disability', 'Disability & Inclusion Support', 'welfare', 'Reasonable adjustments, accessibility and exam arrangements.', null, 'inclusion@umma.ac.ke', 'Student Affairs Block', 'Mon–Fri, 9:00 AM – 4:00 PM', 7),
  ('svc-security', 'Campus Security', 'safety', 'Safety concerns and urgent assistance on campus, 24 hours.', '+254 700 000 001', null, 'Main Gate', '24 hours', 8)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Anonymous peer support
-- Tables are NOT directly readable by clients: author_id must never leak.
-- Students read through RPCs; posts/comments are created by the `peer`
-- Edge Function after automated screening.
-- ---------------------------------------------------------------------------
create table public.peer_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references public.profiles (id) on delete cascade,
  alias text not null check (char_length(alias) between 3 and 40),
  topic text not null default 'general' check (topic in ('academic', 'anxiety', 'relationships', 'loneliness', 'sleep', 'general')),
  body text not null check (char_length(body) between 10 and 1500),
  status text not null default 'published' check (status in ('published', 'pending_review', 'removed')),
  risk_level smallint not null default 1 check (risk_level between 1 and 3),
  flags text[] not null default '{}',
  comment_count integer not null default 0,
  created_at timestamptz not null default now()
);
create index peer_posts_feed_idx on public.peer_posts (status, created_at desc);

create table public.peer_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.peer_posts (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete cascade,
  alias text not null check (char_length(alias) between 3 and 40),
  body text not null check (char_length(body) between 2 and 800),
  status text not null default 'published' check (status in ('published', 'pending_review', 'removed')),
  risk_level smallint not null default 1 check (risk_level between 1 and 3),
  flags text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index peer_comments_post_idx on public.peer_comments (post_id, created_at);

create table public.peer_reports (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('post', 'comment')),
  target_id uuid not null,
  reporter_id uuid references public.profiles (id) on delete set null,
  reason text not null check (char_length(reason) between 2 and 200),
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now(),
  unique (target_type, target_id, reporter_id)
);

alter table public.peer_posts enable row level security;
alter table public.peer_comments enable row level security;
alter table public.peer_reports enable row level security;
-- No grants / policies for anon or authenticated: access only via the RPCs below.

create or replace function public.refresh_comment_count()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.peer_posts p set comment_count = (
    select count(*) from public.peer_comments c where c.post_id = p.id and c.status = 'published'
  ) where p.id = coalesce(new.post_id, old.post_id);
  return null;
end $$;
create trigger peer_comments_count after insert or update of status or delete on public.peer_comments
  for each row execute function public.refresh_comment_count();

create or replace function public.peer_list_posts(p_topic text default null, p_limit integer default 30, p_before timestamptz default null)
returns table (id uuid, alias text, topic text, body text, status text, comment_count integer, is_mine boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if public.current_app_role() is distinct from 'student' and not public.is_counsellor() and not public.is_admin() then perform public.forbid(); end if;
  return query
    select p.id, p.alias, p.topic, p.body, p.status, p.comment_count, (p.author_id = auth.uid()), p.created_at
    from public.peer_posts p
    where (p.status = 'published' or (p.author_id = auth.uid() and p.status <> 'removed'))
      and (p_topic is null or p.topic = p_topic)
      and (p_before is null or p.created_at < p_before)
    order by p.created_at desc
    limit least(greatest(coalesce(p_limit, 30), 1), 50);
end $$;

create or replace function public.peer_get_post(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_post jsonb;
begin
  if not public.is_active_user() then perform public.forbid(); end if;
  select jsonb_build_object('id', p.id, 'alias', p.alias, 'topic', p.topic, 'body', p.body, 'status', p.status,
      'comment_count', p.comment_count, 'is_mine', p.author_id = auth.uid(), 'created_at', p.created_at)
    into v_post
  from public.peer_posts p
  where p.id = p_id and (p.status = 'published' or (p.author_id = auth.uid() and p.status <> 'removed'));
  if v_post is null then raise exception 'This post is not available.'; end if;
  return jsonb_build_object('post', v_post, 'comments', coalesce((
    select jsonb_agg(jsonb_build_object('id', c.id, 'post_id', c.post_id, 'alias', c.alias, 'body', c.body, 'status', c.status,
        'is_mine', c.author_id = auth.uid(), 'created_at', c.created_at) order by c.created_at)
    from public.peer_comments c
    where c.post_id = p_id and (c.status = 'published' or (c.author_id = auth.uid() and c.status <> 'removed'))
  ), '[]'::jsonb));
end $$;

create or replace function public.peer_report(p_target_type text, p_target_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_open integer;
begin
  if not public.is_active_user() then perform public.forbid(); end if;
  if p_target_type not in ('post', 'comment') then raise exception 'Invalid report.'; end if;
  perform public.enforce_rate_limit('peer_report:' || auth.uid(), 20, 3600);
  insert into public.peer_reports (target_type, target_id, reporter_id, reason)
  values (p_target_type, p_target_id, auth.uid(), left(trim(p_reason), 200))
  on conflict (target_type, target_id, reporter_id) do nothing;
  -- Three independent reports hide the content until a moderator reviews it.
  select count(*) into v_open from public.peer_reports where target_type = p_target_type and target_id = p_target_id and status = 'open';
  if v_open >= 3 then
    if p_target_type = 'post' then update public.peer_posts set status = 'pending_review' where id = p_target_id and status = 'published';
    else update public.peer_comments set status = 'pending_review' where id = p_target_id and status = 'published'; end if;
  end if;
end $$;

create or replace function public.peer_delete_own(p_target_type text, p_target_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if p_target_type = 'post' then
    update public.peer_posts set status = 'removed' where id = p_target_id and author_id = auth.uid();
  elsif p_target_type = 'comment' then
    update public.peer_comments set status = 'removed' where id = p_target_id and author_id = auth.uid();
  end if;
  if not found then raise exception 'That item could not be found.'; end if;
end $$;

-- Moderation queue for counsellors and administrators. Never exposes author identity.
create or replace function public.peer_moderation_queue()
returns table (target_type text, id uuid, alias text, body text, status text, risk_level smallint, flags text[], report_count integer, report_reasons text[], created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (public.is_counsellor() or public.is_admin()) then perform public.forbid(); end if;
  return query
    with r as (
      select rp.target_type, rp.target_id, count(*)::int as n, array_agg(rp.reason) as reasons
      from public.peer_reports rp where rp.status = 'open' group by rp.target_type, rp.target_id
    )
    select 'post'::text, p.id, p.alias, p.body, p.status, p.risk_level, p.flags, coalesce(r.n, 0), coalesce(r.reasons, '{}'::text[]), p.created_at
    from public.peer_posts p left join r on r.target_type = 'post' and r.target_id = p.id
    where p.status = 'pending_review' or (p.status = 'published' and r.n > 0)
    union all
    select 'comment'::text, c.id, c.alias, c.body, c.status, c.risk_level, c.flags, coalesce(r.n, 0), coalesce(r.reasons, '{}'::text[]), c.created_at
    from public.peer_comments c left join r on r.target_type = 'comment' and r.target_id = c.id
    where c.status = 'pending_review' or (c.status = 'published' and r.n > 0)
    order by risk_level desc, created_at;
end $$;

create or replace function public.peer_moderate(p_target_type text, p_target_id uuid, p_action text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_author uuid;
  v_status text := case p_action when 'approve' then 'published' when 'remove' then 'removed' end;
begin
  if not (public.is_counsellor() or public.is_admin()) then perform public.forbid(); end if;
  if v_status is null or p_target_type not in ('post', 'comment') then raise exception 'Invalid moderation action.'; end if;
  if p_target_type = 'post' then
    update public.peer_posts set status = v_status where id = p_target_id returning author_id into v_author;
  else
    update public.peer_comments set status = v_status where id = p_target_id returning author_id into v_author;
  end if;
  if not found then raise exception 'That item could not be found.'; end if;
  update public.peer_reports set status = 'resolved' where target_type = p_target_type and target_id = p_target_id;
  if v_author is not null then
    perform public.push_notification(v_author, 'system',
      case when p_action = 'approve' then 'Your post is now visible' else 'Your post was removed' end,
      case when p_action = 'approve' then 'A moderator reviewed your anonymous ' || p_target_type || ' and published it.'
           else 'Your anonymous ' || p_target_type || ' did not meet the community rules. If you need support, the counselling team is here for you.' end);
  end if;
  perform public.write_audit('peer.' || p_action, initcap(p_target_type), jsonb_build_object('id', p_target_id));
end $$;

-- ---------------------------------------------------------------------------
-- Push notifications
-- ---------------------------------------------------------------------------
create table public.push_tokens (
  token text primary key check (char_length(token) between 10 and 200),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);
alter table public.push_tokens enable row level security;
grant select, insert, update, delete on public.push_tokens to authenticated;
create policy push_tokens_owner on public.push_tokens for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Private runtime configuration (functions URL, webhook secret). No client access.
create table if not exists public.app_private_config (
  key text primary key,
  value text not null
);
alter table public.app_private_config enable row level security;

-- pg_net is available on hosted Supabase; skipped where it is not (e.g. local test databases).
do $$ begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net not available: push forwarding disabled';
end $$;

-- Each new notification is forwarded to the `send-push` Edge Function (pg_net).
-- Skipped silently when not configured; never blocks the notification insert.
create or replace function public.forward_push()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  select value into v_url from public.app_private_config where key = 'functions_url';
  select value into v_secret from public.app_private_config where key = 'push_webhook_secret';
  if v_url is null or v_secret is null then return null; end if;
  if not exists (select 1 from public.push_tokens where user_id = new.user_id) then return null; end if;
  perform net.http_post(
    url := v_url || '/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', v_secret),
    body := jsonb_build_object('notification_id', new.id)
  );
  return null;
exception when others then
  return null; -- push is best-effort
end $$;
create trigger notifications_push after insert on public.notifications for each row execute function public.forward_push();

-- ---------------------------------------------------------------------------
-- Booking: slots, booking, reschedule, cancel, waiting list
-- ---------------------------------------------------------------------------

-- Counselling requests created by instant booking skip the queue rules.
create or replace function public.guard_counselling_request_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_open integer;
begin
  if auth.uid() is null then return new; end if; -- service role / seed
  if current_setting('ummabot.booking', true) = 'on' then return new; end if; -- validated by book_appointment()

  new.student_id := auth.uid();
  new.status := 'pending';
  new.counsellor_id := null;
  new.is_demo := false;
  new.created_at := now();
  new.updated_at := now();

  if new.preferred_date < current_date or new.preferred_date > current_date + 90 then
    raise exception 'Choose a preferred date within the next 90 days.';
  end if;

  select count(*) into v_open from public.counselling_requests
  where student_id = auth.uid() and status in ('pending', 'assigned');
  if v_open >= 3 then
    raise exception 'You already have open requests. The counselling team will be in touch soon.';
  end if;

  perform public.enforce_rate_limit('counselling_request:' || auth.uid(), 3, 3600);
  return new;
end $$;

create or replace function public.notify_new_request()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  c record;
begin
  if current_setting('ummabot.booking', true) = 'on' then return new; end if; -- booking sends its own notifications
  perform public.push_notification(new.student_id, 'counselling', 'Request received', 'Your counselling request has been submitted.');
  for c in select id from public.profiles where role = 'counsellor' and status = 'active' loop
    perform public.push_notification(
      c.id, 'counselling',
      case when new.urgency = 'priority' then 'New priority request' else 'New counselling request' end,
      'A new request is waiting in the queue.'
    );
  end loop;
  return new;
end $$;

create or replace function public.get_available_slots(p_counsellor uuid default null, p_from date default null, p_days integer default 14, p_ignore_appointment uuid default null)
returns table (counsellor_id uuid, counsellor_name text, starts_at timestamptz, ends_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_slot integer := (select booking_slot_minutes from public.admin_settings limit 1);
  v_from date := coalesce(p_from, (now() at time zone public.app_timezone())::date);
  v_days integer := least(greatest(coalesce(p_days, 14), 1), 31);
begin
  if not public.is_active_user() then perform public.forbid(); end if;
  v_slot := coalesce(v_slot, 60);
  return query
    with days as (
      select d::date as day from generate_series(v_from, v_from + (v_days - 1), interval '1 day') d
    ), candidates as (
      select p.id as cid, p.full_name as cname,
        (s at time zone public.app_timezone()) as st
      from public.profiles p
      join public.counsellor_availability a on a.counsellor_id = p.id
      join days on extract(isodow from days.day)::int = a.weekday
      cross join lateral generate_series(
        days.day + a.start_time,
        days.day + a.end_time - make_interval(mins => v_slot),
        make_interval(mins => v_slot)
      ) s
      where p.role = 'counsellor' and p.status = 'active'
        and (p_counsellor is null or p.id = p_counsellor)
    )
    select c.cid, c.cname, c.st, c.st + make_interval(mins => v_slot)
    from candidates c
    where c.st >= now() + interval '1 hour'
      and not exists (
        select 1 from public.appointments ap
        where ap.counsellor_id = c.cid and ap.status = 'scheduled'
          and (p_ignore_appointment is null or ap.id <> p_ignore_appointment)
          and tstzrange(ap.starts_at, ap.ends_at, '[)') && tstzrange(c.st, c.st + make_interval(mins => v_slot), '[)')
      )
      and not exists (
        select 1 from public.availability_blocks b
        where b.counsellor_id = c.cid
          and tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(c.st, c.st + make_interval(mins => v_slot), '[)')
      )
    order by c.st, c.cname;
end $$;

create or replace function public.slot_is_available(p_counsellor uuid, p_starts_at timestamptz, p_ignore_appointment uuid default null)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.get_available_slots(p_counsellor, (p_starts_at at time zone public.app_timezone())::date, 1, p_ignore_appointment) s
    where s.starts_at = p_starts_at
  )
$$;

create or replace function public.default_location(p_mode public.session_mode)
returns text language sql immutable set search_path = ''
as $$ select case p_mode when 'in_person' then 'Counselling Office, Student Affairs Block'
                          when 'video' then 'Video link will be sent before the session'
                          else 'Your counsellor will call you' end $$;

-- Notify waiting students that a slot has opened (first-come booking).
create or replace function public.notify_waitlist(p_counsellor uuid, p_freed_at timestamptz)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  w record;
  v_day date := (p_freed_at at time zone public.app_timezone())::date;
begin
  for w in
    select id, student_id from public.waitlist_entries
    where status = 'waiting'
      and (counsellor_id is null or counsellor_id = p_counsellor)
      and (preferred_date is null or preferred_date = v_day)
    order by created_at
    limit 3
  loop
    update public.waitlist_entries set status = 'notified', notified_at = now() where id = w.id;
    perform public.push_notification(w.student_id, 'counselling', 'A counselling slot is available',
      'A slot has opened up. Open UMMABot to book it before someone else does.');
  end loop;
end $$;

create or replace function public.on_appointment_freed()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.status = 'scheduled' and new.status = 'cancelled' and old.starts_at > now() then
    perform public.notify_waitlist(old.counsellor_id, old.starts_at);
  elsif old.status = 'scheduled' and new.status = 'scheduled' and new.starts_at <> old.starts_at and old.starts_at > now() then
    perform public.notify_waitlist(old.counsellor_id, old.starts_at);
  end if;
  return null;
end $$;
create trigger appointments_freed after update on public.appointments for each row execute function public.on_appointment_freed();

create or replace function public.book_appointment(
  p_counsellor uuid, p_starts_at timestamptz, p_reason public.counselling_reason,
  p_mode public.session_mode default 'in_person', p_details text default null
)
returns public.appointments language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_slot integer := coalesce((select booking_slot_minutes from public.admin_settings limit 1), 60);
  v_max integer := coalesce((select max_active_bookings_per_student from public.admin_settings limit 1), 2);
  v_req public.counselling_requests;
  v_appt public.appointments;
  v_cname text;
begin
  if public.current_app_role() is distinct from 'student' then perform public.forbid('Only students can book counselling sessions.'); end if;
  perform public.enforce_rate_limit('booking:' || v_me, 6, 3600);

  if (select count(*) from public.appointments where student_id = v_me and status = 'scheduled' and starts_at > now()) >= v_max then
    raise exception 'You already have % upcoming session(s). Cancel or attend one before booking another.', v_max;
  end if;
  if not public.slot_is_available(p_counsellor, p_starts_at) then
    raise exception 'Sorry, that time is no longer available. Please choose another slot.';
  end if;
  select full_name into v_cname from public.profiles where id = p_counsellor;

  perform set_config('ummabot.booking', 'on', true);
  insert into public.counselling_requests (student_id, reason, preferred_date, preferred_time, preferred_mode, details, urgency, status, counsellor_id)
  values (v_me, p_reason, (p_starts_at at time zone public.app_timezone())::date,
    case when extract(hour from p_starts_at at time zone public.app_timezone()) < 12 then 'morning'::public.preferred_time
         when extract(hour from p_starts_at at time zone public.app_timezone()) < 16 then 'afternoon'::public.preferred_time
         else 'evening'::public.preferred_time end,
    p_mode, nullif(left(trim(coalesce(p_details, '')), 1000), ''), 'routine', 'scheduled', p_counsellor)
  returning * into v_req;
  perform set_config('ummabot.booking', 'off', true);

  begin
    insert into public.appointments (request_id, student_id, counsellor_id, starts_at, duration_min, ends_at, mode, location)
    values (v_req.id, v_me, p_counsellor, p_starts_at, least(v_slot - 10, 120), p_starts_at, p_mode, public.default_location(p_mode))
    returning * into v_appt;
  exception when exclusion_violation then
    raise exception 'Sorry, that time was just booked by someone else. Please choose another slot.';
  end;

  update public.waitlist_entries set status = 'booked' where student_id = v_me and status in ('waiting', 'notified');
  perform public.push_notification(v_me, 'appointment', 'Booking confirmed',
    'Your session with ' || v_cname || ' is confirmed. Reference ' || v_appt.reference || '.');
  perform public.push_notification(p_counsellor, 'appointment', 'New booking', 'A student booked a session with you.');
  perform public.write_audit('booking.create', 'Appointment', jsonb_build_object('appointment_id', v_appt.id));
  return v_appt;
end $$;

create or replace function public.student_cancel_appointment(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  a public.appointments;
begin
  select * into a from public.appointments where id = p_id and student_id = auth.uid() for update;
  if not found then raise exception 'That appointment could not be found.'; end if;
  if a.status <> 'scheduled' then raise exception 'This appointment can no longer be cancelled.'; end if;
  if a.starts_at <= now() then raise exception 'This appointment has already started.'; end if;
  update public.appointments set status = 'cancelled' where id = p_id;
  update public.counselling_requests set status = 'cancelled' where id = a.request_id;
  perform public.push_notification(a.counsellor_id, 'appointment', 'Booking cancelled', 'A student cancelled an upcoming session.');
end $$;

create or replace function public.student_reschedule_appointment(p_id uuid, p_new_starts_at timestamptz)
returns public.appointments language plpgsql security definer set search_path = ''
as $$
declare
  a public.appointments;
begin
  select * into a from public.appointments where id = p_id and student_id = auth.uid() for update;
  if not found then raise exception 'That appointment could not be found.'; end if;
  if a.status <> 'scheduled' or a.starts_at <= now() then raise exception 'This appointment can no longer be rescheduled.'; end if;
  perform public.enforce_rate_limit('reschedule:' || auth.uid(), 5, 3600);
  if not public.slot_is_available(a.counsellor_id, p_new_starts_at, a.id) then
    raise exception 'Sorry, that time is not available. Please choose another slot.';
  end if;
  begin
    update public.appointments set starts_at = p_new_starts_at where id = p_id returning * into a;
  exception when exclusion_violation then
    raise exception 'Sorry, that time was just booked by someone else. Please choose another slot.';
  end;
  update public.counselling_requests set preferred_date = (p_new_starts_at at time zone public.app_timezone())::date where id = a.request_id;
  perform public.push_notification(a.counsellor_id, 'appointment', 'Booking rescheduled', 'A student moved their session to a new time.');
  perform public.push_notification(a.student_id, 'appointment', 'Booking rescheduled', 'Your session has been moved. Reference ' || a.reference || '.');
  return a;
end $$;

create or replace function public.join_waitlist(p_counsellor uuid default null, p_preferred_date date default null, p_reason public.counselling_reason default 'other')
returns public.waitlist_entries language plpgsql security definer set search_path = ''
as $$
declare
  w public.waitlist_entries;
begin
  if public.current_app_role() is distinct from 'student' then perform public.forbid(); end if;
  perform public.enforce_rate_limit('waitlist:' || auth.uid(), 5, 3600);
  if (select count(*) from public.waitlist_entries where student_id = auth.uid() and status in ('waiting', 'notified')) >= 2 then
    raise exception 'You are already on the waiting list. We will notify you when a slot opens.';
  end if;
  if p_preferred_date is not null and (p_preferred_date < current_date or p_preferred_date > current_date + 60) then
    raise exception 'Choose a date within the next 60 days.';
  end if;
  insert into public.waitlist_entries (student_id, counsellor_id, preferred_date, reason)
  values (auth.uid(), p_counsellor, p_preferred_date, p_reason) returning * into w;
  perform public.push_notification(auth.uid(), 'counselling', 'Added to the waiting list', 'We will notify you as soon as a counselling slot opens.');
  return w;
end $$;

create or replace function public.leave_waitlist(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.waitlist_entries set status = 'cancelled' where id = p_id and student_id = auth.uid() and status in ('waiting', 'notified');
  if not found then raise exception 'That waiting-list entry could not be found.'; end if;
end $$;

-- Counsellor time blocks (refused when they overlap booked sessions).
create or replace function public.add_availability_block(p_starts_at timestamptz, p_ends_at timestamptz, p_reason text default null)
returns public.availability_blocks language plpgsql security definer set search_path = ''
as $$
declare
  b public.availability_blocks;
  v_conflicts integer;
begin
  if not public.is_counsellor() then perform public.forbid(); end if;
  if p_ends_at <= p_starts_at then raise exception 'The end time must be after the start time.'; end if;
  if p_ends_at <= now() then raise exception 'Choose a time in the future.'; end if;
  select count(*) into v_conflicts from public.appointments
  where counsellor_id = auth.uid() and status = 'scheduled'
    and tstzrange(starts_at, ends_at, '[)') && tstzrange(p_starts_at, p_ends_at, '[)');
  if v_conflicts > 0 then
    raise exception 'You have % booked session(s) in this period. Reschedule or cancel them first.', v_conflicts;
  end if;
  insert into public.availability_blocks (counsellor_id, starts_at, ends_at, reason)
  values (auth.uid(), p_starts_at, p_ends_at, nullif(left(trim(coalesce(p_reason, '')), 120), '')) returning * into b;
  return b;
end $$;

-- Aggregated statistics for the calling counsellor's own caseload.
create or replace function public.counsellor_stats()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  if not public.is_counsellor() then perform public.forbid(); end if;
  return jsonb_build_object(
    'sessionsByWeek', (
      select jsonb_agg(jsonb_build_object('label', to_char(w, 'DD Mon'), 'value', (
        select count(*) from public.appointments a
        where a.counsellor_id = v_me and a.status in ('scheduled', 'completed') and a.starts_at >= w and a.starts_at < w + interval '7 days'
      )) order by w)
      from generate_series(date_trunc('week', now()) - interval '7 weeks', date_trunc('week', now()), interval '7 days') w
    ),
    'reasons', coalesce((
      select jsonb_agg(jsonb_build_object('label', initcap(replace(x.reason::text, '_', ' ')), 'value', x.n) order by x.n desc)
      from (select reason, count(*) n from public.counselling_requests where counsellor_id = v_me group by reason) x
    ), '[]'::jsonb),
    'upcomingThisWeek', (select count(*) from public.appointments where counsellor_id = v_me and status = 'scheduled' and starts_at >= now() and starts_at < date_trunc('week', now()) + interval '7 days'),
    'completedLast30', (select count(*) from public.appointments where counsellor_id = v_me and status = 'completed' and starts_at >= now() - interval '30 days'),
    'cancelledLast30', (select count(*) from public.appointments where counsellor_id = v_me and status = 'cancelled' and starts_at >= now() - interval '30 days'),
    'waitlistCount', (select count(*) from public.waitlist_entries where status = 'waiting' and (counsellor_id is null or counsellor_id = v_me)),
    'minimumGroupSize', 5
  );
end $$;

-- ---------------------------------------------------------------------------
-- Data export includes the new personal data
-- ---------------------------------------------------------------------------
create or replace function public.export_my_data()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then perform public.forbid(); end if;
  perform public.enforce_rate_limit('export:' || v_uid, 5, 3600);
  return jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = v_uid),
    'mood_entries', coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at) from public.mood_entries m where m.user_id = v_uid), '[]'),
    'wellness_checkins', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at) from public.wellness_checkins c where c.user_id = v_uid), '[]'),
    'journal_entries', coalesce((select jsonb_agg(to_jsonb(j) order by j.created_at) from public.journal_entries j where j.user_id = v_uid), '[]'),
    'chat_sessions', coalesce((select jsonb_agg(to_jsonb(s) order by s.created_at) from public.chat_sessions s where s.user_id = v_uid), '[]'),
    'chat_messages', coalesce((select jsonb_agg(jsonb_build_object('session_id', m.session_id, 'role', m.role, 'content', m.content, 'created_at', m.created_at) order by m.created_at) from public.chat_messages m where m.user_id = v_uid), '[]'),
    'counselling_requests', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at) from public.counselling_requests r where r.student_id = v_uid), '[]'),
    'appointments', coalesce((select jsonb_agg(to_jsonb(a) order by a.starts_at) from public.appointments a where a.student_id = v_uid), '[]'),
    'waitlist_entries', coalesce((select jsonb_agg(to_jsonb(w) order by w.created_at) from public.waitlist_entries w where w.student_id = v_uid), '[]'),
    'exams', coalesce((select jsonb_agg(to_jsonb(e) order by e.exam_at) from public.exams e where e.user_id = v_uid), '[]'),
    'goals', coalesce((select jsonb_agg(to_jsonb(g) order by g.created_at) from public.goals g where g.user_id = v_uid), '[]'),
    'goal_checkins', coalesce((select jsonb_agg(to_jsonb(gc) order by gc.day) from public.goal_checkins gc where gc.user_id = v_uid), '[]'),
    'activity_completions', coalesce((select jsonb_agg(to_jsonb(ac) order by ac.created_at) from public.activity_completions ac where ac.user_id = v_uid), '[]'),
    'peer_posts', coalesce((select jsonb_agg(jsonb_build_object('alias', pp.alias, 'topic', pp.topic, 'body', pp.body, 'status', pp.status, 'created_at', pp.created_at)) from public.peer_posts pp where pp.author_id = v_uid), '[]'),
    'peer_comments', coalesce((select jsonb_agg(jsonb_build_object('alias', pc.alias, 'body', pc.body, 'status', pc.status, 'created_at', pc.created_at)) from public.peer_comments pc where pc.author_id = v_uid), '[]')
  );
end $$;

-- Chat messages: suggested resources, language and voice flag.
alter table public.chat_messages
  add column if not exists resource_ids text[] not null default '{}',
  add column if not exists language text check (language in ('en', 'so')),
  add column if not exists from_voice boolean not null default false;

-- ---------------------------------------------------------------------------
-- Retention additions
-- ---------------------------------------------------------------------------
create or replace function public.run_retention()
returns void language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.chat_sessions s
  using public.profiles p
  where p.id = s.user_id
    and coalesce((p.preferences -> 'conversation' ->> 'autoDeleteDays')::int, 0) > 0
    and s.updated_at < now() - make_interval(days => (p.preferences -> 'conversation' ->> 'autoDeleteDays')::int);
  delete from public.rate_limits where window_start < now() - interval '1 day';
  delete from public.client_logs where created_at < now() - interval '30 days';
  delete from public.notifications where created_at < now() - interval '180 days';
  delete from public.availability_blocks where ends_at < now() - interval '30 days';
  update public.waitlist_entries set status = 'cancelled' where status = 'notified' and notified_at < now() - interval '3 days';
  update public.waitlist_entries set status = 'cancelled' where status = 'waiting' and created_at < now() - interval '45 days';
  delete from public.exams where exam_at < now() - interval '60 days';
end $$;
revoke all on function public.run_retention() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function public.forward_push() from public, anon, authenticated;
revoke all on function public.notify_waitlist(uuid, timestamptz) from public, anon, authenticated;
grant execute on function
  public.get_available_slots(uuid, date, integer, uuid),
  public.book_appointment(uuid, timestamptz, public.counselling_reason, public.session_mode, text),
  public.student_cancel_appointment(uuid),
  public.student_reschedule_appointment(uuid, timestamptz),
  public.join_waitlist(uuid, date, public.counselling_reason),
  public.leave_waitlist(uuid),
  public.add_availability_block(timestamptz, timestamptz, text),
  public.counsellor_stats(),
  public.peer_list_posts(text, integer, timestamptz),
  public.peer_get_post(uuid),
  public.peer_report(text, uuid, text),
  public.peer_delete_own(text, uuid),
  public.peer_moderation_queue(),
  public.peer_moderate(text, uuid, text)
to authenticated;
