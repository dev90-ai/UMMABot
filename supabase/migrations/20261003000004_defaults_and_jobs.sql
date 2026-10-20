-- =============================================================================
-- UMMABot · Migration 4 · Default configuration and scheduled jobs
-- =============================================================================

insert into public.admin_settings (
  id, ai_enabled, ai_model, ai_disclaimer, max_messages_per_hour,
  university_support_email, university_support_phone, counselling_office_location,
  privacy_contact_email, app_version, notifications_enabled, default_checkin_reminder_time, data_retention_days
) values (
  true, true, 'gemini-3.5-flash',
  'UMMABot is an AI assistant that offers general wellbeing support. It is not a counsellor, doctor or emergency service and cannot diagnose or treat any condition.',
  60, 'counselling@umma.ac.ke', '+254 700 000 000', 'Student Affairs Block, Ground Floor',
  'privacy@umma.ac.ke', '1.0.0', true, '19:00', 365
) on conflict (id) do nothing;

-- PLACEHOLDER university numbers: an administrator must verify and replace
-- these in Admin → Settings → Emergency contacts before go-live.
insert into public.emergency_contacts (id, kind, label, description, phone, availability, sort_order, active) values
  ('ec-emergency', 'emergency', 'Emergency services', 'Police, ambulance and fire — for immediate danger.', '999', '24 hours', 1, true),
  ('ec-counselling', 'counselling', 'UMMA University Counselling Office', 'Confidential support from university counsellors.', '+254 700 000 000', 'Mon–Fri, 8:00 AM – 5:00 PM', 2, true),
  ('ec-campus', 'campus', 'Campus Security', 'On-campus safety and urgent assistance.', '+254 700 000 001', '24 hours', 3, true),
  ('ec-crisis', 'crisis_line', 'Kenya Red Cross Toll-Free Line', 'Free, confidential crisis and psychosocial support.', '1199', '24 hours', 4, true)
on conflict (id) do nothing;

-- Nightly retention job (pg_cron is available on Supabase; skipped elsewhere).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('ummabot-retention', '15 2 * * *', 'select public.run_retention();');
  end if;
exception when others then
  raise notice 'pg_cron not configured: %', sqlerrm;
end $$;
