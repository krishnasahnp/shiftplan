# ADR-0003: Single Service Worker (Serwist + FCM) & pg_cron Scheduler

## Status
Accepted

## Context
- Web Push on iOS 16.4+ requires a Home-Screen-installed PWA and a single service worker controlling `/`.
- Vercel Hobby cron runs at most once per day, whereas ShiftPilot needs minute-level scheduling for notifications, shift reminders, late alerts, and scheduled reports.

## Decision
- Serwist builds `/sw.js` at scope `/`, precaching app shells and handling FCM `onBackgroundMessage` + `notificationclick` deep linking in the same file (`app/sw.ts`).
- Minute-level scheduling uses Supabase `pg_cron` + `pg_net` calling `/api/cron/tick` authenticated with `CRON_SECRET` from Supabase Vault. `/api/cron/nightly` provides a daily Vercel Cron backup.
