# 09 — Notifications: FCM Push, In-App Centre, Scheduling & SMTP Email

## 1. Channels

| Channel | Always? | Notes |
|---|---|---|
| **In-app inbox** (`notification_recipients`) | Yes | The source of truth; works offline via sync; Realtime updates the badge |
| **Push** (FCM web push) | If the user enabled it and has tokens | Android Chrome: works from browser or installed app. iOS: **installed Home Screen app only**, permission after a tap |
| **Email** (SMTP) | Optional per message; required for report delivery | Only to users with a real email |

## 2. Firebase setup
1. Create a Firebase project → add a Web app → copy the config into `NEXT_PUBLIC_FIREBASE_*`.
2. Cloud Messaging → Web Push certificates → generate a key pair → `NEXT_PUBLIC_FIREBASE_VAPID_KEY`.
3. Service account (Project settings → Service accounts → Generate key) → base64 → `FIREBASE_SERVICE_ACCOUNT_JSON`. Server uses `firebase-admin` (HTTP v1 API).
4. Firebase Auth isn't used. FCM is the only Firebase service.

## 3. Client: enabling push

```ts
// lib/push/client.ts
import { getMessaging, getToken, onMessage, isSupported } from 'firebase/messaging';
export async function enablePush() {
  if (!(await isSupported())) return { ok: false, reason: 'unsupported' };
  if (isIOS() && !isStandalone()) return { ok: false, reason: 'install_required' };
  const perm = await Notification.requestPermission();          // must be called from a tap handler
  if (perm !== 'granted') return { ok: false, reason: perm };
  const reg = await navigator.serviceWorker.ready;              // Serwist SW
  const token = await getToken(getMessaging(firebaseApp), {
    vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY, serviceWorkerRegistration: reg });
  await fetch('/api/push/register', { method: 'POST', body: JSON.stringify({ token, platform: platform() }) });
  return { ok: true };
}
// foreground messages → in-app toast + badge refresh
onMessage(getMessaging(firebaseApp), (p) => showInAppToast(p.data));
```

**Permission UX:**
- Never prompt on page load. Show a pre-permission card ("Get shift reminders and urgent notices") with an **Enable notifications** button, once on the dashboard after login (after install on iOS) and permanently in Settings.
- Re-register the token on each app start (tokens rotate). Update `last_seen_at`. Delete tokens that FCM reports as `registration-token-not-registered`.
- If permission was denied, show per-platform instructions to re-enable it.

## 4. Server: sending

```ts
// lib/push/server.ts
import { getMessaging } from 'firebase-admin/messaging';
export async function sendPush(tokens: string[], n: { id: string; title: string; body: string; url: string; priority: 'normal'|'urgent' }) {
  for (const batch of chunk(tokens, 500)) {
    const res = await getMessaging().sendEachForMulticast({
      tokens: batch,
      data: { title: n.title, body: n.body, url: n.url, priority: n.priority, tag: n.id },  // data-only → our SW renders it
      webpush: { headers: { Urgency: n.priority === 'urgent' ? 'high' : 'normal', TTL: '86400' } },
    });
    await cleanupInvalidTokens(batch, res.responses);
  }
}
```

- The SW renders the notification itself (`onBackgroundMessage` → `showNotification`) and handles `notificationclick` → `data.url` (see 05 §5). This avoids the unreliable `fcmOptions.link` on iOS.
- **Each push must display a notification.** Silent pushes aren't allowed on iOS, and repeated silent ones can get the subscription revoked.
- Never put money in push payloads.

## 5. Audiences & permission scoping

| Audience | Who resolves to | Supervisor | Manager |
|---|---|---|---|
| `user` | One member/manager | any in org | members/managers of their workplaces, or the supervisor |
| `group` | `group_members` | any | groups tied to their workplace |
| `workplace` | Active `workplace_members` (+ managers optional) | any | only their workplaces |
| `all_workplaces` | All active members in the org | ✅ | ❌ |
| `supervisors` | role = supervisor | ✅ | ✅ (urgent notice to supervisor) |
| `workplace_managers` | Managers of the selected workplace(s) | ✅ | ❌ |

`/api/notify/send` validates the audience against the sender's role, then inserts the `notifications` row. If `scheduled_at` is null or in the past → dispatch immediately (in the same request, via `after()` so the response returns fast). Otherwise `status='scheduled'`.

## 6. Dispatcher (cron tick)

`pg_cron` every minute:
```sql
select cron.schedule('tick', '* * * * *', $$
  select net.http_post(
    url := 'https://YOUR_APP.vercel.app/api/cron/tick',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 25000);
$$);
```

`/api/cron/tick` (checks the `CRON_SECRET`, `maxDuration = 60`):
1. **Due notifications**: `update notifications set status='sending' where id in (select id from notifications where status='scheduled' and scheduled_at <= now() order by scheduled_at limit 50 for update skip locked) returning *` → expand recipients → insert `notification_recipients` → push → optional email → `status='sent'`.
2. **Shift reminders and late alerts** (see 07 §6), deduplicated through `sent_alerts(shift_id, type)`.
3. **Forgotten check-outs**.
4. **Scheduled reports** due this minute (workplace-local time).
5. Nightly (when `local time = 02:00 Europe/London`): `generate_shifts`, photo retention cleanup, token cleanup, pay-run reminders.

A Vercel Cron backup (daily, Hobby-compatible) re-runs the nightly jobs idempotently in case `pg_net` failed.

## 7. Compose UI
- Step 1 **Audience**: segmented [Person · Group · Workplace · All · Supervisor], then a picker (searchable sheet) showing the resolved recipient count ("23 people").
- Step 2 **Message**: title (max 60), body (max 500), quick templates ("Shift change", "Site closed", "Urgent: call me", "Reminder: PPE required").
- Step 3 **Options**: Urgent (red switch; requires acknowledgement, pinned), Also send email, **Schedule** (DateTimeField + timezone note "Times in Europe/London").
- Preview card (how it will look on a lock screen) → Send / Schedule.
- **Quick Alert button** on member cards and the live board: one tap opens a mini sheet with preset chips ("Where are you?", "Please call me", "Check in now") → sent instantly as urgent to that person.

## 8. Notification centre
- Bell icon in the header with a badge count (unread). The dedicated Notifications tab has filters (All, Urgent, Unread, Sent). Supervisors and managers also get a **Sent** tab with delivery stats (delivered/read/acknowledged counts per message).
- Rows: icon by kind (message, late, roster, pay), title, 2-line body, relative time, unread dot, urgent red rail.
- Swipe right = mark read, swipe left = delete from my inbox. Tap = open the deep link and mark read.
- Urgent items show an **Acknowledge** button. Acknowledgement is visible to the sender.
- App badge: `navigator.setAppBadge(unread)` (supported on installed PWAs, including iOS 16.4+).

## 9. Email via SMTP

```ts
// lib/email/transport.ts
import nodemailer from 'nodemailer';
export const mailer = nodemailer.createTransport({
  host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT ?? 587),
  secure: Number(process.env.SMTP_PORT) === 465,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  pool: true, maxConnections: 3,
});
export async function sendReportEmail(to: string[], subject: string, html: string, files: { filename: string; content: Buffer; contentType: string }[]) {
  return mailer.sendMail({ from: process.env.SMTP_FROM, to, subject, html, attachments: files });
}
```

- Templates with React Email (`@react-email/components`): `ReportEmail`, `NoticeEmail`, `PayslipEmail`, `WelcomeEmail` (optional, with login link + phone, **never the PIN by email unless the supervisor explicitly chooses Email in the share sheet**).
- Branded header (logo, `#004aad`), plain-text alternative, unsubscribe/footer.
- Deliverability: SPF, DKIM, DMARC on the sending domain. Use a provider SMTP (Microsoft 365, Google Workspace, Brevo, Postmark, SES). Keep attachments under ~10 MB. If a report is larger, attach a signed download link (7 days) instead.
- Log each send in `email_log` (to, subject, status, message id).

## 10. Credential sharing (share sheet)

After creating a member/manager or resetting a PIN:

```ts
const text = `Hi ${name} 👋\nYou've been added to ShiftPilot.\n\nOpen: ${APP_URL}/login?phone=${encodeURIComponent(e164)}\nPhone: ${pretty}\nPIN: ${pin}\n\nInstall the app from your browser menu ("Add to Home Screen"). You'll set your own PIN on first login.`;
if (navigator.share) await navigator.share({ title: 'Your ShiftPilot login', text });
```

Buttons: **Share…** (native sheet: WhatsApp, Messenger, Instagram, Mail, SMS, Telegram…), **WhatsApp** (`https://wa.me/${digits}?text=${encodeURIComponent(text)}`, which opens a chat with that member directly), **Email** (`mailto:` or server SMTP), **SMS** (`sms:${e164}?&body=…`), **Copy**.
- Instagram and Messenger have no reliable prefilled-DM links, so they're reached through the native share sheet.
- The login page reads `?phone=` and prefills it.
- Security: the PIN is shown once. The card warns "Anyone with this message can log in until the PIN is changed". The first login forces a PIN change.
