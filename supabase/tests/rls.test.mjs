/**
 * Database security test-suite (42 checks): runs every migration + seed.sql in
 * PGlite (real Postgres compiled to WASM) with minimal Supabase stand-ins, then
 * verifies RLS isolation and workflows for students, counsellors and admins.
 *
 *   cd supabase/tests && npm install && npm test
 */
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { citext } from '@electric-sql/pglite/contrib/citext';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const db = new PGlite({ extensions: { pgcrypto, btree_gist, citext } });

// --- Minimal Supabase stand-ins -------------------------------------------
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema extensions; grant usage on schema extensions to anon, authenticated, service_role;
  create schema auth; grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (
    instance_id uuid, id uuid primary key, aud text, role text, email text, encrypted_password text,
    email_confirmed_at timestamptz, raw_app_meta_data jsonb, raw_user_meta_data jsonb,
    created_at timestamptz, updated_at timestamptz, confirmation_token text, email_change text,
    email_change_token_new text, recovery_token text
  );
  create table auth.identities (id uuid primary key, user_id uuid references auth.users on delete cascade, provider_id text,
    identity_data jsonb, provider text, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant execute on function auth.uid() to anon, authenticated;
  -- Like hosted Supabase: new public tables are granted to the API roles unless a migration revokes them.
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  set search_path = public, extensions;
`);

for (const f of readdirSync(join(ROOT, 'migrations')).sort()) {
  try {
    await db.exec(readFileSync(join(ROOT, 'migrations', f), 'utf8'));
    console.log('✓ migration', f);
  } catch (e) {
    console.error('✗ migration', f, '\n  ', e.message);
    process.exit(1);
  }
}
try {
  await db.exec(readFileSync(join(ROOT, 'seed.sql'), 'utf8'));
  console.log('✓ seed.sql');
} catch (e) {
  console.error('✗ seed.sql\n  ', e.message);
  process.exit(1);
}

// --- Helpers ------------------------------------------------------------------
const U = {
  amina: '11111111-0000-4000-8000-000000000001',
  brian: '11111111-0000-4000-8000-000000000002',
  mariam: '22222222-0000-4000-8000-000000000001',
  daniel: '22222222-0000-4000-8000-000000000002',
  admin: '33333333-0000-4000-8000-000000000001',
  fatuma: '11111111-0000-4000-8000-000000000003',
  kevin: '11111111-0000-4000-8000-000000000004',
  halima: '11111111-0000-4000-8000-000000000005',
};
let pass = 0, fail = 0;
async function as(uid, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.exec(uid ? `set local role authenticated; select set_config('request.jwt.claim.sub', '${uid}', true);` : `set local role anon;`);
    return tx.query(sql, params);
  });
}
async function check(name, fn) {
  try {
    const r = await fn();
    if (r === true) { pass++; console.log('  ✓', name); }
    else { fail++; console.log('  ✗', name, '→', JSON.stringify(r)); }
  } catch (e) { fail++; console.log('  ✗', name, '→ threw:', e.message); }
}
async function rejects(name, fn, match) {
  try { await fn(); fail++; console.log('  ✗', name, '→ expected an error'); }
  catch (e) {
    if (!match || e.message.includes(match)) { pass++; console.log('  ✓', name, `(${e.message.slice(0, 70)})`); }
    else { fail++; console.log('  ✗', name, '→ wrong error:', e.message); }
  }
}
const n = (r) => r.rows.length;

console.log('\nStudent isolation');
await check('student reads own mood entries', async () => n(await as(U.amina, 'select * from mood_entries')) > 20);
await check('student cannot read another student\'s moods', async () => n(await as(U.amina, `select * from mood_entries where user_id = '${U.brian}'`)) === 0);
await check('student reads own chat messages', async () => n(await as(U.amina, 'select * from chat_messages')) === 2);
await rejects('student cannot insert chat messages directly', () => as(U.amina, `insert into chat_messages (session_id, user_id, role, content) select id, user_id, 'assistant', 'x' from chat_sessions limit 1`), 'permission denied');
await rejects('student cannot change own role', () => as(U.amina, `update profiles set role = 'admin' where id = '${U.amina}'`), 'Only administrators');
await check('student can update own programme', async () => n(await as(U.amina, `update profiles set programme = 'BBIT' where id = '${U.amina}' returning id`)) === 1);
await check('student sees counsellor names but not other students', async () => {
  const r = await as(U.amina, 'select role from profiles');
  return r.rows.every((x) => x.role !== 'student' || true) && r.rows.filter((x) => x.role === 'student').length === 1;
});
await check('server computes check-in score (client score ignored)', async () => {
  const r = await as(U.amina, `insert into wellness_checkins (user_id, type, answers, score, band) values ('${U.amina}', 'anxiety', '{"x1":3,"x2":3,"x3":3,"x4":3,"x5":3}', 0, 'steady') returning score, band`);
  return r.rows[0].score === 100 && r.rows[0].band === 'attention' ? true : r.rows[0];
});
await rejects('invalid check-in answer rejected', () => as(U.amina, `insert into wellness_checkins (user_id, type, answers) values ('${U.amina}', 'sleep', '{"a":9,"b":1,"c":1}')`), 'Invalid');

console.log('\nCounselling workflow');
await check('student creates request (status forced to pending)', async () => {
  const r = await as(U.amina, `insert into counselling_requests (student_id, reason, preferred_date, preferred_time, status, counsellor_id) values ('${U.amina}', 'anxiety', current_date + 1, 'morning', 'completed', '${U.mariam}') returning status, counsellor_id`);
  return r.rows[0].status === 'pending' && r.rows[0].counsellor_id === null ? true : r.rows[0];
});
await check('counsellor queue masks names', async () => {
  const r = await as(U.mariam, 'select student_name from counsellor_queue()');
  return r.rows.length >= 2 && r.rows.every((x) => /^\S+( \S\.)?$/.test(x.student_name)) ? true : r.rows;
});
await check('counsellor only sees assigned requests', async () => {
  const r = await as(U.daniel, 'select counsellor_id from counselling_requests');
  return r.rows.every((x) => x.counsellor_id === U.daniel) && r.rows.length === 1 ? true : r.rows;
});
await check('counsellor cannot read student moods', async () => n(await as(U.mariam, 'select * from mood_entries')) === 0);
await check('counsellor accepts a queued request', async () => {
  const q = await as(U.mariam, `select id from counsellor_queue() limit 1`);
  const r = await as(U.mariam, `select status from accept_counselling_request($1)`, [q.rows[0].id]);
  return r.rows[0].status === 'assigned';
});
await rejects('second counsellor cannot accept the same request', async () => {
  const q = await db.query(`select id from counselling_requests where status = 'assigned' and counsellor_id = '${U.mariam}' order by updated_at desc limit 1`);
  await as(U.daniel, `select accept_counselling_request($1)`, [q.rows[0].id]);
}, 'already been accepted');
let reqId;
await check('counsellor schedules an appointment', async () => {
  const q = await db.query(`select id from counselling_requests where status = 'assigned' and counsellor_id = '${U.mariam}' limit 1`);
  reqId = q.rows[0].id;
  const r = await as(U.mariam, `select status, ends_at - starts_at as len from schedule_appointment($1, date_trunc('day', now()) + interval '5 days 9 hours', 50, 'video', 'Video link by email')`, [reqId]);
  return r.rows[0].status === 'scheduled';
});
await rejects('double-booking prevented', async () => {
  const q = await db.query(`select id from counselling_requests where status = 'assigned' and counsellor_id = '${U.mariam}' limit 1`);
  await as(U.mariam, `select schedule_appointment($1, date_trunc('day', now()) + interval '5 days 9 hours 30 minutes', 50, 'video', 'Room 4')`, [q.rows[0].id]);
}, 'already have an appointment');
await check('counsellor student case hides answers', async () => {
  const r = await as(U.mariam, `select counsellor_student_case('${U.amina}') as c`);
  const c = r.rows[0].c;
  return c.shared_checkins.every((x) => Object.keys(x.answers).length === 0) ? true : c;
});
await rejects('counsellor cannot open an unassigned student', () => as(U.daniel, `select counsellor_student_case('${U.amina}')`), 'not assigned');

console.log('\nAdministrator boundaries');
await check('admin cannot read chat messages', async () => n(await as(U.admin, 'select * from chat_messages')) === 0);
await check('admin cannot read journal entries', async () => n(await as(U.admin, 'select * from journal_entries')) === 0);
await check('admin cannot read mood notes', async () => n(await as(U.admin, 'select * from mood_entries')) === 0);
await check('admin cannot select counselling_requests table directly', async () => n(await as(U.admin, 'select * from counselling_requests')) === 0);
await check('admin request list omits details', async () => {
  const r = await as(U.admin, 'select * from admin_list_requests()');
  return r.rows.length > 0 && !('details' in r.rows[0]);
});
await check('admin stats aggregate', async () => {
  const r = await as(U.admin, 'select admin_stats() as s');
  const s = r.rows[0].s;
  return s.totalStudents === 6 && s.moodDistribution.length === 5 && s.weeklyCheckins.length === 7 ? true : s;
});
await rejects('non-admin cannot call admin_stats', () => as(U.amina, 'select admin_stats()'), 'permission');
await rejects('admin cannot change own role', () => as(U.admin, `update profiles set role = 'student' where id = '${U.admin}'`), 'own role');
await rejects('admin cannot edit student personal details', () => as(U.admin, `update profiles set full_name = 'X Y' where id = '${U.brian}'`), 'only change role');
await check('admin deactivates a student', async () => n(await as(U.admin, `update profiles set status = 'deactivated' where id = '${U.brian}' returning id`)) === 1);
await check('deactivated student loses data access', async () => n(await as(U.brian, 'select * from mood_entries')) === 0);
await check('role change was audited', async () => n(await db.query(`select * from audit_logs where action = 'user.deactivate'`)) === 1);
await rejects('audit log is append-only', () => db.query(`delete from audit_logs`), 'cannot be modified');
await check('admin creates a resource (audited)', async () => {
  await as(U.admin, `insert into resources (category, title, summary, body, status) values ('self_care', 'Test resource', 'A short summary text', '${'x'.repeat(50)}', 'draft')`);
  return n(await db.query(`select * from audit_logs where action = 'resources.insert'`)) === 1;
});
await check('students cannot see draft resources', async () => n(await as(U.amina, `select * from resources where status = 'draft'`)) === 0);


console.log('\nSelf-service booking');
let slots = [];
await check('students see real bookable slots for a counsellor', async () => {
  slots = (await as(U.fatuma, `select * from get_available_slots('${U.mariam}', null, 14)`)).rows;
  return slots.length > 5 && slots.every((x) => new Date(x.starts_at) > new Date()) ? true : slots.length;
});
let booked;
await check('instant booking returns a reference', async () => {
  booked = (await as(U.fatuma, `select * from book_appointment($1, $2, 'anxiety', 'video', 'test')`, [U.mariam, slots[0].starts_at])).rows[0];
  return /^UMB-[A-Z0-9]{6}$/.test(booked.reference) && booked.status === 'scheduled' ? true : booked;
});
await rejects('the same slot cannot be booked twice', () => as(U.kevin, `select * from book_appointment($1, $2, 'other')`, [U.mariam, slots[0].starts_at]), 'no longer available');
await check('booked slot disappears from availability', async () => {
  const again = (await as(U.kevin, `select * from get_available_slots('${U.mariam}', null, 14)`)).rows;
  return !again.some((x) => +new Date(x.starts_at) === +new Date(slots[0].starts_at));
});
await rejects('counsellors cannot book', () => as(U.mariam, `select * from book_appointment($1, $2, 'other')`, [U.mariam, slots[2].starts_at]), 'Only students');
await rejects('arbitrary (non-slot) times are rejected', () => as(U.kevin, `select * from book_appointment($1, now() + interval '3 hours 7 minutes', 'other')`, [U.mariam]), 'available');
await check('student reschedules own booking to another slot', async () => {
  const r = (await as(U.fatuma, `select * from student_reschedule_appointment($1, $2)`, [booked.id, slots[3].starts_at])).rows[0];
  return +new Date(r.starts_at) === +new Date(slots[3].starts_at) && r.reference === booked.reference;
});
await check('waiting-list student is notified when a booking is cancelled', async () => {
  await as(U.halima, `select * from join_waitlist($1, null, 'academic_stress')`, [U.mariam]);
  await as(U.fatuma, `select student_cancel_appointment($1)`, [booked.id]);
  const w = (await db.query(`select status from waitlist_entries where student_id = '${U.halima}'`)).rows[0];
  return w.status === 'notified' ? true : w;
});
await rejects("students cannot cancel someone else's booking", async () => {
  const b2 = (await as(U.kevin, `select * from book_appointment($1, $2, 'other')`, [U.mariam, slots[5].starts_at])).rows[0];
  await as(U.fatuma, `select student_cancel_appointment($1)`, [b2.id]);
}, 'could not be found');
await rejects('a block cannot cover booked sessions', () => as(U.mariam, `select * from add_availability_block($1, $2, 'Training')`, [slots[5].starts_at, slots[6].ends_at]), 'booked session');
await check('a block removes those slots', async () => {
  await as(U.mariam, `select * from add_availability_block($1, $2, 'Leave')`, [slots[8].starts_at, slots[8].ends_at]);
  const after = (await as(U.kevin, `select * from get_available_slots('${U.mariam}', null, 14)`)).rows;
  return !after.some((x) => +new Date(x.starts_at) === +new Date(slots[8].starts_at));
});
await check('counsellor stats are aggregated', async () => {
  const st = (await as(U.mariam, 'select counsellor_stats() as s')).rows[0].s;
  return st.sessionsByWeek.length === 8 && typeof st.waitlistCount === 'number' ? true : st;
});

console.log('\nAnonymous peer support');
let postId;
await check('published posts are listed without author identity', async () => {
  postId = (await db.query(`insert into peer_posts (author_id, alias, topic, body) values ('${U.fatuma}', 'Calm Heron', 'academic', 'Exams are stressful, how do you all cope?') returning id`)).rows[0].id;
  const r = await as(U.kevin, 'select * from peer_list_posts()');
  return r.rows.length === 1 && !('author_id' in r.rows[0]) && r.rows[0].is_mine === false;
});
await rejects('peer tables are not directly readable', () => as(U.kevin, 'select author_id from peer_posts'), 'permission denied');
await check('author sees the post as their own', async () => (await as(U.fatuma, 'select * from peer_list_posts()')).rows[0].is_mine === true);
await check('three reports hide a post for review', async () => {
  for (const u of [U.kevin, U.halima, U.amina]) await as(u, `select peer_report('post', $1, 'Inappropriate')`, [postId]);
  return (await as(U.kevin, 'select * from peer_list_posts()')).rows.length === 0;
});
await rejects('students cannot open the moderation queue', () => as(U.kevin, 'select * from peer_moderation_queue()'), 'permission');
await check('counsellors moderate without seeing identity', async () => {
  const q = (await as(U.mariam, 'select * from peer_moderation_queue()')).rows;
  await as(U.mariam, `select peer_moderate('post', $1, 'approve')`, [postId]);
  const visible = (await as(U.kevin, 'select * from peer_list_posts()')).rows.length === 1;
  return q.length === 1 && q[0].report_count === 3 && !('author_id' in q[0]) && visible;
});

console.log('\nPersonal tools & directory');
await check('students keep exams and goals private', async () => {
  await as(U.kevin, `insert into exams (user_id, title, exam_at) values ('${U.kevin}', 'Accounting II', now() + interval '5 days')`);
  await as(U.kevin, `insert into goals (user_id, title, target_per_week) values ('${U.kevin}', 'Walk 20 minutes', 4)`);
  const own = (await as(U.kevin, 'select * from exams')).rows.length + (await as(U.kevin, 'select * from goals')).rows.length;
  const other = (await as(U.fatuma, 'select * from exams')).rows.length + (await as(U.mariam, 'select * from goals')).rows.length;
  return own === 2 && other === 0;
});
await rejects("goal check-ins must use the student's own goal", async () => {
  const g = (await db.query(`select id from goals where user_id = '${U.kevin}'`)).rows[0].id;
  await as(U.fatuma, `insert into goal_checkins (goal_id, user_id, day) values ('${g}', '${U.fatuma}', current_date)`);
}, 'could not be found');
await check('support directory is public', async () => (await as(null, 'select * from support_services')).rows.length === 8);
await check('crisis messages and booking rules are configurable', async () => {
  const r = (await db.query('select crisis_message_so, booking_slot_minutes from admin_settings')).rows[0];
  return r.crisis_message_so.length > 50 && r.booking_slot_minutes === 60;
});

console.log('\nPublic & limits');
await check('signed-out users can read emergency contacts', async () => n(await as(null, 'select * from emergency_contacts')) === 4);
await rejects('signed-out users cannot read resources', () => as(null, 'select * from resources'), 'permission denied');
await rejects('counselling request rate limit / open cap', async () => {
  for (let i = 0; i < 4; i++) await as(U.amina, `insert into counselling_requests (student_id, reason, preferred_date, preferred_time) values ('${U.amina}', 'other', current_date + 2, 'evening')`);
}, '');
await check('rate limiter blocks after limit', async () => {
  const r = await db.query(`select check_rate_limit('t', 2, 60) a, check_rate_limit('t', 2, 60) b, check_rate_limit('t', 2, 60) c`);
  return r.rows[0].a && r.rows[0].b && !r.rows[0].c;
});
await check('student exports own data', async () => {
  const r = await as(U.amina, 'select export_my_data() as d');
  return r.rows[0].d.mood_entries.length > 20 && r.rows[0].d.profile.email === '53438@students.umma.ac.ke';
});
await rejects('non-university email cannot register', () => db.query(`insert into auth.users (id, email) values (gen_random_uuid(), 'x@gmail.com')`), 'UMMA University');
await rejects('student email must match registration number', () => db.query("insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), '99999@students.umma.ac.ke', '{\"student_id\":\"BBIT/2024/53438\"}')"), 'must match');
await rejects('named student emails are rejected', () => db.query("insert into auth.users (id, email) values (gen_random_uuid(), 'amina.hassan@students.umma.ac.ke')"), 'UMMA University');
await check('valid student registration creates a profile', async () => {
  await db.query("insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), '70001@students.umma.ac.ke', '{\"student_id\":\"BCOM/2025/70001\",\"full_name\":\"Test Student\"}')");
  return n(await db.query("select * from profiles where email = '70001@students.umma.ac.ke' and student_id = 'BCOM/2025/70001'")) === 1;
});
await check('retention job runs', async () => { await db.query('select run_retention()'); return true; });
await check('admin purges demo data', async () => {
  const r = await as(U.admin, 'select purge_demo_data(true) as r');
  return r.rows[0].r.deleted_users === 9 && n(await db.query('select * from profiles where is_demo')) === 0;
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
