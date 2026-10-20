-- =============================================================================
-- UMMABot · Migration 2 · Security
-- Role helpers, protective triggers, audit & notification triggers, and
-- Row Level Security for every table.
--
-- Principles
--   * Students can only access their own data.
--   * Counsellors only access requests/students assigned to them (plus a
--     minimal queue view via RPC).
--   * Administrators manage accounts, content and settings, and see
--     aggregates. They have NO access to chats, journals, mood notes,
--     check-in answers or students' free-text request details.
--   * Every SECURITY DEFINER function pins search_path to '' and checks the
--     caller's role explicitly.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Role helpers
-- ---------------------------------------------------------------------------
create or replace function public.current_app_role()
returns public.user_role
language sql stable security definer set search_path = ''
as $$
  select p.role from public.profiles p where p.id = auth.uid() and p.status = 'active'
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce(public.current_app_role() = 'admin', false) $$;

create or replace function public.is_counsellor()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce(public.current_app_role() = 'counsellor', false) $$;

create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = ''
as $$ select public.current_app_role() is not null $$;

-- True when the calling counsellor is (or was) assigned to one of the student's requests.
create or replace function public.counsellor_assigned_to(p_student uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select public.is_counsellor() and exists (
    select 1 from public.counselling_requests r
    where r.student_id = p_student and r.counsellor_id = auth.uid()
  )
$$;

create or replace function public.actor_name()
returns text language sql stable security definer set search_path = ''
as $$ select coalesce((select full_name from public.profiles where id = auth.uid()), 'system') $$;

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end $$;

create or replace function public.write_audit(p_action text, p_target text, p_metadata jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.audit_logs (actor_id, actor_name, action, target, metadata)
  values (
    (select id from public.profiles where id = auth.uid()), -- null if the actor's account was just deleted
    public.actor_name(), p_action, left(coalesce(p_target, ''), 200), coalesce(p_metadata, '{}'::jsonb)
  );
end $$;
revoke all on function public.write_audit(text, text, jsonb) from public, anon, authenticated;

create or replace function public.push_notification(p_user uuid, p_kind public.notification_kind, p_title text, p_body text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.notifications (user_id, kind, title, body) values (p_user, p_kind, left(p_title, 80), left(p_body, 240));
end $$;
revoke all on function public.push_notification(uuid, public.notification_kind, text, text) from public, anon, authenticated;

-- Fixed-window rate limiter backed by Postgres (works across Edge Function instances).
create or replace function public.check_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_count integer;
begin
  insert into public.rate_limits as rl (key, window_start, count)
  values (p_key, v_window, 1)
  on conflict (key, window_start) do update set count = rl.count + 1
  returning count into v_count;
  return v_count <= p_limit;
end $$;
revoke all on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;

create or replace function public.enforce_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.check_rate_limit(p_key, p_limit, p_window_seconds) then
    raise exception 'Too many requests. Please wait and try again.' using errcode = 'P0429';
  end if;
end $$;
revoke all on function public.enforce_rate_limit(text, integer, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- New users → profile
-- ---------------------------------------------------------------------------
create or replace function public.allowed_email_domain(p_email text)
returns boolean language sql immutable set search_path = ''
-- Students: <registration number>@students.umma.ac.ke (e.g. 53438@...). Staff: name@umma.ac.ke.
as $$ select lower(p_email) ~ '^[0-9]{3,8}@students\.umma\.ac\.ke$' or lower(p_email) ~ '^[^@]+@umma\.ac\.ke$' $$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if not public.allowed_email_domain(new.email) then
    raise exception 'Registration is limited to UMMA University email addresses.';
  end if;
  -- Student emails carry the registration number; it must match the student ID.
  if lower(new.email) like '%@students.umma.ac.ke' and (
    nullif(trim(v_meta ->> 'student_id'), '') is null
    or split_part(upper(trim(v_meta ->> 'student_id')), '/', 3) <> split_part(lower(new.email), '@', 1)
  ) then
    raise exception 'Your registration number must match the number in your student email.';
  end if;
  insert into public.profiles (id, role, full_name, email, student_id, consent_accepted_at, preferences, is_demo)
  values (
    new.id,
    'student', -- roles are only ever elevated by an administrator
    left(coalesce(nullif(trim(v_meta ->> 'full_name'), ''), split_part(new.email, '@', 1)), 80),
    lower(new.email),
    nullif(upper(trim(v_meta ->> 'student_id')), ''),
    case when (v_meta ->> 'accepted_terms')::boolean then now() end,
    coalesce(v_meta -> 'preferences', '{}'::jsonb),
    coalesce((v_meta ->> 'is_demo')::boolean, false)
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Profile column protection
-- ---------------------------------------------------------------------------
create or replace function public.protect_profile_columns()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  -- Service role (Edge Functions, migrations) may change anything.
  if auth.uid() is null then return new; end if;

  if new.id <> old.id or new.email <> old.email or new.is_demo <> old.is_demo or new.created_at <> old.created_at then
    raise exception 'These account fields cannot be changed.';
  end if;

  if new.role <> old.role or new.status <> old.status then
    if not public.is_admin() then
      raise exception 'Only administrators can change roles or account status.';
    end if;
    if new.id = auth.uid() then
      raise exception 'Administrators cannot change their own role or status.';
    end if;
    perform public.write_audit(
      case when new.role <> old.role then 'user.role_change' when new.status = 'active' then 'user.activate' else 'user.deactivate' end,
      old.full_name,
      jsonb_build_object('from_role', old.role, 'to_role', new.role, 'from_status', old.status, 'to_status', new.status)
    );
  end if;

  -- Administrators may not edit a student's personal details or preferences.
  if public.is_admin() and new.id <> auth.uid() and (
    new.full_name <> old.full_name or new.preferences <> old.preferences or new.phone is distinct from old.phone
    or new.student_id is distinct from old.student_id or new.programme is distinct from old.programme
  ) then
    raise exception 'Administrators can only change role and status of other accounts.';
  end if;

  new.updated_at := now();
  return new;
end $$;

create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile_columns();

-- ---------------------------------------------------------------------------
-- Check-in scoring is computed server-side (cannot be forged by the client)
-- ---------------------------------------------------------------------------
create or replace function public.score_checkin()
returns trigger language plpgsql set search_path = ''
as $$
declare
  v_total integer := 0;
  v_count integer := 0;
  v_value jsonb;
begin
  if jsonb_typeof(new.answers) <> 'object' then
    raise exception 'Invalid check-in answers.';
  end if;
  for v_value in select value from jsonb_each(new.answers) loop
    if jsonb_typeof(v_value) <> 'number' or (v_value::text)::int not between 0 and 3 then
      raise exception 'Invalid check-in answer value.';
    end if;
    v_total := v_total + (v_value::text)::int;
    v_count := v_count + 1;
  end loop;
  if v_count < 3 or v_count > 10 then
    raise exception 'Please answer every question.';
  end if;
  new.score := round(v_total::numeric / (v_count * 3) * 100);
  new.band := case when new.score < 34 then 'steady' when new.score < 60 then 'moderate' else 'attention' end;
  new.created_at := now();
  return new;
end $$;

create trigger wellness_checkins_score before insert on public.wellness_checkins
  for each row execute function public.score_checkin();

-- ---------------------------------------------------------------------------
-- Appointments: keep ends_at in sync (feeds the no-overlap exclusion constraint)
-- ---------------------------------------------------------------------------
create or replace function public.set_appointment_end()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.ends_at := new.starts_at + make_interval(mins => new.duration_min);
  new.updated_at := now();
  return new;
end $$;

create trigger appointments_set_end before insert or update of starts_at, duration_min, status on public.appointments
  for each row execute function public.set_appointment_end();

-- ---------------------------------------------------------------------------
-- Counselling request guards: rate limits and immutable fields for students
-- ---------------------------------------------------------------------------
create or replace function public.guard_counselling_request_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_open integer;
begin
  if auth.uid() is null then return new; end if; -- service role / seed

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

create trigger counselling_requests_guard_insert before insert on public.counselling_requests
  for each row execute function public.guard_counselling_request_insert();

create or replace function public.notify_new_request()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  c record;
begin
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

create trigger counselling_requests_notify after insert on public.counselling_requests
  for each row execute function public.notify_new_request();

-- ---------------------------------------------------------------------------
-- Content audit triggers
-- ---------------------------------------------------------------------------
create or replace function public.audit_content_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_row jsonb;
begin
  if auth.uid() is null then return null; end if; -- seed / service role
  -- to_jsonb avoids referencing columns that don't exist on every table.
  v_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  perform public.write_audit(
    replace(tg_table_name, '_', '-') || '.' || lower(tg_op),
    coalesce(v_row ->> 'title', v_row ->> 'label', tg_table_name),
    jsonb_build_object('table', tg_table_name)
  );
  return null; -- AFTER trigger: return value is ignored
end $$;

create trigger resources_audit after insert or update or delete on public.resources
  for each row execute function public.audit_content_change();
create trigger exercises_audit after insert or update or delete on public.wellness_exercises
  for each row execute function public.audit_content_change();
create trigger emergency_contacts_audit after insert or update or delete on public.emergency_contacts
  for each row execute function public.audit_content_change();
create trigger admin_settings_audit after update on public.admin_settings
  for each row execute function public.audit_content_change();

-- Audit log is append-only. The single permitted change is the foreign key's
-- ON DELETE SET NULL, which anonymises the actor when an account is deleted.
create or replace function public.audit_logs_immutable()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.actor_id is not null and new.actor_id is null
     and (new.id, new.actor_name, new.action, new.target, new.metadata, new.created_at)
       = (old.id, old.actor_name, old.action, old.target, old.metadata, old.created_at) then
    return new;
  end if;
  raise exception 'Audit log entries cannot be modified.';
end $$;
create trigger audit_logs_no_update before update or delete on public.audit_logs
  for each row execute function public.audit_logs_immutable();

-- updated_at maintenance
create trigger chat_sessions_touch before update on public.chat_sessions for each row execute function public.touch_updated_at();
create trigger journal_entries_touch before update on public.journal_entries for each row execute function public.touch_updated_at();
create trigger resources_touch before update on public.resources for each row execute function public.touch_updated_at();
create trigger exercises_touch before update on public.wellness_exercises for each row execute function public.touch_updated_at();
create trigger counselling_requests_touch before update on public.counselling_requests for each row execute function public.touch_updated_at();
create trigger emergency_contacts_touch before update on public.emergency_contacts for each row execute function public.touch_updated_at();
create trigger admin_settings_touch before update on public.admin_settings for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;
alter table public.message_reports enable row level security;
alter table public.safety_events enable row level security;
alter table public.mood_entries enable row level security;
alter table public.wellness_checkins enable row level security;
alter table public.journal_entries enable row level security;
alter table public.wellness_exercises enable row level security;
alter table public.resources enable row level security;
alter table public.counselling_requests enable row level security;
alter table public.appointments enable row level security;
alter table public.follow_up_tasks enable row level security;
alter table public.counsellor_availability enable row level security;
alter table public.notifications enable row level security;
alter table public.emergency_contacts enable row level security;
alter table public.admin_settings enable row level security;
alter table public.audit_logs enable row level security;
alter table public.rate_limits enable row level security;
alter table public.client_logs enable row level security;

-- Start from least privilege, then grant precisely.
revoke all on all tables in schema public from anon, authenticated;

-- profiles ---------------------------------------------------------------
grant select, update on public.profiles to authenticated;
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid()
  or public.is_admin()
  or public.counsellor_assigned_to(id)
  or (role = 'counsellor' and public.is_active_user())
);
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_update_admin on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- chat (owner only; inserts go through the chat Edge Function) -----------
grant select, delete on public.chat_sessions to authenticated;
grant update (title, last_message_preview) on public.chat_sessions to authenticated;
create policy chat_sessions_owner_select on public.chat_sessions for select to authenticated using (user_id = auth.uid() and public.is_active_user());
create policy chat_sessions_owner_update on public.chat_sessions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy chat_sessions_owner_delete on public.chat_sessions for delete to authenticated using (user_id = auth.uid());

grant select, delete on public.chat_messages to authenticated;
create policy chat_messages_owner_select on public.chat_messages for select to authenticated using (user_id = auth.uid() and public.is_active_user());
create policy chat_messages_owner_delete on public.chat_messages for delete to authenticated using (user_id = auth.uid());

-- message reports: admins review reasons (content is fetched via RPC, assistant text only)
grant select, update (reviewed) on public.message_reports to authenticated;
create policy message_reports_admin on public.message_reports for select to authenticated using (public.is_admin());
create policy message_reports_admin_update on public.message_reports for update to authenticated using (public.is_admin());

-- safety_events: no direct access (aggregates via admin_stats RPC).

-- wellbeing: owner only --------------------------------------------------
grant select, insert, delete on public.mood_entries to authenticated;
create policy mood_owner_select on public.mood_entries for select to authenticated using (user_id = auth.uid() and public.is_active_user());
create policy mood_owner_insert on public.mood_entries for insert to authenticated with check (user_id = auth.uid() and public.current_app_role() = 'student');
create policy mood_owner_delete on public.mood_entries for delete to authenticated using (user_id = auth.uid());

grant select, insert, delete on public.wellness_checkins to authenticated;
create policy checkins_owner_select on public.wellness_checkins for select to authenticated using (user_id = auth.uid() and public.is_active_user());
create policy checkins_owner_insert on public.wellness_checkins for insert to authenticated with check (user_id = auth.uid() and public.current_app_role() = 'student');
create policy checkins_owner_delete on public.wellness_checkins for delete to authenticated using (user_id = auth.uid());

grant select, insert, update (title, body), delete on public.journal_entries to authenticated;
create policy journal_owner_all on public.journal_entries for all to authenticated
  using (user_id = auth.uid() and public.is_active_user())
  with check (user_id = auth.uid() and public.current_app_role() = 'student');

-- content ----------------------------------------------------------------
grant select, insert, update, delete on public.resources to authenticated;
create policy resources_read on public.resources for select to authenticated using ((status = 'published' and public.is_active_user()) or public.is_admin());
create policy resources_admin_insert on public.resources for insert to authenticated with check (public.is_admin());
create policy resources_admin_update on public.resources for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy resources_admin_delete on public.resources for delete to authenticated using (public.is_admin());

grant select, insert, update, delete on public.wellness_exercises to authenticated;
create policy exercises_read on public.wellness_exercises for select to authenticated using ((status = 'published' and public.is_active_user()) or public.is_admin());
create policy exercises_admin_insert on public.wellness_exercises for insert to authenticated with check (public.is_admin());
create policy exercises_admin_update on public.wellness_exercises for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy exercises_admin_delete on public.wellness_exercises for delete to authenticated using (public.is_admin());

-- counselling requests -----------------------------------------------------
-- Students: read own, create own. Counsellors: read assigned. Admins use the
-- admin_list_requests() RPC, which omits the free-text details.
grant select, insert on public.counselling_requests to authenticated;
create policy requests_student_select on public.counselling_requests for select to authenticated using (student_id = auth.uid() and public.is_active_user());
create policy requests_student_insert on public.counselling_requests for insert to authenticated with check (student_id = auth.uid() and public.current_app_role() = 'student');
create policy requests_counsellor_select on public.counselling_requests for select to authenticated using (counsellor_id = auth.uid() and public.is_counsellor());

-- appointments (writes via RPC only) ------------------------------------
grant select on public.appointments to authenticated;
create policy appointments_student_select on public.appointments for select to authenticated using (student_id = auth.uid() and public.is_active_user());
create policy appointments_counsellor_select on public.appointments for select to authenticated using (counsellor_id = auth.uid() and public.is_counsellor());
create policy appointments_admin_select on public.appointments for select to authenticated using (public.is_admin());

-- follow-up tasks: counsellor's own, only for their students ------------
grant select, insert, update (title, due_at, done), delete on public.follow_up_tasks to authenticated;
create policy tasks_counsellor_all on public.follow_up_tasks for all to authenticated
  using (counsellor_id = auth.uid() and public.is_counsellor())
  with check (counsellor_id = auth.uid() and public.counsellor_assigned_to(student_id));

-- availability ----------------------------------------------------------
grant select, insert, update, delete on public.counsellor_availability to authenticated;
create policy availability_counsellor_all on public.counsellor_availability for all to authenticated
  using (counsellor_id = auth.uid() and public.is_counsellor())
  with check (counsellor_id = auth.uid() and public.is_counsellor());
create policy availability_admin_read on public.counsellor_availability for select to authenticated using (public.is_admin());

-- notifications ---------------------------------------------------------
grant select, update (read), delete on public.notifications to authenticated;
create policy notifications_owner_select on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_owner_update on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_owner_delete on public.notifications for delete to authenticated using (user_id = auth.uid());

-- emergency contacts: readable by everyone, including signed-out users ---
grant select on public.emergency_contacts to anon, authenticated;
grant insert, update, delete on public.emergency_contacts to authenticated;
create policy contacts_public_read on public.emergency_contacts for select to anon, authenticated using (active or public.is_admin());
create policy contacts_admin_insert on public.emergency_contacts for insert to authenticated with check (public.is_admin());
create policy contacts_admin_update on public.emergency_contacts for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy contacts_admin_delete on public.emergency_contacts for delete to authenticated using (public.is_admin());

-- admin settings (no secrets) -------------------------------------------
grant select, update on public.admin_settings to authenticated;
create policy settings_read on public.admin_settings for select to authenticated using (public.is_active_user());
create policy settings_admin_update on public.admin_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- audit & logs: admins read only ----------------------------------------
grant select on public.audit_logs to authenticated;
create policy audit_admin_read on public.audit_logs for select to authenticated using (public.is_admin());
grant select on public.client_logs to authenticated;
create policy client_logs_admin_read on public.client_logs for select to authenticated using (public.is_admin());

-- rate_limits, safety_events: no policies → no access for anon/authenticated.

-- Sequences used by identity columns are only touched by definer functions / service role.
grant usage on schema public to anon, authenticated;
