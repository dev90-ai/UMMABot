# UMMABot – AI-Powered Mental Health Support

A mobile wellbeing platform for **UMMA University** students. It combines AI-assisted
conversations, wellbeing tracking, guided exercises, a resource centre, counselling
referral and appointments, crisis support, and dashboards for counsellors and administrators.

> UMMABot is **not** a clinician. It never diagnoses, and it always routes concerning
> or crisis conversations towards human support.

| | |
|---|---|
| **Mobile** | React Native 0.86 · Expo **SDK 57** (runs in Expo Go 57.x) · TypeScript · Expo Router · Reanimated 4 · Gesture Handler |
| **Backend** | Supabase: Auth, Postgres with Row Level Security, Edge Functions (Deno), Storage |
| **AI** | Google Gemini, called **only** from the `chat` Edge Function. The key never ships in the app. |

```
React Native + Expo ──► Supabase Auth ──► Postgres (RLS)
        │
        └──► Edge Function `chat` ──► Safety rules ──► Gemini ──► Safety merge ──► reply
```

---

## 1. Run it on your phone (demo mode, no backend needed)

```bash
cd app
npm install
npx expo start
```

Scan the QR code with **Expo Go 57** (Android: inside Expo Go; iPhone: Camera app).
By default the app runs in **mock mode**: an on-device API with clearly labelled demo data.

| Role | Email | Password |
|---|---|---|
| Student | `53438@students.umma.ac.ke` | `UmmaDemo@2026` |
| Counsellor | `demo.counsellor@umma.ac.ke` | `UmmaDemo@2026` |
| Administrator | `demo.admin@umma.ac.ke` | `UmmaDemo@2026` |

The login screen has one-tap buttons for each demo role. *Profile → Data management → Reset demo data*
restores the sample data.

Phone and computer must be on the same Wi-Fi. If they aren't, run `npx expo start --tunnel`.

---

## 2. Connect the real backend (Supabase)

1. Create a project at [supabase.com](https://supabase.com), then link it:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   ```
2. **Database:** apply schema, security policies, functions and sample content:
   ```bash
   npx supabase db push
   ```
   *(Optional, demo environments only)* run `supabase/seed.sql` in the SQL Editor to create the demo accounts.
3. **Secrets and Edge Functions:**
   ```bash
   cp supabase/.env.example supabase/.env      # add your GEMINI_API_KEY
   npx supabase secrets set --env-file supabase/.env
   npx supabase functions deploy chat peer send-push client-log health
   ```
   Server push (optional): set `PUSH_WEBHOOK_SECRET` in `supabase/.env` (any long random string), then in the SQL Editor run
   `insert into app_private_config (key, value) values ('functions_url', 'https://<ref>.supabase.co/functions/v1'), ('push_webhook_secret', '<same secret>');`
4. **Auth settings** (Dashboard → Authentication): mirror `supabase/config.toml`. That means email confirmations on, minimum password length 10 with symbols, refresh-token rotation, and redirect URLs `ummabot://login` and `ummabot://reset-password`. Also configure a custom SMTP sender.
5. **App:** create `app/.env.local` from `app/.env.example`:
   ```
   EXPO_PUBLIC_API_MODE=supabase
   EXPO_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon key>
   ```
   Restart with `npx expo start -c`.
6. **Create the first administrator:** register normally, then in the SQL Editor run
   `update profiles set role = 'admin' where email = 'you@umma.ac.ke';`

---

## 3. Features by role

**Student:** Home (daily mood check-in, wellbeing status, daily recommendation, next exam, upcoming appointment, emergency access, recently viewed) · Chat (English and Somali, **voice messages** with speech-to-text, replies read aloud, in-app resource suggestions, history, rename/clear/delete, report response, safety escalation) · Wellness (mood trend and **mood history with notes**, six structured check-ins, exercises, private journal, **Exam Mode** with countdowns, **Pomodoro focus timer**, **personal goals**, **wellness challenges**, weekly activity summary) · Resources (10 categories, search, related reading) · **Peer support** (anonymous posts and replies, topics, report, community rules, automated screening) · **UMMA Support Directory** · Counselling (**instant booking** of a counsellor, date and time, booking reference, reschedule, cancel, **waiting list**) · Profile (account, privacy, notifications incl. wellness/exam/study-break reminders, AI language and voice, data export).

**Counsellor:** Dashboard (pending, upcoming, assigned students, follow-up tasks, **statistics**: sessions per week, booking reasons, cancellations, waiting list) · Requests · Appointments · Students (only those assigned; shared check-in *scores* only with consent) · **Peer-support moderation** · Profile (weekly hours, **blocked times**, security).

**Administrator:** Dashboard and analytics (aggregates only, small groups suppressed) · Users (activate/deactivate, role changes, audited) · Counselling (assign/reassign; students' written details hidden) · Resources and exercises (create/edit/publish/remove) · Settings (emergency contacts, support contacts, **support directory**, **crisis message (English/Somali)**, **booking rules**, **peer-support moderation**, AI kill-switch/model/limits/disclaimer, notifications, privacy, audit log, diagnostics).

**Languages.** The interface is English. UMMABot replies in English or Somali (automatic, or fixed in AI preferences); crisis messages are fixed text in both languages and editable by administrators. **Voice** uses Gemini for speech-to-text (audio is never stored) and the device's text-to-speech; a Somali voice is used if the phone has one installed, otherwise the reply is shown as text only.

**Peer support.** Every post and reply is screened (rule-based risk classifier, personal-details detection, Gemini moderation). Safe content publishes immediately; anything concerning, high-risk or unverifiable is hidden until a counsellor or admin reviews it. Crisis-level posts also show the author crisis support, create an anonymous safety event and alert moderators. Three student reports hide an item for review. Authors' identities are never returned to students or moderators.

### AI safety levels
| Level | Trigger examples | Behaviour |
|---|---|---|
| 1 General | exam stress, motivation | Supportive suggestions |
| 2 Concerning | persistent hopelessness, can't cope | Reply plus a counselling prompt |
| 3 Crisis | suicidal or self-harm intent, danger | **Fixed** crisis message (Gemini is not used); Immediate Support screen opens automatically |

The rule-based classifier (English, Swahili and a draft Somali list) runs on the device, so crisis support never waits on the network, and again on the server. The server also combines it with Gemini's own assessment and always uses the **higher** of the two levels. Emergency contacts work signed out and offline.

---

## 4. Security and operations checklist

| Requirement | Implementation |
|---|---|
| **Validation** | Zod schemas on the client (`app/src/lib/validation.ts`) and in Edge Functions; Postgres `CHECK` constraints; server-side check-in scoring trigger |
| **Rate limiting** | Client sliding window (UX) + Postgres-backed limits shared by all function instances (`check_rate_limit`: chat, voice, posts, comments, reports, bookings) + Supabase Auth rate limits |
| **CSP / headers** | Strict CSP, HSTS, `nosniff`, `X-Frame-Options: DENY`, `no-store` on every function response; CSP meta in the web document |
| **Caching** | Stale-while-revalidate query cache (in-memory, cleared on sign-out); offline cache for **public** content only |
| **SEO** | Web metadata, Open Graph, theme colour, `noindex` for private content |
| **UX** | UMMA University brand colours (navy #012A56, green #58A754, blue #086CB7); System/Light/Dark appearance on every role's settings page; skeletons, pull-to-refresh, empty/error states, toasts, haptics, accessibility labels, font scaling |
| **Monitoring** | Redacted client logs → `client-log` function → `client_logs`; structured JSON function logs; `/health` endpoint; admin Diagnostics |
| **Database security** | RLS on all tables, least-privilege grants, column-level grants, `SECURITY DEFINER` RPCs with pinned `search_path`, double-booking exclusion constraint, booking only through RPCs that re-check availability, peer tables with no client grants |
| **Auth** | Supabase Auth, university-domain enforcement in the DB, strong password policy, session in the device keychain, auto sign-out after 30 min in background |
| **Logs / audit** | Append-only `audit_logs` (role/status changes, content, settings, workflows); safety events stored with no identity |
| **Backups** | Supabase daily backups + PITR (enable in dashboard) + `scripts/backup.sh` / nightly GitHub Action (GPG-encrypted `pg_dump`) |
| **Pooling** | Functions use PostgREST over Supavisor; `config.toml` sets transaction pooling; backups use the session pooler |

**Privacy boundaries enforced in the database:** administrators cannot read chats, journals, mood notes, check-in answers, or students' request details. Counsellors only see requests and students assigned to them.

---

## 5. Tests

```bash
cd app && npx tsc --noEmit && npx expo-doctor                 # app typecheck and SDK alignment
cd supabase/tests && npm install && npm test                  # 67 database/RLS checks (PGlite)
npx deno test --allow-env supabase/functions/tests/           # safety and Gemini handling
```

The same checks run in `.github/workflows/ci.yml`.

---

## 6. Before real students use it

- [ ] Replace the **placeholder emergency numbers** (Admin → Settings → Emergency contacts)
- [ ] Remove demo data: `select public.purge_demo_data(true);`, then review the sample resources
- [ ] Have the counselling team review the AI prompt (`supabase/functions/_shared/gemini.ts`), crisis text and resources
- [ ] Legal/privacy review against the Kenya Data Protection Act, 2019; register with the ODPC if required
- [ ] Enable PITR, the nightly backup workflow and custom SMTP; set `ALLOWED_ORIGINS` if you deploy the web build
- [ ] Replace the **sample support-directory entries** (Admin → Settings → UMMA support directory) with verified contacts
- [ ] Have a qualified Somali-speaking mental-health professional review the **Somali crisis message**, the Somali risk phrases (`app/src/safety/riskClassifier.ts`, then `node app/scripts/sync-safety.mjs`) and sample Somali replies
- [ ] Gemini: the free tier has low per-minute/daily limits and was exhausted during testing; enable billing on the Google AI project before launch (the app retries and falls back to `gemini-flash-latest`, but voice, chat and moderation all share the quota)
- [ ] Build the app with EAS (`npx eas init`, then `npx eas build -p android`). Expo Go on Android cannot show reminders or receive push; the APK can. Push needs the EAS project id in `app.json`
- [ ] Counsellors set weekly hours under Profile → Availability before students can book them

## 7. Project structure

```
app/                     Expo app (SDK 57)
  src/app/               Routes: (auth), (student), counsellor/, admin/, crisis, legal/
  src/components/        UI kit, charts, chat, wellness, brand
  src/services/api/      API contract + mock/ and supabase/ implementations
  src/safety/            Risk classifier (synced to the server)
  src/lib/               validation, rate limiting, logging, secure storage
  scripts/               icon, sample-content and safety-sync generators
supabase/
  migrations/            schema → security/RLS → RPCs → defaults/jobs → sample content → client features → grants
  functions/             chat (text + voice), peer (screening), send-push, client-log, health (+ _shared, tests)
  tests/                 database security test suite
scripts/backup.sh        encrypted off-platform backups
```
