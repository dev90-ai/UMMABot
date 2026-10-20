-- =============================================================================
-- UMMABot — tighten privileges on objects added in 20261004000006.
--
-- Supabase's default privileges grant ALL on new public tables (and EXECUTE on
-- new functions) to anon/authenticated. Migration 2 revoked those for the core
-- schema; this does the same for the client-feature tables so that each table
-- exposes only what the app uses. RLS remains the primary control.
-- =============================================================================

revoke all on
  public.availability_blocks,
  public.waitlist_entries,
  public.exams,
  public.goals,
  public.goal_checkins,
  public.activity_completions,
  public.challenge_enrollments,
  public.support_services,
  public.peer_posts,
  public.peer_comments,
  public.peer_reports,
  public.push_tokens,
  public.app_private_config
from anon, authenticated;

-- Counsellor blocked times: created through add_availability_block().
grant select, delete on public.availability_blocks to authenticated;
-- Waiting list: joined/left through RPCs.
grant select on public.waitlist_entries to authenticated;
-- Student-owned personal data (RLS: owner only).
grant select, insert, update, delete on public.exams, public.goals, public.goal_checkins, public.activity_completions, public.challenge_enrollments to authenticated;
-- Support directory: public read, admin write (RLS).
grant select on public.support_services to anon, authenticated;
grant insert, update, delete on public.support_services to authenticated;
-- Device push tokens (RLS: owner only).
grant select, insert, update, delete on public.push_tokens to authenticated;
-- peer_posts, peer_comments, peer_reports, app_private_config: no client access.
-- Peer content is read through peer_* RPCs that never return author ids.

-- Internal helpers are only called from SECURITY DEFINER functions and triggers.
revoke all on function
  public.slot_is_available(uuid, timestamptz, uuid),
  public.default_location(public.session_mode),
  public.guard_goal_checkin(),
  public.guard_activity_insert(),
  public.refresh_comment_count(),
  public.on_appointment_freed(),
  public.guard_counselling_request_insert(),
  public.notify_new_request()
from public, anon, authenticated;
-- Used by the appointments.reference column default and booking RPCs.
revoke all on function public.gen_booking_reference(), public.app_timezone() from public, anon;
grant execute on function public.gen_booking_reference(), public.app_timezone() to authenticated;

-- Future tables created by migrations are not exposed until explicitly granted.
alter default privileges in schema public revoke all on tables from anon, authenticated;
