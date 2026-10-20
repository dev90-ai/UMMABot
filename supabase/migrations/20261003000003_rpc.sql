-- =============================================================================
-- UMMABot · Migration 3 · RPC functions
-- State-changing workflows run as SECURITY DEFINER functions with explicit
-- role checks, so business rules cannot be bypassed from the client.
-- =============================================================================

-- Small helper for consistent errors.
create or replace function public.forbid(p_message text default 'You do not have permission to do that.')
returns void language plpgsql set search_path = ''
as $$ begin raise exception '%', p_message using errcode = '42501'; end $$;

-- ---------------------------------------------------------------------------
-- Any signed-in user
-- ---------------------------------------------------------------------------
create or replace function public.mark_active()
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.profiles set last_active_at = now()
  where id = auth.uid() and (last_active_at is null or last_active_at < now() - interval '5 minutes');
end $$;

create or replace function public.record_resource_view(p_id text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_active_user() then return; end if;
  if not public.check_rate_limit('resource_view:' || auth.uid(), 120, 3600) then return; end if;
  update public.resources set views = views + 1 where id = p_id and status = 'published';
end $$;

-- ---------------------------------------------------------------------------
-- Student
-- ---------------------------------------------------------------------------
create or replace function public.report_message(p_message_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if public.current_app_role() is distinct from 'student' then perform public.forbid(); end if;
  perform public.enforce_rate_limit('report:' || auth.uid(), 10, 3600);
  update public.chat_messages set reported = true
  where id = p_message_id and user_id = auth.uid() and role = 'assistant';
  if not found then raise exception 'That message could not be found.'; end if;
  insert into public.message_reports (message_id, reporter_id, reason)
  values (p_message_id, auth.uid(), left(trim(p_reason), 200));
end $$;

create or replace function public.cancel_counselling_request(p_id uuid)
returns public.counselling_requests language plpgsql security definer set search_path = ''
as $$
declare
  r public.counselling_requests;
begin
  select * into r from public.counselling_requests where id = p_id and student_id = auth.uid() for update;
  if not found then raise exception 'That request could not be found.'; end if;
  if r.status in ('completed', 'cancelled') then raise exception 'This request can no longer be cancelled.'; end if;

  update public.counselling_requests set status = 'cancelled' where id = p_id returning * into r;
  update public.appointments set status = 'cancelled' where request_id = p_id and status = 'scheduled';
  if r.counsellor_id is not null then
    perform public.push_notification(r.counsellor_id, 'counselling', 'Request cancelled', 'A student cancelled their counselling request.');
  end if;
  return r;
end $$;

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
    'appointments', coalesce((select jsonb_agg(to_jsonb(a) order by a.starts_at) from public.appointments a where a.student_id = v_uid), '[]')
  );
end $$;

-- ---------------------------------------------------------------------------
-- Counsellor
-- ---------------------------------------------------------------------------

-- Pending, unassigned requests with minimal identity ("Amina H.").
create or replace function public.counsellor_queue()
returns table (
  id uuid, student_id uuid, student_name text, reason public.counselling_reason, preferred_date date,
  preferred_time public.preferred_time, preferred_mode public.session_mode, details text,
  urgency public.request_urgency, status public.counselling_status, created_at timestamptz,
  updated_at timestamptz, is_demo boolean
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_counsellor() then perform public.forbid(); end if;
  return query
    select r.id, r.student_id,
      split_part(p.full_name, ' ', 1) || coalesce(' ' || left(nullif(split_part(p.full_name, ' ', 2), ''), 1) || '.', ''),
      r.reason, r.preferred_date, r.preferred_time, r.preferred_mode, r.details, r.urgency, r.status,
      r.created_at, r.updated_at, r.is_demo
    from public.counselling_requests r
    join public.profiles p on p.id = r.student_id
    where r.status = 'pending' and r.counsellor_id is null
    order by (r.urgency = 'priority') desc, r.created_at;
end $$;

create or replace function public.accept_counselling_request(p_id uuid)
returns public.counselling_requests language plpgsql security definer set search_path = ''
as $$
declare
  r public.counselling_requests;
begin
  if not public.is_counsellor() then perform public.forbid(); end if;
  select * into r from public.counselling_requests where id = p_id for update;
  if not found then raise exception 'That request could not be found.'; end if;
  if r.counsellor_id is not null or r.status <> 'pending' then raise exception 'This request has already been accepted.'; end if;

  update public.counselling_requests set counsellor_id = auth.uid(), status = 'assigned' where id = p_id returning * into r;
  perform public.push_notification(r.student_id, 'counselling', 'Counsellor assigned', public.actor_name() || ' will be supporting you and will propose a time shortly.');
  perform public.write_audit('request.accept', 'Counselling request', jsonb_build_object('request_id', p_id));
  return r;
end $$;

create or replace function public.update_counselling_status(p_id uuid, p_status public.counselling_status)
returns public.counselling_requests language plpgsql security definer set search_path = ''
as $$
declare
  r public.counselling_requests;
begin
  if not public.is_counsellor() then perform public.forbid(); end if;
  if p_status not in ('assigned', 'completed', 'cancelled') then raise exception 'Invalid status change.'; end if;
  select * into r from public.counselling_requests where id = p_id and counsellor_id = auth.uid() for update;
  if not found then raise exception 'That request could not be found.'; end if;

  update public.counselling_requests set status = p_status where id = p_id returning * into r;
  if p_status in ('completed', 'cancelled') then
    update public.appointments
      set status = case when p_status = 'completed' then 'completed'::public.appointment_status else 'cancelled'::public.appointment_status end
      where request_id = p_id and status = 'scheduled';
  end if;
  perform public.push_notification(r.student_id, 'counselling', 'Request updated', 'Your counselling request is now ' || p_status || '.');
  perform public.write_audit('request.' || p_status, 'Counselling request', jsonb_build_object('request_id', p_id));
  return r;
end $$;

create or replace function public.schedule_appointment(
  p_request_id uuid, p_starts_at timestamptz, p_duration_min integer, p_mode public.session_mode, p_location text
)
returns public.appointments language plpgsql security definer set search_path = ''
as $$
declare
  r public.counselling_requests;
  a public.appointments;
begin
  if not public.is_counsellor() then perform public.forbid(); end if;
  if p_starts_at <= now() then raise exception 'The appointment must be in the future.'; end if;
  if p_duration_min not between 15 and 120 then raise exception 'Choose a duration between 15 and 120 minutes.'; end if;
  if char_length(trim(coalesce(p_location, ''))) < 2 then raise exception 'Add a location or meeting details.'; end if;

  select * into r from public.counselling_requests where id = p_request_id and counsellor_id = auth.uid() for update;
  if not found then raise exception 'Accept this request before scheduling.'; end if;
  if r.status in ('completed', 'cancelled') then raise exception 'This request is closed.'; end if;

  -- Rescheduling replaces any existing scheduled appointment for the request.
  update public.appointments set status = 'cancelled' where request_id = p_request_id and status = 'scheduled';

  begin
    insert into public.appointments (request_id, student_id, counsellor_id, starts_at, duration_min, ends_at, mode, location, is_demo)
    values (p_request_id, r.student_id, auth.uid(), p_starts_at, p_duration_min, p_starts_at, p_mode, left(trim(p_location), 120), r.is_demo)
    returning * into a;
  exception when exclusion_violation then
    raise exception 'You already have an appointment at that time.';
  end;

  update public.counselling_requests set status = 'scheduled' where id = p_request_id;
  perform public.push_notification(r.student_id, 'appointment', 'Appointment scheduled', 'Your counselling session with ' || public.actor_name() || ' has been scheduled.');
  perform public.write_audit('request.schedule', 'Counselling request', jsonb_build_object('request_id', p_request_id));
  return a;
end $$;

create or replace function public.update_appointment_status(p_id uuid, p_status public.appointment_status)
returns public.appointments language plpgsql security definer set search_path = ''
as $$
declare
  a public.appointments;
begin
  if not public.is_counsellor() then perform public.forbid(); end if;
  update public.appointments set status = p_status where id = p_id and counsellor_id = auth.uid() returning * into a;
  if not found then raise exception 'That appointment could not be found.'; end if;
  update public.counselling_requests
    set status = case when p_status = 'completed' then 'completed'::public.counselling_status else 'assigned'::public.counselling_status end
    where id = a.request_id and status not in ('completed', 'cancelled');
  perform public.push_notification(
    a.student_id, 'appointment',
    case when p_status = 'completed' then 'Session completed' else 'Appointment cancelled' end,
    case when p_status = 'completed' then 'Thank you for attending your counselling session.' else 'Your counsellor will propose a new time.' end
  );
  return a;
end $$;

-- Student case summaries for the calling counsellor. Check-in scores are only
-- included when the student opted in; answers are never included.
create or replace function public.counsellor_student_case(p_student uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_profile public.profiles;
  v_share boolean;
begin
  if not public.counsellor_assigned_to(p_student) then perform public.forbid('You are not assigned to this student.'); end if;
  select * into v_profile from public.profiles where id = p_student;
  v_share := coalesce((v_profile.preferences -> 'privacy' ->> 'shareCheckinSummaryWithCounsellor')::boolean, false);
  return jsonb_build_object(
    'student_id', v_profile.id,
    'student_name', v_profile.full_name,
    'student_email', v_profile.email,
    'student_number', v_profile.student_id,
    'programme', v_profile.programme,
    'open_requests', (select count(*) from public.counselling_requests where student_id = p_student and counsellor_id = v_me and status in ('assigned', 'scheduled')),
    'last_appointment_at', (select max(starts_at) from public.appointments where student_id = p_student and counsellor_id = v_me and status = 'completed'),
    'next_appointment_at', (select min(starts_at) from public.appointments where student_id = p_student and counsellor_id = v_me and status = 'scheduled' and starts_at > now()),
    'shared_checkins', case when v_share then coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'user_id', c.user_id, 'type', c.type, 'score', c.score, 'band', c.band, 'created_at', c.created_at, 'answers', '{}'::jsonb) order by c.created_at desc)
      from (select * from public.wellness_checkins where user_id = p_student order by created_at desc limit 6) c
    ), '[]'::jsonb) else '[]'::jsonb end
  );
end $$;

create or replace function public.counsellor_students()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_counsellor() then perform public.forbid(); end if;
  return coalesce((
    select jsonb_agg(public.counsellor_student_case(s.student_id))
    from (select distinct student_id from public.counselling_requests where counsellor_id = auth.uid()) s
  ), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------------------
-- Administrator
-- ---------------------------------------------------------------------------

-- All requests WITHOUT the student's free-text details.
create or replace function public.admin_list_requests()
returns table (
  id uuid, student_id uuid, student_name text, student_email text, reason public.counselling_reason,
  preferred_date date, preferred_time public.preferred_time, preferred_mode public.session_mode,
  urgency public.request_urgency, status public.counselling_status, counsellor_id uuid,
  counsellor_name text, created_at timestamptz, updated_at timestamptz, is_demo boolean
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then perform public.forbid(); end if;
  return query
    select r.id, r.student_id, s.full_name, s.email::text, r.reason, r.preferred_date, r.preferred_time, r.preferred_mode,
      r.urgency, r.status, r.counsellor_id, c.full_name, r.created_at, r.updated_at, r.is_demo
    from public.counselling_requests r
    join public.profiles s on s.id = r.student_id
    left join public.profiles c on c.id = r.counsellor_id
    order by r.created_at desc;
end $$;

create or replace function public.admin_assign_request(p_request_id uuid, p_counsellor_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  r public.counselling_requests;
  v_name text;
begin
  if not public.is_admin() then perform public.forbid(); end if;
  select full_name into v_name from public.profiles where id = p_counsellor_id and role = 'counsellor' and status = 'active';
  if v_name is null then raise exception 'Choose an active counsellor.'; end if;
  select * into r from public.counselling_requests where id = p_request_id for update;
  if not found then raise exception 'That request could not be found.'; end if;
  if r.status in ('completed', 'cancelled') then raise exception 'This request is already closed.'; end if;

  update public.counselling_requests
    set counsellor_id = p_counsellor_id, status = case when status = 'pending' then 'assigned'::public.counselling_status else status end
    where id = p_request_id;
  -- Move any scheduled appointment to the new counsellor's responsibility by cancelling it.
  if r.counsellor_id is distinct from p_counsellor_id then
    update public.appointments set status = 'cancelled' where request_id = p_request_id and status = 'scheduled';
    update public.counselling_requests set status = 'assigned' where id = p_request_id and status = 'scheduled';
  end if;
  perform public.push_notification(p_counsellor_id, 'counselling', 'Request assigned to you', 'An administrator assigned a counselling request to you.');
  perform public.push_notification(r.student_id, 'counselling', 'Counsellor assigned', v_name || ' will be supporting you.');
  perform public.write_audit('request.assign', '→ ' || v_name, jsonb_build_object('request_id', p_request_id));
end $$;

-- Aggregated statistics. Students who opted out of anonymous analytics are
-- excluded from wellbeing aggregates; small groups are suppressed.
create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  k_min constant integer := 5;
  v_mood jsonb;
  v_mood_total integer;
begin
  if not public.is_admin() then perform public.forbid(); end if;

  with recent as (
    select m.mood
    from public.mood_entries m
    join public.profiles p on p.id = m.user_id
    where m.created_at >= now() - interval '30 days'
      and p.role = 'student'
      and coalesce((p.preferences -> 'privacy' ->> 'anonymousAnalytics')::boolean, true)
  )
  select
    (select count(*) from recent),
    (select jsonb_agg(jsonb_build_object('label', l.label, 'value', (select count(*) from recent r where r.mood = l.mood)) order by l.mood)
     from (values (1, 'Very Low'), (2, 'Low'), (3, 'Okay'), (4, 'Good'), (5, 'Very Good')) as l(mood, label))
  into v_mood_total, v_mood;

  return jsonb_build_object(
    'totalStudents', (select count(*) from public.profiles where role = 'student'),
    'activeStudents', (select count(*) from public.profiles where role = 'student' and status = 'active' and last_active_at >= now() - interval '30 days'),
    'totalCounsellors', (select count(*) from public.profiles where role = 'counsellor'),
    'counsellingRequests', (select count(*) from public.counselling_requests),
    'pendingRequests', (select count(*) from public.counselling_requests where status = 'pending'),
    'completedSessions', (select count(*) from public.appointments where status = 'completed'),
    'wellnessCheckins', (select count(*) from public.wellness_checkins),
    'resourceViews', (select coalesce(sum(views), 0) from public.resources),
    'aiConversations', (select count(*) from public.chat_sessions),
    'crisisEscalations', (select count(*) from public.safety_events where level = 3),
    'weeklyCheckins', (
      select jsonb_agg(jsonb_build_object(
        'label', to_char(d, 'Dy'),
        'value', (select count(*) from public.wellness_checkins c where c.created_at >= d and c.created_at < d + interval '1 day')
               + (select count(*) from public.mood_entries m where m.created_at >= d and m.created_at < d + interval '1 day')
      ) order by d)
      from generate_series(date_trunc('day', now()) - interval '6 days', date_trunc('day', now()), interval '1 day') d
    ),
    'requestsByReason', (
      select jsonb_agg(jsonb_build_object('label', initcap(replace(x.reason::text, '_', ' ')), 'value', (select count(*) from public.counselling_requests r where r.reason = x.reason)))
      from unnest(enum_range(null::public.counselling_reason)) as x(reason)
    ),
    'moodDistribution', case when v_mood_total >= k_min then v_mood else '[]'::jsonb end,
    'topResources', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'views', views)) from (select id, title, views from public.resources order by views desc limit 5) t), '[]'),
    'minimumGroupSize', k_min
  );
end $$;

-- Reported AI responses for quality review: assistant text only, never the student's messages.
create or replace function public.admin_reported_responses()
returns table (report_id uuid, reason text, assistant_reply text, reported_at timestamptz, reviewed boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then perform public.forbid(); end if;
  return query
    select r.id, r.reason, m.content, r.created_at, r.reviewed
    from public.message_reports r join public.chat_messages m on m.id = r.message_id
    where m.role = 'assistant'
    order by r.created_at desc limit 200;
end $$;

-- Removes every demo account (and, optionally, demo content).
create or replace function public.purge_demo_data(p_include_content boolean default false)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_users integer;
begin
  if auth.uid() is not null and not public.is_admin() then perform public.forbid(); end if;
  select count(*) into v_users from public.profiles where is_demo;
  -- Audit first: the calling admin may itself be a demo account.
  perform public.write_audit('demo.purge', 'Demo data', jsonb_build_object('users', v_users, 'content', p_include_content));
  delete from auth.users where id in (select id from public.profiles where is_demo);
  if p_include_content then
    delete from public.resources where is_demo;
    delete from public.wellness_exercises where is_demo;
  end if;
  return jsonb_build_object('deleted_users', v_users, 'content_removed', p_include_content);
end $$;

-- ---------------------------------------------------------------------------
-- Maintenance (scheduled via pg_cron in migration 4)
-- ---------------------------------------------------------------------------
create or replace function public.run_retention()
returns void language plpgsql security definer set search_path = ''
as $$
begin
  -- Per-student auto-delete of conversations (Profile → AI preferences).
  delete from public.chat_sessions s
  using public.profiles p
  where p.id = s.user_id
    and coalesce((p.preferences -> 'conversation' ->> 'autoDeleteDays')::int, 0) > 0
    and s.updated_at < now() - make_interval(days => (p.preferences -> 'conversation' ->> 'autoDeleteDays')::int);

  delete from public.rate_limits where window_start < now() - interval '1 day';
  delete from public.client_logs where created_at < now() - interval '30 days';
  delete from public.notifications where created_at < now() - interval '180 days';
end $$;
revoke all on function public.run_retention() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function public.forbid(text) from public, anon, authenticated;
grant execute on function
  public.mark_active(),
  public.record_resource_view(text),
  public.report_message(uuid, text),
  public.cancel_counselling_request(uuid),
  public.export_my_data(),
  public.counsellor_queue(),
  public.accept_counselling_request(uuid),
  public.update_counselling_status(uuid, public.counselling_status),
  public.schedule_appointment(uuid, timestamptz, integer, public.session_mode, text),
  public.update_appointment_status(uuid, public.appointment_status),
  public.counsellor_student_case(uuid),
  public.counsellor_students(),
  public.admin_list_requests(),
  public.admin_assign_request(uuid, uuid),
  public.admin_stats(),
  public.admin_reported_responses(),
  public.purge_demo_data(boolean)
to authenticated;
