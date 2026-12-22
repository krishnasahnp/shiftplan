# ShiftPilot — Implementation Plan Pack

> Working name: **ShiftPilot** (rename freely). A mobile-only, installable PWA for a supervisor/finance owner who runs workforce operations across **multiple workplaces (companies)**, each with **team members**, **duty rosters**, **geofenced check-in/out**, **payroll**, **reports** and **push/email notifications**.

Stack: **Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · shadcn/ui · Supabase (Postgres, Auth, Storage, Realtime, pg_cron) · Serwist (service worker) · Dexie (IndexedDB) · Firebase Cloud Messaging · Nodemailer (SMTP) · Vercel**.

---

## How to read this pack

| # | File | What it covers |
|---|------|----------------|
| 00 | `00-README.md` | This index, key decisions, glossary |
| 01 | `01-product-requirements.md` | Roles, permissions matrix, full feature list, user stories, acceptance criteria, privacy rules for pay/billing rates |
| 02 | `02-architecture-and-stack.md` | Stack + versions, system diagram, folder structure, env vars, research-driven constraints |
| 03 | `03-database-schema-and-rls.md` | Full Postgres schema (SQL), enums, indexes, views, RLS policies, helper functions |
| 04 | `04-auth-phone-pin.md` | Phone + 4-digit PIN login on top of Supabase Auth, lockout, change PIN, offline app-lock |
| 05 | `05-pwa-offline-native-feel.md` | Manifest, splash screens (iOS + Android), install prompts, no zoom/no copy, service worker, offline data + sync engine |
| 06 | `06-design-system-and-screens.md` | Urbanist + `#004aad` tokens, light/dark, bottom nav, bottom sheets, motion, component catalogue, every screen |
| 07 | `07-attendance-geofence-camera.md` | Check-in/out rules, 50–100 m geofence, in-app camera capture, offline check-ins, approvals, late detection |
| 08 | `08-roster-tasks-timesheets.md` | Recurring roster + date overrides, interactive roster grid, day Kanban, timesheets |
| 09 | `09-notifications-push-email.md` | FCM web push (Android + iOS), audiences, scheduling, late alerts, notification centre, SMTP email with report files |
| 10 | `10-payroll-and-reports.md` | Wage calculation, late rules, adjustments, pay runs, paid/scheduled status, reports + PDF/XLSX/CSV exports |
| 11 | `11-phased-roadmap.md` | **The build plan**: 10 phases, tasks, deliverables, definition of done, estimates |
| 12 | `12-testing-security-deployment.md` | Test strategy, device matrix, security checklist, Vercel + Supabase deployment, scheduler, monitoring, launch checklist |

Start with **01** (what) → **02** (how) → **11** (order of work). Use 03–10 as the detailed spec while building each phase.

---

## Key decisions (summary)

1. **Mobile-only UI.** Layout is locked to a phone frame (max-width 480px, centred) even on desktop, so the supervisor can still open it on a laptop without a broken layout.
2. **Auth = Supabase Auth sessions, PIN verified by our server.** Phone + PIN is checked against an Argon2 hash in a private table with lockout; on success the server mints a normal Supabase session (admin `generateLink` → `verifyOtp`). This keeps `auth.uid()` + Row Level Security working everywhere. See 04.
3. **Rate privacy is enforced in the database, not the UI.** Pay rates (what you pay members) and billing rates (what management pays you) live in separate supervisor-only tables. Workplace managers can't read pay rates. Team members can't read billing rates. RLS blocks it even if someone calls the API directly. See 01 §5 and 03.
4. **Photo check-in doesn't trust photo EXIF.** iOS and Android strip GPS metadata from browser camera captures, so the app takes the photo with an **in-app live camera** (`getUserMedia`, no gallery), and records GPS from the Geolocation API, device time and server time alongside it. See 07.
5. **Offline-first app shell.** Authenticated screens are client-rendered shells precached by Serwist. Data lives in IndexedDB (Dexie). Writes go through an **outbox** with idempotency keys and sync when the device is back online. See 05.
6. **Scheduling runs on Supabase `pg_cron`, not Vercel Cron.** Vercel Hobby cron runs once a day only. Minute-level jobs (scheduled notifications, late alerts) run from `pg_cron` + `pg_net`, which calls a secured Vercel route. See 09 and 12.
7. **Push = FCM using the same service worker as Serwist** (one SW, one scope). iOS push only works once the app is installed to the Home Screen and the user taps a button to allow it. The app guides users through that. See 09.
8. **All timestamps are stored in UTC (`timestamptz`).** Each workplace has an IANA timezone (default `Europe/London`). Shifts are defined in workplace-local time. Display uses the device timezone, with the workplace timezone shown when they differ.

---

## Glossary

| Term | Meaning |
|------|---------|
| **Supervisor** | You. Owner + finance. Full access to everything in your organisation. |
| **Organisation** | Your business account (tenant). Holds all workplaces. Built multi-tenant so it can become SaaS later. |
| **Workplace** | A company/site you supply staff to. Has name, address, map location, geofence radius, timezone and a main contact. |
| **Workplace Manager** | The workplace's main contact person. Logs in with phone + PIN and gets a dashboard for **their workplace only**. Never sees pay rates. |
| **Team Member** | A worker you manage (your brief calls each one a "team"). Has phone, PIN, hours per day/week, pay rate. |
| **Group** | Optional named set of team members (e.g. "Night shift – Site A") used for rosters and notification targeting. Your brief calls this "specific team". |
| **Pay rate** | £/hour you pay a team member. Supervisor-only (plus the member's own earnings view). |
| **Billing rate** | £/hour management pays you for that member/workplace. **Supervisor-only, always.** |
| **Roster template** | Recurring shift pattern (same start/end every day or per weekday). |
| **Shift** | A concrete dated shift generated from a template, or overridden for a specific date. |
| **Attendance** | A check-in/check-out record linked to a shift. |
| **Pay run** | A pay period (week/fortnight/month) with calculated pay items per member. |

---

## Research notes used in this plan (December 2026)

- Next.js 16 is the current major (16.x line; Turbopack default; `middleware.ts` → `proxy.ts`). Pin the exact patch at project start and track the monthly security releases.
- Serwist is the maintained successor of `next-pwa`. From v9.4 it can build the SW as a separate step after `next build` ("configurator" mode), and it precaches prerendered routes. The SW is disabled in `next dev` with Turbopack, so test PWA behaviour with a production build.
- iOS/iPadOS 16.4+ supports Web Push **only for Home Screen web apps**, and the permission request must come from a user gesture (tap).
- iOS needs `apple-touch-startup-image` link tags per device size for splash screens. Use `pwa-asset-generator` (supports dark-mode splash). Android builds its splash from the manifest (`icons`, `background_color`, `name`).
- Browser camera capture on iOS strips GPS EXIF (WebKit bugs 257534 / 263192).
- Vercel Cron on Hobby: once per day, with timing only within the hour. Pro allows frequent schedules.
- Supabase JWT signing keys (asymmetric) are GA. Use `getClaims()` server-side for fast verification.
- shadcn/ui is Tailwind v4 + React 19. Date picker = Popover/Drawer + Calendar (react-day-picker). The Drawer uses Vaul in the Radix variant and Base UI in the Base variant; this plan uses the **Radix variant**.
