-- =============================================================================
-- UMMABot · DEMO SEED (local development / demonstrations ONLY)
-- Runs automatically on `supabase db reset`. Every person below is fictional and
-- every row is flagged is_demo = true. Remove everything with:
--     select public.purge_demo_data(true);
-- On a hosted project it can be run once from the SQL Editor for a demo
-- environment. Never run it against a production project with real students.
-- Password for all demo accounts: UmmaDemo@2026
-- =============================================================================

create or replace function pg_temp.demo_user(p_id uuid, p_email text, p_name text, p_student_id text default null)
returns uuid language plpgsql as $$
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  ) values (
    '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email,
    extensions.crypt('UmmaDemo@2026', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}',
    jsonb_build_object('full_name', p_name, 'student_id', p_student_id, 'accepted_terms', true, 'is_demo', true,
      'preferences', jsonb_build_object('privacy', jsonb_build_object('saveChatHistory', true, 'shareCheckinSummaryWithCounsellor', true, 'anonymousAnalytics', true))),
    now() - interval '120 days', now(), '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), p_id, p_id::text, jsonb_build_object('sub', p_id::text, 'email', p_email), 'email', now(), now(), now());
  return p_id;
end $$;

do $$
declare
  amina uuid := '11111111-0000-4000-8000-000000000001';
  brian uuid := '11111111-0000-4000-8000-000000000002';
  fatuma uuid := '11111111-0000-4000-8000-000000000003';
  kevin uuid := '11111111-0000-4000-8000-000000000004';
  halima uuid := '11111111-0000-4000-8000-000000000005';
  yusuf uuid := '11111111-0000-4000-8000-000000000006';
  mariam uuid := '22222222-0000-4000-8000-000000000001';
  daniel uuid := '22222222-0000-4000-8000-000000000002';
  admin_id uuid := '33333333-0000-4000-8000-000000000001';
  s uuid;
  r uuid;
  d integer;
begin
  perform pg_temp.demo_user(amina, '53438@students.umma.ac.ke', 'Amina Hassan', 'BBIT/2024/53438');
  perform pg_temp.demo_user(brian, '41207@students.umma.ac.ke', 'Brian Otieno', 'BCOM/2023/41207');
  perform pg_temp.demo_user(fatuma, '52391@students.umma.ac.ke', 'Fatuma Ali', 'BED/2024/52391');
  perform pg_temp.demo_user(kevin, '33815@students.umma.ac.ke', 'Kevin Mwangi', 'BBIT/2022/33815');
  perform pg_temp.demo_user(halima, '60142@students.umma.ac.ke', 'Halima Abdi', 'BSN/2025/60142');
  perform pg_temp.demo_user(yusuf, '42776@students.umma.ac.ke', 'Yusuf Omar', 'BSIS/2023/42776');
  perform pg_temp.demo_user(mariam, 'demo.counsellor@umma.ac.ke', 'Dr. Mariam Yusuf');
  perform pg_temp.demo_user(daniel, 'daniel.kiprop@umma.ac.ke', 'Daniel Kiprop');
  perform pg_temp.demo_user(admin_id, 'demo.admin@umma.ac.ke', 'System Administrator');

  update public.profiles set role = 'counsellor', title = 'Senior Counsellor' where id = mariam;
  update public.profiles set role = 'counsellor', title = 'Counsellor' where id = daniel;
  update public.profiles set role = 'admin' where id = admin_id;
  update public.profiles set programme = 'Bachelor of Business Information Technology', faculty = 'Faculty of Business and Economics', year_of_study = 2, last_active_at = now() where id = amina;
  update public.profiles set last_active_at = now() - (random() * interval '20 days') where role = 'student' and id <> amina;

  -- Mood history (last 30 days, today left empty for the demo student)
  for d in 1..29 loop
    insert into public.mood_entries (user_id, mood, stress, sleep_quality, note, created_at)
    values (amina, 2 + (d % 4), 1 + ((d + 2) % 5), 2 + (d % 3), case when d = 3 then 'Group project deadline moved up. Felt a bit overwhelmed.' end,
            date_trunc('day', now()) - make_interval(days => d) + interval '20 hours');
  end loop;
  foreach s in array array[brian, fatuma, kevin, halima, yusuf] loop
    for d in 0..29 by 2 loop
      insert into public.mood_entries (user_id, mood, stress, sleep_quality, created_at)
      values (s, 1 + floor(random() * 5)::int, 1 + floor(random() * 5)::int, 1 + floor(random() * 5)::int, now() - make_interval(days => d));
    end loop;
    insert into public.wellness_checkins (user_id, type, answers) values (s, 'general', '{"g1":1,"g2":2,"g3":1,"g4":1,"g5":0}');
  end loop;

  insert into public.wellness_checkins (user_id, type, answers) values
    (amina, 'academic', '{"a1":2,"a2":2,"a3":1,"a4":1,"a5":1}'),
    (amina, 'sleep', '{"s1":2,"s2":1,"s3":2,"s4":1}');

  insert into public.journal_entries (user_id, title, body, created_at) values
    (amina, 'After the database CAT', 'It went better than I expected. The breathing exercise helped me settle.', now() - interval '3 days'),
    (amina, 'Small wins', 'Went for a walk after class. Felt lighter afterwards.', now() - interval '8 days');

  -- A past conversation
  insert into public.chat_sessions (id, user_id, title, topic, last_message_preview, updated_at)
  values (gen_random_uuid(), amina, 'Academic stress', 'academic_stress', 'What feels like the biggest pressure at the moment?', now() - interval '2 hours')
  returning id into s;
  insert into public.chat_messages (session_id, user_id, role, content, risk_level, created_at) values
    (s, amina, 'user', 'I have exams next week and I am struggling to organise my time.', 1, now() - interval '2 hours 1 minute'),
    (s, amina, 'assistant', E'It sounds like your studies are putting a lot of pressure on you right now.\n\nA few things that might help:\n• List everything that is due, then pick the single most urgent task.\n• Break that task into a first step you can finish in 25 minutes.\n\nWhat feels like the biggest pressure at the moment?', 1, now() - interval '2 hours');

  -- Counselling requests (inserted as service role: guard trigger is bypassed)
  insert into public.counselling_requests (student_id, reason, preferred_date, preferred_time, preferred_mode, details, status, counsellor_id, is_demo, created_at)
  values (amina, 'academic_stress', current_date + 2, 'morning', 'in_person', 'Feeling a lot of pressure ahead of end-of-semester exams.', 'scheduled', mariam, true, now() - interval '3 days')
  returning id into r;
  insert into public.appointments (request_id, student_id, counsellor_id, starts_at, duration_min, ends_at, mode, location, is_demo)
  values (r, amina, mariam, date_trunc('day', now()) + interval '2 days 10 hours', 50, now(), 'in_person', 'Counselling Office, Room 4', true);

  insert into public.counselling_requests (student_id, reason, preferred_date, preferred_time, details, urgency, is_demo, created_at) values
    (brian, 'anxiety', current_date + 3, 'afternoon', 'Struggling with worry before presentations.', 'routine', true, now() - interval '1 day'),
    (halima, 'personal_concern', current_date + 1, 'morning', 'Adjusting to university and living away from home.', 'priority', true, now() - interval '3 hours');
  insert into public.counselling_requests (student_id, reason, preferred_date, preferred_time, status, counsellor_id, is_demo) values
    (fatuma, 'relationship_concern', current_date + 4, 'evening', 'assigned', mariam, true),
    (yusuf, 'emotional_wellbeing', current_date + 1, 'morning', 'completed', mariam, true),
    (kevin, 'academic_stress', current_date + 2, 'afternoon', 'completed', daniel, true);

  insert into public.follow_up_tasks (counsellor_id, student_id, title, due_at) values
    (mariam, yusuf, 'Send follow-up resources on sleep routine', now() + interval '1 day'),
    (mariam, fatuma, 'Propose appointment times', now() + interval '6 hours');

  insert into public.counsellor_availability (counsellor_id, weekday, start_time, end_time) values
    (mariam, 1, '09:00', '13:00'), (mariam, 2, '10:00', '16:00'), (mariam, 3, '09:00', '13:00'), (mariam, 4, '13:00', '17:00');

  insert into public.safety_events (level, created_at) values (2, now() - interval '9 days'), (3, now() - interval '12 days');
end $$;
