# ADR-0001: Rendering Strategy & Offline-First Shells

## Status
Accepted

## Context
ShiftPilot must open and remain usable offline (cached data viewable, check-in/out and task moves queued in IndexedDB). Next.js Server Components that fetch per-request data cannot render offline.

## Decision
- Public routes (`/`, `/onboarding`, `/login`, `/install`, `/~offline`) are statically prerendered and precached by Serwist.
- Authenticated `(app)` routes use static client shells (`"use client"`) backed by TanStack Query + Dexie (IndexedDB) and synced with Supabase.
- Dynamic detail pages use query parameters (e.g. `/more/workplaces/view?id=...`, `/teams/view?id=...`) so a single static HTML shell is precached for all IDs.
- All privileged operations (PIN verification, user creation, geofence validation, payroll runs, report exports, cron dispatch) run in Node.js Route Handlers under `/api/**`.
