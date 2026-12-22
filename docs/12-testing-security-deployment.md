# 12 — Testing, Security & Deployment

## 1. Test strategy

| Layer | Tool | What |
|---|---|---|
| Unit | Vitest | `lib/pay.ts`, `lib/time.ts` (tz, DST, overnight), `lib/geo.ts`, PIN utils, audience resolution, report model builders |
| Component | Testing Library | Form kit fields (validation, a11y), BottomNav, sheets |
| DB / RLS | pgTAP via `supabase test db` | For every table: supervisor/manager/member/anon can do only what 01 §4 allows. **Money tables return 0 rows for manager & member.** |
| API | Vitest + supertest-style fetch against `next start` + local Supabase | Login lockout, check-in validation (in/out of radius, offline drift), notify scoping, report money rule |
| E2E | Playwright (Pixel 7 + iPhone 15 emulation, geolocation + permissions mocked, offline mode) | Onboarding → login → check-in → roster → notification → report export |
| Manual device QA | Real devices | Install, splash, push, camera, GPS, offline (see §2) |
| Load | k6 (light) | Cron tick with 500 recipients; dashboard query at 50 workplaces / 1,000 members |

Example pgTAP privacy test:
```sql
select plan(3);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"<manager-uuid>","role":"authenticated"}', true);
select is((select count(*) from member_pay_rates)::int, 0, 'manager cannot read pay rates');
select is((select count(*) from billing_rates)::int, 0, 'manager cannot read billing rates');
select is((select count(*) from pay_items)::int, 0, 'manager cannot read pay items');
select * from finish();
```

## 2. Device QA matrix

| Device | OS / Browser | Must verify |
|---|---|---|
| iPhone 12+ | iOS 17, 18, 26 · Safari → Home Screen | Splash (light/dark), safe areas, push permission + delivery, camera, GPS, no zoom, keyboard not covering inputs |
| iPhone SE (small) | iOS 17+ | Layout at 375×667 |
| iPad (optional) | iPadOS | Frame centring |
| Pixel / Samsung mid-range | Android 13–16 · Chrome | Install prompt, splash, push, camera, GPS accuracy, back gesture behaviour |
| Low-end Android | Android 11+ | Performance, IndexedDB limits |
| Desktop Chrome | | Mobile frame, supervisor usability |

## 3. Security checklist

- [ ] RLS enabled on **every** table. CI fails if any public table has RLS disabled (query `pg_tables` + `relrowsecurity`).
- [ ] `pin_credentials`, `login_attempts` have no policies. The service role only reaches them from server code.
- [ ] Service/secret key only in server env. `import 'server-only'` in admin client modules.
- [ ] Argon2id + pepper for PINs. Lockout + IP/phone rate limits. Generic error messages. Timing-safe dummy verify.
- [ ] Weak PIN blocklist. Forced change on first login.
- [ ] All mutating API routes verify the session (`getClaims`) and role. Zod-validate every body.
- [ ] Money: server-side enforcement in reports/email (`include_money` only for supervisor recipients). No money in push payloads, logs or analytics events.
- [ ] Storage: private buckets, signed URLs (short expiry), path-scoped policies.
- [ ] Cron route protected by `CRON_SECRET` (Bearer). The secret lives in Supabase Vault, not in SQL text.
- [ ] Security headers (in `next.config.ts` `headers()`): `Content-Security-Policy` (self, supabase, googleapis, gstatic, firebase, fcmregistrations), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), geolocation=(self), microphone=()`.
- [ ] Google Maps key restricted by HTTP referrer + API. Firebase web config is public by design; the server credential stays secret.
- [ ] Audit log for: PIN resets, rate changes, attendance edits, pay adjustments, paid status, role changes.
- [ ] Dependency audit (`pnpm audit`, Dependabot), secret scanning in GitHub.
- [ ] Keep Next.js patched (monthly security releases: subscribe to the Next.js blog/security advisories).
- [ ] UK GDPR: privacy notice, lawful basis (contract/legitimate interest) for location at check-in, retention (photos 90 days, attendance per accounting needs, typically 6 years for pay records), subject access/export script, deletion script.
- [ ] Backups: Supabase PITR on the production project. Quarterly restore drill.

## 4. Deployment

### 4.1 Supabase
1. Create the prod project (London region). Enable extensions: postgis, pg_cron, pg_net, pgcrypto, btree_gist.
2. `supabase db push` migrations from CI (on main merge, after approval).
3. Auth: disable sign-ups and all providers; turn on asymmetric JWT signing keys; register the Custom Access Token Hook; set session/refresh lifetimes.
4. Storage buckets + policies (migration).
5. Vault: `select vault.create_secret('<CRON_SECRET>', 'cron_secret');`
6. Schedule jobs:
```sql
select cron.schedule('tick', '* * * * *', $$ select net.http_post(
  url := 'https://app.yourdomain.co.uk/api/cron/tick',
  headers := jsonb_build_object('Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='cron_secret'),'Content-Type','application/json'),
  body := '{}'::jsonb) $$);
select cron.schedule('gen-shifts', '15 2 * * *', $$ select generate_shifts(current_date, current_date + 21) $$);
select cron.schedule('cleanup-net', '0 3 * * *', $$ delete from net._http_response where created < now() - interval '2 days' $$);
```
7. Monitor `cron.job_run_details` (alert on failures).

### 4.2 Vercel
- Framework preset Next.js; Node runtime for API routes (`export const runtime = 'nodejs'`); function region `lhr1`.
- `vercel.json`:
```json
{
  "regions": ["lhr1"],
  "crons": [{ "path": "/api/cron/nightly", "schedule": "30 2 * * *" }],
  "headers": [
    { "source": "/sw.js", "headers": [
      { "key": "Cache-Control", "value": "no-cache, no-store, must-revalidate" },
      { "key": "Service-Worker-Allowed", "value": "/" } ] },
    { "source": "/manifest.webmanifest", "headers": [{ "key": "Cache-Control", "value": "public, max-age=3600" }] }
  ]
}
```
- `/api/cron/nightly` is the daily Hobby-compatible backup. Minute-level jobs come from `pg_cron`. On **Vercel Pro** you can instead move the tick to Vercel Cron (`* * * * *`) and drop `pg_net`.
- Build command: `next build` (+ `serwist build` if using configurator mode). Verify `/sw.js` exists in the output.
- Custom domain + HTTPS (required for SW, push, camera, geolocation).
- Env vars per environment (02 §5). Use a separate Firebase project and Supabase project for preview/staging.
- `maxDuration`: 60 s for `/api/cron/tick` and `/api/reports/*`.

### 4.3 Release process
- Trunk-based: feature branches → PR → preview deploy → QA on devices → merge → prod.
- Database migrations are backwards-compatible (expand → migrate → contract).
- SW versioning: bump the app version in `package.json`. The SW shows the update toast, and users get the new version on refresh.
- Feature flags in an `org_settings` table for risky features (photo check-in strict mode, auto-close).

## 5. Monitoring & ops
- Sentry: errors + performance (client and server), release tracking, source maps.
- Vercel Analytics + Speed Insights (Core Web Vitals on real devices).
- Health dashboard (supervisor-only "System" page): last cron tick time, pending scheduled notifications, push failure rate, email failures, outbox errors reported by clients.
- Alerts: cron hasn't run in 5 min; push failure rate > 20%; SMTP failures.

## 6. Launch checklist
- [ ] Installs on Android and iOS with the correct name, icon and splash (light/dark)
- [ ] Onboarding → Login (UK default) → forced PIN change works
- [ ] No zoom, no text copy on content, inputs still usable
- [ ] Light/dark follows the device and the manual override works
- [ ] Workplace with map location + 100 m geofence; manager login shared via WhatsApp
- [ ] Member created with pay + billing rates; manager and member cannot see restricted rates (verified via API, not just UI)
- [ ] Roster template + date override; member sees changes
- [ ] Geofence check-in, photo fallback, offline check-in sync verified on both platforms
- [ ] Late alert received by supervisor; scheduled urgent notice delivered to all audiences
- [ ] Notification centre, badges, deep links correct
- [ ] Daily/weekly/monthly/custom reports in PDF/XLSX/CSV; email with attachments delivered (SPF/DKIM pass)
- [ ] Pay run end to end; member sees Scheduled → Paid
- [ ] Lighthouse mobile ≥ 90; no console errors; Sentry clean for 48 h on staging
- [ ] RLS test suite green; security headers present; backups on
- [ ] Privacy notice live; retention jobs scheduled
