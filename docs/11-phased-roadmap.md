# 11 — Phased Implementation Roadmap

Estimates assume **one experienced full-stack developer** (multiply ×0.6 for two). Each phase ends with a deployable Vercel preview and a demo on a real Android phone and a real iPhone.

| Phase | Name | Est. | Depends on |
|---|---|---|---|
| 0 | Foundations & tooling | 3–4 days | — |
| 1 | Design system, app shell & PWA core | 6–8 days | 0 |
| 2 | Auth (phone + PIN), profile, roles | 5–6 days | 1 |
| 3 | Workplaces, team members, rates, groups, share login | 7–9 days | 2 |
| 4 | Duty roster, Kanban, timesheets | 8–10 days | 3 |
| 5 | Attendance (geofence + camera), review queue | 7–9 days | 4 |
| 6 | Notifications (FCM, inbox, schedule, late alerts) + SMTP | 6–8 days | 5 |
| 7 | Dashboards & reports (PDF/XLSX/CSV, email, schedules) | 7–9 days | 5, 6 |
| 8 | Payroll | 5–6 days | 7 |
| 9 | Offline hardening, performance, security, QA, launch | 7–10 days | all |
| **Total** | | **≈ 61–79 dev-days (~3–4 months)** | |

---

## Phase 0 — Foundations & tooling

**Tasks**
- [ ] `pnpm create next-app@latest` (TypeScript, App Router, Tailwind v4, ESLint, `src/` off, Turbopack). Pin `next`, `react`, `react-dom` exact versions.
- [ ] Enable the React Compiler. Set strict TS, path aliases `@/*`.
- [ ] `npx shadcn@latest init` (Radix variant, new-york, CSS variables). Add the base components: button, card, drawer, sheet, dialog, alert-dialog, input, input-otp, label, form, field, select, command, popover, calendar, tabs, toggle-group, switch, slider, badge, avatar, skeleton, sonner, chart, table, carousel, progress, separator, scroll-area.
- [ ] Create the Supabase projects (dev + prod), region `eu-west-2` (London). Install the Supabase CLI, `supabase init`, link, local stack with Docker.
- [ ] Create the Firebase project and web app. Create the Google Cloud project for Maps (Maps JS API, Places API (New)) with a referrer-restricted key.
- [ ] Vercel project connected to GitHub. Envs for Preview/Production. Region `lhr1`.
- [ ] GitHub Actions: lint, typecheck, unit tests, Supabase migration check, Playwright smoke on preview.
- [ ] Husky + lint-staged + Prettier + commitlint.
- [ ] Sentry init (client + server).
- [ ] ADRs (`/docs/adr`): rendering strategy (static shells), Serwist build mode, PIN auth approach, scheduler choice.

**Done when:** a "Hello" page deploys to Vercel preview, CI is green and the local Supabase is running.

---

## Phase 1 — Design system, app shell & PWA core

**Tasks**
- [ ] Urbanist via `next/font/google`. Tokens in `globals.css` (light/dark) per 06 §2. `next-themes` (System/Light/Dark) syncs the `theme-color` meta.
- [ ] Mobile frame wrapper (max-w-[480px], centred, desktop backdrop).
- [ ] `AppShell`: collapsing large-title header, `BottomNav` (5 tabs with animated pill, badge), `SheetHost`, `PageTransition`, `PullToRefresh`, `OfflineBanner`, `SyncChip` (stub), `FAB`.
- [ ] Form kit: PhoneField, PinField (+ keypad), DateField, DateRangeField, TimeField (wheel), DateTimeField, MoneyField, NumberStepper, SelectField, MultiSelectField, SegmentedControl, SwitchRow. Storybook or a `/dev/kit` page.
- [ ] `NativeGuards` (no zoom/copy/callout) + CSS per 05 §4.
- [ ] `manifest.ts`, icons, maskable icon, **splash assets via pwa-asset-generator (light + dark)**, apple meta tags, splash link tags.
- [ ] Serwist: `app/sw.ts`, precache, offline fallback page, update toast.
- [ ] `InstallPrompt` (Android `beforeinstallprompt`, iOS guided sheet, in-app-browser detection) + the `/install` page.
- [ ] In-app animated splash overlay.
- [ ] Onboarding carousel (3 slides, stored flag) → Login route (UI only).
- [ ] Empty/skeleton/error state components.

**Done when:** on Android the app installs with the correct icon + splash, and on iOS "Add to Home Screen" shows the correct splash in light and dark. No zoom or text selection is possible, the theme follows the device, and the app opens offline to the shell.

---

## Phase 2 — Auth (phone + PIN), profile, roles

**Tasks**
- [ ] Migrations: `organizations`, `profiles`, `pin_credentials`, `login_attempts`, enums, helper functions, RLS (03).
- [ ] Supabase Auth settings: disable sign-ups/providers, long refresh-token lifetime. Asymmetric JWT signing keys on. Custom Access Token Hook adds `user_role` + `org_id`.
- [ ] `lib/supabase/{client,server,admin}.ts` with `@supabase/ssr`. `proxy.ts` refresh + redirect.
- [ ] `/api/auth/login` (Argon2id, lockout, rate limit, generateLink → verifyOtp), `/api/auth/logout`, `/api/auth/change-pin`.
- [ ] Bootstrap script: `scripts/create-supervisor.ts` (creates the org + first supervisor).
- [ ] Login UI wired up: errors, lockout countdown, `?phone=` prefill, forced change-PIN flow.
- [ ] `AuthGate` (offline-capable session snapshot in Dexie), role-aware nav.
- [ ] Profile screen (name, email, avatar upload to the `avatars` bucket, theme). Change PIN (3-step).
- [ ] Optional app lock (PBKDF2 verifier, idle timer).
- [ ] Tests: unit (pin utils, weak PINs), integration (login success/fail/lockout), pgTAP (profiles RLS).

**Done when:** the supervisor logs in with +44 phone + PIN. Wrong PINs lock the account after 5 attempts. The first login forces a PIN change. Sessions persist across app restarts.

---

## Phase 3 — Workplaces, team members, rates, groups, share login

**Tasks**
- [ ] Migrations: `workplaces` (PostGIS), `workplace_managers`, `member_details`, `workplace_members`, `member_pay_rates`, `billing_rates`, `groups`, `group_members`, `audit_log`, column-guard triggers, RLS.
- [ ] `PlacesField` + `MapPinField` (draggable map, radius slider + circle), timezone select (default Europe/London).
- [ ] Workplace CRUD (multi-step sheet), list, detail shell with tabs, archive.
- [ ] Main contact → creates a Workplace Manager user (`/api/users` role `workplace_manager`) + share login.
- [ ] Member CRUD (multi-step sheet): personal, work (workplaces, groups, hours/day, hours/week), **rates** (pay rate; billing rate per workplace; lock badges), PIN (auto/typed) → `create_member_tx` RPC.
- [ ] **Share login card**: Web Share API, WhatsApp `wa.me`, SMS, mailto/SMTP, copy. Reset PIN flow.
- [ ] Teams tab: members/groups lists, search, filters, swipe actions (call, alert stub, edit).
- [ ] Member detail (tabs, stubs for roster/attendance/earnings).
- [ ] Rate history UI (effective-dated changes).
- [ ] Manager: workplace details edit (guarded columns), team list without money.
- [ ] **Privacy tests**: pgTAP + API tests proving the manager and member JWTs get no rows from `member_pay_rates`, `billing_rates`, `pay_runs`, and no other members' `pay_items`.

**Done when:** the supervisor creates 3 workplaces with map locations and 10 members with rates, shares a login to WhatsApp, the manager logs in and sees their workplace without any money, and the privacy tests pass.

---

## Phase 4 — Duty roster, Kanban, timesheets

**Tasks**
- [ ] Migrations: `roster_templates`, `shifts` (exclusion constraint), `tasks`, `generate_shifts()`, RLS.
- [ ] Template editor (same every day ↔ per weekday, effective from).
- [ ] Shift generation on template save (regenerate future untouched shifts) + nightly job placeholder.
- [ ] Interactive roster: week grid (sticky row/col, chips, tap-to-edit sheet, quick add, long-press copy/paste, copy last week, publish & notify stub), day timeline view, month view.
- [ ] Shift editor ("this day only / all future weekdays / every day").
- [ ] Validation warnings (hours/day, hours/week, rest gap).
- [ ] Day Kanban per workplace (dnd-kit, fractional positions, create/edit sheet, filters), with member check-in info (stub until Phase 5).
- [ ] Timesheet view (per member per day; totals) – reads attendance once Phase 5 lands.
- [ ] Member roster list + calendar. Manager read-only roster + Kanban edit.
- [ ] Realtime subscriptions for shifts/tasks.

**Done when:** the supervisor sets a 09:00–17:00 every-day pattern, overrides Wednesday to 10:00–14:00, members see it immediately, and the Kanban drag works on a phone.

---

## Phase 5 — Attendance (geofence + camera), review queue

**Tasks**
- [ ] Migrations: `attendance`, `attendance_edits`, `sent_alerts`, storage bucket `checkin-photos` + policies.
- [ ] `lib/geo.ts` (haversine, accuracy logic), location permission pre-prompt.
- [ ] Check-in screen: map + geofence circle + distance + orb animations. Check-out.
- [ ] `/api/attendance/checkin|checkout` with PostGIS validation, shift linking, late minutes, idempotency.
- [ ] In-app camera (`getUserMedia`, front/back toggle, watermark, webp) → upload → flagged record.
- [ ] Offline capture path: Dexie + outbox + blob store (full engine in Phase 9, but the check-in path must work offline from day one).
- [ ] Clock-skew measurement on each sync (server `Date` header vs device).
- [ ] Review queue (approve/reject/edit with reason, bulk approve). Manual attendance.
- [ ] Forgotten check-out logic. Live board on dashboards (Realtime).
- [ ] Timesheets now use real data. Kanban cards show check-in/out times.

**Done when:** inside the geofence check-in succeeds in under 3 s, outside it the photo fallback is offered, offline check-ins sync later with the original time, and the supervisor can approve photo check-ins.

---

## Phase 6 — Notifications (FCM, inbox, scheduling, late alerts) + SMTP

**Tasks**
- [ ] Migrations: `notifications`, `notification_recipients`, `push_tokens`, `notification_prefs`, `email_log`, RLS.
- [ ] Firebase client in the Serwist SW (`onBackgroundMessage`, `notificationclick`), `enablePush()` with the iOS install gate, token register/refresh/cleanup.
- [ ] `/api/notify/send` with audience scoping by role. Immediate dispatch via `after()`.
- [ ] `pg_cron` + `pg_net` → `/api/cron/tick` (secret in Vault). Dispatcher with `SKIP LOCKED`.
- [ ] Shift reminders, late alerts, escalations, forgotten check-out pushes (deduplicated).
- [ ] Compose sheet (audience → message → options → schedule → preview). Quick Alert presets. Scheduled list (edit/cancel).
- [ ] Notification centre (filters, swipe, deep links, acknowledge, Sent tab with stats), header bell badge, `setAppBadge`.
- [ ] Nodemailer transport, React Email templates, optional email copy of notices, email log.
- [ ] Notification settings (reminder minutes, late alerts, quiet hours, email copies).
- [ ] "Running late" quick message from members.

**Done when:** a scheduled urgent notice reaches an installed iPhone and an Android phone within 1 minute of the scheduled time, tapping it opens the right screen, and late alerts fire to the supervisor 5 min after a missed start.

---

## Phase 7 — Dashboards & reports

**Tasks**
- [ ] Supervisor dashboard: hero, period switcher (Today/Week/Month/Custom), KPI cards, live strip, workplace cards with shift ribbon, flagged alerts, charts (hours by day stacked by workplace), margin KPIs (server-computed).
- [ ] Manager dashboard (workplace-scoped, no money) + member home (next shift, orb, tasks, weekly progress ring, earnings so far via `my_earnings`).
- [ ] Reports engine: queries → ReportModel → PDF (`@react-pdf/renderer`), XLSX (`exceljs`), CSV.
- [ ] Report builder UI with preview, download, Web Share with files, email (SMTP attachments or signed links).
- [ ] Money visibility enforcement (server rule + tests).
- [ ] Report schedules (CRUD + cron processing in workplace tz).

**Done when:** the supervisor exports a weekly report for Site A as PDF and XLSX, emails a money-free version to the manager, and gets a scheduled Monday report automatically.

---

## Phase 8 — Payroll

**Tasks**
- [ ] Migrations: `pay_runs`, `pay_items`, org payroll settings (late rule, rounding, NMW warning value).
- [ ] `lib/pay.ts` (`calcPay`, `pickRate`, `lateDeduction`) with exhaustive unit tests (rate changes mid-period, multiple workplaces, overnight shifts, DST weekend, rejected/flagged records).
- [ ] `/api/payroll/run` (create/recalculate), finalise/re-open, adjustments (audited).
- [ ] Pay run list/detail UI, pay item sheet, bulk schedule/mark paid, payment method/ref.
- [ ] Member Earnings screen with statuses + payslip PDF.
- [ ] Push to members on scheduled/paid.
- [ ] Margin report (supervisor).

**Done when:** a December pay run calculates correctly against a hand-checked spreadsheet, adjustments and paid status flow through to the member's app, and margin per workplace is visible only to the supervisor.

---

## Phase 9 — Offline hardening, performance, security, QA, launch

**Tasks**
- [ ] Full sync engine: delta pulls for all tables, outbox for all offline-capable mutations, retries/backoff, error surfacing (More → Sync status), storage persistence, data window pruning.
- [ ] Offline test matrix (airplane mode on each flow: open app, view roster, check in/out with photo, move task, read notifications, compose queued notice).
- [ ] App lock QA. Logout wipes data.
- [ ] Performance: bundle analysis, dynamic imports (maps, charts, pdf), image optimisation, Lighthouse ≥ 90 mobile, React Profiler pass.
- [ ] Accessibility: contrast in both themes, focus order, screen-reader labels on icon buttons, reduced motion.
- [ ] Security review (checklist in 12): RLS tests for every table, rate limits, headers (CSP, HSTS, Permissions-Policy allowing camera/geolocation on self only), secret scanning, dependency audit.
- [ ] Device QA matrix (12 §2). Fix iOS quirks (safe areas, keyboard overlap, `100dvh`, camera track cleanup).
- [ ] Data retention jobs (photos), privacy notice, data export/delete scripts.
- [ ] Production cut-over: prod Supabase migrations, prod Firebase, SMTP domain DNS (SPF/DKIM/DMARC), Vercel production domain, `pg_cron` pointing at prod, backups (PITR), Sentry alerts.
- [ ] Onboard real workplaces/members (CSV import tool is optional: stretch goal).

**Done when:** everything in the launch checklist (12 §6) is ticked.

---

## Phase 10+ — Backlog / future
- Client invoices from billing rates (PDF invoice per workplace/period, sent by email).
- PAYE payroll provider export/integration; Xero/QuickBooks export.
- Leave/holiday requests and approvals; shift swap requests between members.
- Multi-supervisor organisation with fine-grained permissions; SaaS sign-up for other agencies.
- Multi-language (Polish, Romanian, Urdu, Nepali…).
- Native wrappers (TWA for Play Store via Bubblewrap; Capacitor for App Store) if you want store listings or stronger background features.
- NFC/QR check-in points at workplaces as an extra anti-spoof method.

---

## Suggested sprint plan (2-week sprints)

| Sprint | Phases |
|---|---|
| S1 | 0 + 1 |
| S2 | 2 + start 3 |
| S3 | finish 3 + start 4 |
| S4 | finish 4 + 5 |
| S5 | 6 |
| S6 | 7 + 8 |
| S7 | 9 (hardening + launch) |
