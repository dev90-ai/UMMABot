-- =============================================================================
-- UMMABot — admin_stats: also suppress the booking-reason breakdown for small
-- groups (previously only the mood distribution was suppressed).
-- =============================================================================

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
    -- Suppressed until there are enough bookings that no single student's reason can be inferred.
    'requestsByReason', case when (select count(*) from public.counselling_requests) >= k_min then (
      select jsonb_agg(jsonb_build_object('label', initcap(replace(x.reason::text, '_', ' ')), 'value', (select count(*) from public.counselling_requests r where r.reason = x.reason)))
      from unnest(enum_range(null::public.counselling_reason)) as x(reason)
    ) else '[]'::jsonb end,
    'moodDistribution', case when v_mood_total >= k_min then v_mood else '[]'::jsonb end,
    'topResources', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'views', views)) from (select id, title, views from public.resources order by views desc limit 5) t), '[]'),
    'minimumGroupSize', k_min
  );
end $$;
