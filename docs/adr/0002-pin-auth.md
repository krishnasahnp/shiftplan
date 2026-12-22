# ADR-0002: Phone + 4-Digit PIN Authentication on Supabase Auth

## Status
Accepted

## Context
Users log in with a UK phone number (+44 default) and a 4-digit PIN without SMS OTPs, while still needing real Supabase JWT sessions so `auth.uid()`, Row Level Security (RLS), Realtime, and Storage policies work.

## Decision
- Users are created in `auth.users` with a synthetic email (`{e164-digits}@${SYNTHETIC_EMAIL_DOMAIN}`, `email_confirm: true`).
- PINs are hashed with Argon2id + server `PIN_PEPPER` and stored in `pin_credentials` (RLS enabled, zero client policies).
- `/api/auth/login` enforces IP + phone rate limits and escalating lockouts (5 failed attempts -> 15 min * 2^lock_count), uses timing-safe dummy verification for unknown numbers, and mints a Supabase session via `admin.generateLink({ type: 'magiclink' })` + `verifyOtp({ type: 'magiclink', token_hash })`.
- First login with a supervisor-issued PIN forces a PIN change before accessing the app.
