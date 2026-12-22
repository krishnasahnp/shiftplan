# 04 — Authentication: Phone + 4-digit PIN

## 1. Why a custom PIN layer on top of Supabase Auth

Supabase Auth's phone login sends SMS OTPs, and its password minimum is 6 characters. We need **phone + 4-digit PIN, no SMS**, but we still want real Supabase sessions so `auth.uid()`, RLS, Realtime and Storage policies all work. So:

- Every user is created in `auth.users` with a **synthetic email** `{e164-digits}@{SYNTHETIC_EMAIL_DOMAIN}` (e.g. `447700900123@users.shiftpilot.app`) and `email_confirm: true`. Supabase never emails it.
- The PIN is stored **only** as an Argon2id hash in `pin_credentials`, which has no RLS policies, so only the service role can touch it.
- `/api/auth/login` verifies the PIN, then mints a session server-side:
  `admin.generateLink({ type: 'magiclink', email })` → `properties.hashed_token` → `serverClient.auth.verifyOtp({ type: 'magiclink', token_hash })`. This sets the normal `sb-*` session cookies through `@supabase/ssr`.
- Disable public email/phone sign-ups and all providers in Supabase Auth settings. Only the server creates users.

> A 4-digit PIN has just 10,000 combinations. Its security comes **entirely** from server-side rate limiting and lockout. Never verify a PIN on the client against server data.

## 2. Login sequence

```mermaid
sequenceDiagram
  participant U as User (PWA)
  participant A as /api/auth/login (Vercel, Node)
  participant DB as Postgres (service role)
  participant SA as Supabase Auth
  U->>A: POST {phone:"+447700900123", pin:"4821"}
  A->>A: zod validate, normalise E.164 (libphonenumber, default GB)
  A->>DB: rate-limit check (ip ≤ 20/10min, phone ≤ 10/10min)
  A->>DB: select profile + pin_credentials by phone
  alt locked_until > now
    A-->>U: 423 {lockedUntil}
  else verify argon2id(pepper+pin, hash)
    alt wrong
      A->>DB: failed_attempts++ (≥5 → locked_until = now + 15min × 2^lock_count)
      A-->>U: 401 {attemptsLeft}
    else correct
      A->>DB: reset counters, insert login_attempts(success)
      A->>SA: admin.generateLink(magiclink, synthetic email)
      A->>SA: verifyOtp(token_hash) via cookie-bound server client
      SA-->>A: session (cookies set on response)
      A-->>U: 200 {role, mustChangePin}
    end
  end
```

Return the **same generic error** for "unknown phone" and "wrong PIN" (including a fake Argon2 verify for timing parity), so attackers can't enumerate phone numbers.

## 3. Implementation sketch

```ts
// lib/auth/pin.ts (server-only)
import 'server-only';
import { hash, verify } from '@node-rs/argon2';
const PEPPER = process.env.PIN_PEPPER!;
const OPTS = { memoryCost: 19456, timeCost: 2, parallelism: 1 }; // OWASP argon2id baseline
export const hashPin = (pin: string) => hash(PEPPER + pin, OPTS);
export const verifyPin = (pin: string, h: string) => verify(h, PEPPER + pin);
export const isWeakPin = (pin: string) =>
  /^(\d)\1{3}$/.test(pin) || ['1234','4321','0123','9876','2580','1212','6969','0000'].includes(pin);
```

```ts
// app/api/auth/login/route.ts (runtime: nodejs)
export async function POST(req: Request) {
  const { phone, pin } = LoginSchema.parse(await req.json());
  const e164 = parsePhoneNumber(phone, 'GB').number;
  await assertRateLimit({ ip: clientIp(req), phone: e164 });
  const admin = supabaseAdmin();
  const { data: row } = await admin.from('profiles')
    .select('id, role, is_active, must_change_pin, pin_credentials(pin_hash, failed_attempts, locked_until, lock_count)')
    .eq('phone_e164', e164).maybeSingle();
  // …lockout + verify (dummy verify if !row) …
  const email = syntheticEmail(e164);
  const { data: link } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  const supabase = await supabaseServer(); // @supabase/ssr with cookies()
  const { error } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: link.properties.hashed_token });
  if (error) throw error;
  return Response.json({ role: row.role, mustChangePin: row.must_change_pin });
}
```

## 4. Creating users (supervisor)

`POST /api/users` (supervisor only, checked via `getClaims()` + `is_supervisor`):
1. Validate the payload (name, phone, role, workplaces, hours, rates).
2. `admin.auth.admin.createUser({ email: synthetic, email_confirm: true, user_metadata: { full_name } })`.
3. Insert `profiles`, `member_details`, `workplace_members`, `member_pay_rates`, `billing_rates` in one transaction via an RPC (`create_member_tx`). If any step fails, roll back the profile rows and delete the auth user.
4. PIN: use the supervisor-typed PIN, or generate a random non-weak 4-digit PIN. Hash it and set `must_change_pin = true`.
5. Return `{ userId, pinPlain }`. The plain PIN exists **only in this response**, so the share sheet can use it. Never log it or persist it.

`POST /api/users/:id/reset-pin` works the same way and returns a new plain PIN once.

## 5. Change PIN

Screen: Current PIN → New PIN → Confirm new PIN (InputOTP ×3 steps, with a progress indicator).
`POST /api/auth/change-pin { currentPin, newPin }`:
- Verify the current PIN (counts toward lockout).
- Reject weak PINs and `newPin === currentPin`.
- Update the hash, set `must_change_pin = false`, `changed_at = now()`.
- Optionally revoke other sessions: `admin.auth.admin.signOut(userId, 'others')`.

First-login flow: if `mustChangePin`, the `(app)` layout routes to `/more/profile/change-pin?forced=1`, which has no back button.

## 6. Session handling

- `@supabase/ssr` cookie sessions. `proxy.ts` calls `supabase.auth.getClaims()` on online navigations to refresh tokens, and redirects to `/login` when there's no session.
- Make refresh-token lifetime long (for example 30 days of inactivity) so installed apps rarely log out. Set this in Supabase Auth settings.
- On the client, the `AuthGate` reads the session from `supabase.auth.getSession()` (local storage of the cookie client). It also caches `{userId, role, orgId, name}` in Dexie `meta`, so it can render offline.
- Logout: POST `/api/auth/logout` → `signOut()`, then clear Dexie (all tables), clear TanStack cache, unregister the push token, and keep only the onboarding-done flag.

## 7. Offline app lock (optional, recommended for shared devices)

- After a successful online login (or PIN change), the client derives `verifier = PBKDF2-SHA256(pin, salt, 310k iterations)` using WebCrypto and stores `{salt, verifier}` in IndexedDB. It **never stores the PIN**.
- Lock triggers: app resumed after N minutes idle (setting: 1/5/15/never), or a cold start while offline.
- Lock screen: 4-digit PIN pad → derive and compare locally. After 5 failures, wipe local data and require an online login.
- This only protects local data. Server access still depends on the Supabase session.

## 8. Login UI details

- **Phone field**: `react-phone-number-input` styled as a shadcn Input with a country Combobox in a Drawer (searchable, flags). Default `GB`, `international={false}`, formats as you type (`07700 900123`). Uses `inputMode="tel"` and `autoComplete="tel"`.
- **PIN field**: shadcn `InputOTP` with `maxLength={4}`, `pattern={REGEXP_ONLY_DIGITS}`, `inputMode="numeric"`, `autoComplete="one-time-code"` off (`"off"`), masked dots and an eye toggle. Auto-submits on the 4th digit.
- Optional **custom numeric keypad** (big 3×4 grid, haptic `navigator.vibrate(10)` on Android) instead of the system keyboard, for a native lock-screen feel.
- Error: shake animation (motion `x: [0,-8,8,-6,6,0]`) + red ring + attempts left. Lockout shows a countdown timer.
- "Forgot PIN?" → sheet: "Contact your supervisor to reset your PIN", with call/WhatsApp buttons to the supervisor's phone (from org settings).
