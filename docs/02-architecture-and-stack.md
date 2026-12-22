# 02 — Architecture & Tech Stack

## 1. Stack (pin exact versions at project start)

| Layer | Choice | Notes |
|---|---|---|
| Framework | **Next.js 16.x** (App Router, Turbopack, React Compiler on) | Node ≥ 20.9. Use `proxy.ts` (formerly middleware) for route guarding online. |
| UI runtime | React 19.x | |
| Language | TypeScript 5.x, `strict: true` | |
| Styling | **Tailwind CSS v4** (`@theme` tokens in CSS) | |
| Components | **shadcn/ui** (Radix variant, `new-york` style) | Button, Card, Drawer (Vaul), Sheet, Dialog, AlertDialog, Calendar (react-day-picker v9), Popover, InputOTP, Form, Field, Select, Combobox/Command, Tabs, Toggle Group, Switch, Slider, Badge, Avatar, Skeleton, Sonner, Chart (Recharts), Table, Carousel, Progress, Separator, ScrollArea |
| Icons | lucide-react | |
| Motion | `motion` (Framer Motion) | Page transitions, sheet springs, list reorder |
| Forms | react-hook-form + zod (+ `@hookform/resolvers`) | Shared zod schemas client/server |
| Server state | TanStack Query v5 + `persistQueryClient` (IndexedDB persister) | |
| Local DB | **Dexie 4** (IndexedDB) | Offline tables + outbox |
| Client state | Zustand (UI-only state: sheets, theme, install prompt) | |
| Dates | date-fns v4 + `@date-fns/tz` (TZDate) | IANA timezones |
| Phone | `react-phone-number-input` + `libphonenumber-js` | Default `GB` |
| Maps | `@vis.gl/react-google-maps` + Places API (New) autocomplete | Map pin picker |
| Geo math | Haversine in a small util (no dependency) | Also re-validated server-side with PostGIS `ST_DWithin` |
| Drag & drop | `@dnd-kit/core` + `@dnd-kit/sortable` | Kanban + roster copy |
| Charts | shadcn Chart (Recharts) | Dashboards |
| PWA / SW | **Serwist 9.x** (`@serwist/next`, `serwist`) | Precache + runtime caching + push handler |
| Push | Firebase JS SDK (`firebase/messaging`) client; `firebase-admin` server (FCM HTTP v1) | |
| Email | Nodemailer (SMTP) + React Email templates | |
| Exports | `@react-pdf/renderer` (PDF), `exceljs` (XLSX), CSV by hand | Node runtime functions |
| Backend | **Supabase**: Postgres 15+, Auth, Storage, Realtime, `pg_cron`, `pg_net`, PostGIS | |
| Auth helper | `@supabase/ssr`, `@supabase/supabase-js` | Cookie sessions |
| PIN hashing | `@node-rs/argon2` (Argon2id) | Server only |
| Rate limiting | Postgres-backed counters (see 04) or Upstash Redis | |
| Hosting | **Vercel** (Fluid compute, Node runtime for API routes) | Region near Supabase (e.g. `lhr1` + Supabase `eu-west-2`) |
| Monitoring | Sentry (client + server), Vercel Analytics/Speed Insights | |
| Testing | Vitest, Testing Library, Playwright (mobile emulation), pgTAP / Supabase tests for RLS | |
| Tooling | pnpm, ESLint, Prettier, Husky + lint-staged, GitHub Actions | |

## 2. System diagram

```mermaid
flowchart LR
  subgraph Device[Phone - installed PWA]
    UI[Next.js client shell\nReact + shadcn]
    SW[Service Worker\nSerwist + FCM handler]
    IDB[(IndexedDB\nDexie: data + outbox + photos)]
    UI <--> IDB
    UI <--> SW
  end

  subgraph Vercel
    RH[Route Handlers / Server Actions\n/api/auth/* /api/sync/* /api/notify/* /api/reports/* /api/cron/*]
    SSR[Static app shells\n+ public pages]
  end

  subgraph Supabase
    AUTH[Auth\nsessions + JWT]
    PG[(Postgres + PostGIS\nRLS)]
    ST[Storage\ncheckin-photos, avatars, reports]
    RT[Realtime]
    CRON[pg_cron + pg_net]
  end

  FCM[Firebase Cloud Messaging]
  SMTP[SMTP provider]
  GMAPS[Google Maps / Places]

  UI -- supabase-js (RLS) --> PG
  UI -- realtime --> RT
  UI -- upload --> ST
  UI -- fetch --> RH
  RH -- service role --> PG
  RH --> AUTH
  RH --> FCM
  RH --> SMTP
  CRON -- HTTPS + secret --> RH
  FCM -- web push --> SW
  UI --> GMAPS
```

**Rules**
- The client reads and writes through `supabase-js` with the user's JWT, so RLS applies.
- Anything privileged runs only in route handlers / server actions with the service role key: login, creating users, sending push, generating reports, pay calculations, cron.
- The service role key is never exposed to the client (`server-only` import guard).

## 3. Rendering strategy (important for offline)

| Area | Strategy | Why |
|---|---|---|
| `/` landing, `/onboarding`, `/login`, `/install`, `/offline` | Static (prerendered) | Precached by Serwist |
| `/(app)/**` authenticated screens | **Static client shells** (`"use client"` page components, no server data fetching at render). Data from TanStack Query ← Dexie ← Supabase. | Server Components that fetch per request can't render offline. Shells can be precached and hydrate from IndexedDB. |
| Dynamic IDs (`/workplaces/[id]`) | Use one static shell route that reads the id client-side (`/workplaces/view?id=` or `generateStaticParams` with fallback shell) | Precache one HTML for all ids |
| `/api/**` | Node runtime route handlers | Privileged ops |

`proxy.ts` refreshes the Supabase session cookie on online navigations and redirects unauthenticated users to `/login`. When offline, the SW serves the cached shell and the client-side `AuthGate` checks the locally persisted session (plus optional app-lock).

## 4. Folder structure

```
shiftpilot/
├─ app/
│  ├─ (public)/
│  │  ├─ onboarding/page.tsx
│  │  ├─ login/page.tsx
│  │  ├─ install/page.tsx
│  │  └─ ~offline/page.tsx
│  ├─ (app)/
│  │  ├─ layout.tsx            # AppShell: header, BottomNav, SheetHost, AuthGate, SyncProvider
│  │  ├─ dashboard/page.tsx    # role-aware (Supervisor/Manager/Member)
│  │  ├─ teams/…               # members, groups, member detail
│  │  ├─ roster/…              # roster grid, kanban, timesheets
│  │  ├─ notifications/page.tsx
│  │  ├─ more/…                # workplaces, payroll, reports, profile, settings
│  │  └─ checkin/page.tsx      # member full-screen check-in flow
│  ├─ api/
│  │  ├─ auth/login/route.ts
│  │  ├─ auth/logout/route.ts
│  │  ├─ auth/change-pin/route.ts
│  │  ├─ users/route.ts                 # create member/manager (supervisor)
│  │  ├─ users/[id]/reset-pin/route.ts
│  │  ├─ attendance/checkin/route.ts    # server-validated geofence
│  │  ├─ attendance/checkout/route.ts
│  │  ├─ sync/push/route.ts             # batch outbox ingest (idempotent)
│  │  ├─ notify/send/route.ts
│  │  ├─ push/register/route.ts
│  │  ├─ reports/[type]/route.ts        # pdf/xlsx/csv
│  │  ├─ reports/email/route.ts
│  │  ├─ payroll/run/route.ts
│  │  └─ cron/tick/route.ts             # called by pg_cron every minute
│  ├─ manifest.ts
│  ├─ sw.ts                    # Serwist + FCM
│  ├─ layout.tsx               # fonts, theme, viewport, apple meta, splash links
│  └─ globals.css              # Tailwind v4 @theme tokens
├─ components/
│  ├─ ui/                      # shadcn generated
│  ├─ app/                     # BottomNav, AppHeader, PageTransition, PullToRefresh, InstallPrompt, OfflineBanner, SyncChip
│  ├─ forms/                   # PhoneField, PinField, DateField, TimeField, DateRangeField, MoneyField, PlacesField, MapPinField
│  └─ features/…               # dashboard, roster, kanban, attendance, payroll, reports, notifications
├─ lib/
│  ├─ supabase/{client,server,admin}.ts
│  ├─ db/dexie.ts              # schema + tables
│  ├─ sync/{outbox,pull,engine}.ts
│  ├─ geo.ts                   # haversine, accuracy checks
│  ├─ time.ts                  # tz helpers, formatHM, minutesBetween
│  ├─ pay.ts                   # pay calculation (pure, unit-tested)
│  ├─ push/{client,server}.ts
│  ├─ email/{transport,templates}.ts
│  ├─ reports/{pdf,xlsx,csv,queries}.ts
│  ├─ auth/{pin,session,ratelimit}.ts
│  └─ validators/*.ts          # zod
├─ supabase/
│  ├─ migrations/*.sql
│  ├─ seed.sql
│  └─ tests/*.sql              # pgTAP RLS tests
├─ public/
│  ├─ icons/  splash/  fonts/ (optional self-hosted)
├─ scripts/generate-pwa-assets.sh
├─ proxy.ts
├─ serwist.config.js (if configurator mode)
├─ next.config.ts
└─ vercel.json
```

## 5. Environment variables

| Name | Scope | Purpose |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | public | Canonical URL (share links, emails) |
| `NEXT_PUBLIC_SUPABASE_URL` | public | |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | public | (formerly anon key) |
| `SUPABASE_SECRET_KEY` | server | Service role / secret key |
| `PIN_PEPPER` | server | Secret mixed into PIN hashes |
| `SYNTHETIC_EMAIL_DOMAIN` | server | e.g. `users.shiftpilot.app` (domain you own) |
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `…_AUTH_DOMAIN`, `…_PROJECT_ID`, `…_MESSAGING_SENDER_ID`, `…_APP_ID` | public | FCM client |
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | public | Web push certificate key pair |
| `FIREBASE_SERVICE_ACCOUNT_JSON` (base64) | server | firebase-admin |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | server | Nodemailer |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | public (HTTP-referrer restricted) | Maps + Places |
| `CRON_SECRET` | server | Shared secret for `/api/cron/*` |
| `SENTRY_DSN` | both | |

## 6. Research-driven constraints and how the design handles them

| Constraint (verified Dec 2026) | Impact | Design response |
|---|---|---|
| iOS web push only for Home-Screen-installed apps, permission only after a user tap (iOS 16.4+) | No push before install on iPhone | Install-first onboarding on iOS; "Enable notifications" button after install; in-app inbox always works |
| iOS (and Android) strip GPS EXIF on browser camera capture | Can't extract location/time from photo metadata | In-app camera via `getUserMedia`; attach Geolocation reading + device time + server time as separate fields; visible watermark on the image |
| Serwist SW disabled in `next dev` (Turbopack) | PWA features untestable in dev | `pnpm build && pnpm start` for PWA QA; preview deployments on Vercel |
| Vercel Hobby cron: once a day, within the hour | Can't run per-minute jobs | `pg_cron` every minute → `pg_net` → `/api/cron/tick` |
| iOS has no Background Sync API and no background geolocation for PWAs | Can't sync or track in background | Sync on app open, `online`, `visibilitychange`; server-side late detection (no location needed) |
| `user-scalable=no` is partly ignored by iOS Safari in-browser | Zoom may still happen in the browser tab | Also add `touch-action: manipulation`, block `gesturestart`, inputs ≥16 px; standalone mode respects it better |
| Instagram has no URL scheme to prefill a DM | Can't deep-link the IG DM text | Use the Web Share API (IG appears in the share sheet when installed) + "Copy" fallback |
| FCM `fcmOptions.link` unreliable on iOS PWA | Tap may not open the right page | Handle `notificationclick` ourselves in the SW using `data.url` |

## 7. Key data flows

### 7.1 Login
`/login` → POST `/api/auth/login` → verify PIN (Argon2id + lockout) → admin `generateLink(magiclink)` → `verifyOtp(token_hash)` on the server client → Supabase session cookies set → client caches profile in Dexie → redirect to `/dashboard`. Details in 04.

### 7.2 Check-in (online)
Tap → get position (`enableHighAccuracy`, timeout 15 s) → client pre-check distance → POST `/api/attendance/checkin` with `client_id` (UUID) → server recomputes distance with PostGIS against the workplace location and radius, links today's shift, computes `late_minutes` → insert → response → UI update + realtime broadcast to the supervisor dashboard.

### 7.3 Check-in (offline)
Same capture → write to Dexie `attendance` (status `pending_sync`) + `outbox` entry (+ photo blob) → when online, the sync engine POSTs `/api/sync/push` → server validates (distance, time drift vs `received_at`), inserts with `offline_captured=true` → if drift > 10 min or no location → `status='flagged'` for supervisor review.

### 7.4 Scheduled notification
Compose → insert `notifications` (status `scheduled`, `scheduled_at`) → `pg_cron` each minute calls `/api/cron/tick` → handler selects due rows (`FOR UPDATE SKIP LOCKED`) → expands the audience into `notification_recipients` → FCM multicast (≤500 tokens/batch) → removes invalid tokens → marks `sent`.
