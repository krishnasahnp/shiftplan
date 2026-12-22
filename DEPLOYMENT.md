# Deploying ShiftPilot to Vercel

ShiftPilot is configured for zero-config + optimized Vercel deployment via [vercel.json](./vercel.json), [next.config.ts](./next.config.ts), and [.github/workflows/deploy-vercel.yml](./.github/workflows/deploy-vercel.yml).

## Performance & Vercel Optimizations Included

- **Externalized Native & Heavy Node Packages** (`serverExternalPackages` in `next.config.ts`): `@node-rs/argon2`, `exceljs`, `@react-pdf/renderer`, `firebase-admin`, and `nodemailer` are excluded from webpack server bundling for faster builds and smaller serverless cold starts.
- **Barrel-Import Tree-Shaking** (`experimental.optimizePackageImports`): Optimizes `lucide-react`, `recharts`, `date-fns`, `motion`, and Radix UI packages.
- **Edge & PWA Caching** (`vercel.json` + `next.config.ts`):
  - `/icons/*` cached with `public, max-age=31536000, immutable`
  - `/sw.js` served with `no-cache, no-store, must-revalidate` and `Service-Worker-Allowed: /`
  - `/manifest.webmanifest` cached with `public, max-age=3600`
- **London Region & Function Timeouts**: Serverless functions default to `lhr1` with `30s` max duration on report/payroll routes and `60s` on cron routes.
- **Session-Scoped Splash Overlay**: `SplashOverlay` only plays once per browser session (`260ms`) so repeat navigations and reloads are instantaneous.

---

## Option 1: Deploy via Vercel CLI (Fastest)

1. **Login & link the project**:
   ```bash
   npx vercel login
   npx vercel link
   ```
2. **Push environment variables** (from `.env.example` or your `.env.local`):
   ```bash
   npx vercel env add NEXT_PUBLIC_APP_URL production
   npx vercel env add NEXT_PUBLIC_SUPABASE_URL production
   npx vercel env add NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY production
   npx vercel env add SUPABASE_SECRET_KEY production
   npx vercel env add PIN_PEPPER production
   npx vercel env add CRON_SECRET production
   ```
   Optional integrations:
   - **Firebase Web Push**: `NEXT_PUBLIC_FIREBASE_*`, `FIREBASE_SERVICE_ACCOUNT_JSON`
   - **SMTP Email Reports**: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
   - **Google Maps**: `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`
3. **Deploy to production**:
   ```bash
   npm run deploy:prod
   ```

---

## Option 2: Deploy via GitHub + Vercel CI/CD

1. Import the repository in the [Vercel Dashboard](https://vercel.com/new) (Framework: **Next.js**, Build Command: `npm run build`).
2. Add the environment variables from `.env.example` in **Project Settings → Environment Variables**.
3. For automated CI/CD via `.github/workflows/deploy-vercel.yml`, add these GitHub Repository Secrets:
   - `VERCEL_TOKEN`
   - `VERCEL_ORG_ID`
   - `VERCEL_PROJECT_ID`

---

## Cron Jobs

- **Nightly Shift Generation** (`/api/cron/nightly`): Configured in `vercel.json` to run daily at `02:30 UTC` (`30 2 * * *`).
- **Scheduled Notification Tick** (`/api/cron/tick`): Supports both `GET` and `POST` with `Authorization: Bearer <CRON_SECRET>`. On Vercel Pro, you can add it to `vercel.json` crons (e.g., `*/15 * * * *`), or trigger it externally via cron-job.org / GitHub scheduled workflow.
