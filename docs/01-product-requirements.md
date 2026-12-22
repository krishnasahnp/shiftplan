# 01 — Product Requirements

## 1. Vision

A native-feeling mobile app (installed as a PWA on Android and iOS) where a supervisor who also handles finance can run staffing across many client workplaces. They can see who is on shift, who checked in where and when, how many hours were worked, what each worker is owed and what each client should be billed. Workplace managers and workers get their own dashboards with only the data meant for them.

## 2. Platform requirements

| ID | Requirement |
|----|-------------|
| P-1 | Mobile-only UI. On wider screens, render inside a centred phone-width frame (max 480px). |
| P-2 | Installable PWA on Android (Chrome) and iOS (Safari, "Add to Home Screen"), with an in-app install prompt on both. |
| P-3 | Proper splash screens: Android from the manifest; iOS from per-device `apple-touch-startup-image`, light and dark. |
| P-4 | Standalone display, no browser chrome, safe-area aware (notch / home indicator). |
| P-5 | No pinch zoom, no double-tap zoom, no input-focus zoom. |
| P-6 | No text selection, no copy, no long-press callout on app content. Inputs stay editable. Note: this deters copying; it can't stop screenshots. |
| P-7 | Light and dark mode. Follows the device by default, with a manual override (System / Light / Dark). |
| P-8 | Urbanist font. Primary colour `#004aad`. |
| P-9 | Detects the device timezone. All times are shown correctly per user and per workplace. |
| P-10 | Works offline: app opens, cached data is viewable, check-in/out and other key actions queue and sync later. |
| P-11 | Push notifications via Firebase Cloud Messaging. Email via SMTP, with report files attached. |
| P-12 | Deployed on Vercel. Backend on Supabase. |
| P-13 | Modern input components for every form field (shadcn/ui), including date, time, date-range, phone, PIN, currency, select, switch. |

## 3. Roles

| Role | Who | Logs in with |
|------|-----|--------------|
| **Supervisor** | Owner/finance (you). One or more per organisation. | Phone + 4-digit PIN |
| **Workplace Manager** | Main contact person of a workplace | Phone + 4-digit PIN (set by supervisor) |
| **Team Member** | Worker | Phone + 4-digit PIN (set by supervisor) |

The default country for phone input is **United Kingdom (+44)**. A user can be a Team Member at several workplaces. A Workplace Manager manages one or more workplaces.

## 4. Permissions matrix

Legend: ✅ full · 👁 read · 🔸 own/scoped only · ❌ none

| Capability | Supervisor | Workplace Manager | Team Member |
|---|---|---|---|
| Create/edit/archive workplaces | ✅ | 🔸 edit own workplace's details (name, address, contact, location) | ❌ |
| Set geofence radius, timezone | ✅ | ❌ | ❌ |
| Create team members, set PIN | ✅ | ❌ | ❌ |
| See team members | ✅ | 👁 members assigned to their workplace (name, phone, hours) | 🔸 self |
| **Pay rate (paid to member)** | ✅ | ❌ **never** | 🔸 own rate and earnings only |
| **Billing rate (paid by management)** | ✅ | ❌ (hidden in their UI; deferred) | ❌ **never** |
| Roster: create/edit | ✅ | 👁 their workplace | 🔸 own shifts (read) |
| Check-in / check-out | — (can record manually) | — | ✅ own |
| Approve photo check-ins / edit attendance | ✅ | 👁 (optionally flag) | ❌ |
| Attendance & hours dashboard | ✅ all | 🔸 their workplace | 🔸 own |
| Day Kanban tasks | ✅ create/assign/move | ✅ create/move for their workplace | 🔸 move own tasks |
| Send notifications | ✅ any audience, scheduled | 🔸 to supervisor, all members at their workplace, a group or member at their workplace; urgent flag; scheduled | ❌ (can reply "acknowledge") |
| Receive notifications | ✅ | ✅ | ✅ |
| Payroll: calculate, adjust, mark paid | ✅ | ❌ | 🔸 view own payslips/status |
| Reports & exports | ✅ all | 🔸 hours-only reports for their workplace (no money) | 🔸 own hours/earnings statement |
| Change own PIN / profile | ✅ | ✅ | ✅ |

> **Open question to confirm:** should Workplace Managers ever see billed amounts (an invoice preview)? This plan assumes **no**: managers see hours only. An "invoices" feature for clients can be added later (Phase 10+).

## 5. Rate privacy rules (hard requirements)

1. `member_pay_rates` and `billing_rates` are **separate tables**, readable only by supervisors under RLS.
2. A Team Member can only get **their own** pay figures, through a `SECURITY DEFINER` function (`my_earnings`). It never returns billing data.
3. A Workplace Manager has no policy granting access to pay or billing tables, pay runs or pay items. Their reports come from a view with **no money columns**.
4. Money never appears in push notifications, emails or exports sent to managers or members, except a member's own payslip.
5. Rate changes are **effective-dated** (`effective_from`), so past pay runs stay accurate. Each pay item stores a **rate snapshot**.
6. Automated tests assert that a manager or member JWT gets zero rows / an error from every money table (see 12).

## 6. Feature list

### 6.1 Onboarding & auth
- 3-slide onboarding carousel (first launch only), then Login.
- Login: phone (UK default, country picker), 4-digit PIN (OTP-style boxes with auto-advance and a numeric keypad).
- Lockout after 5 failed attempts (15 minutes, then escalating).
- Forced PIN change on first login (when the supervisor created the PIN).
- Profile: name, email, phone (read-only, supervisor can change), avatar, theme, language-ready.
- Change PIN (current PIN → new PIN → confirm).
- Optional offline **app lock**: re-enter the PIN to unlock the app when offline or after a set idle time.

### 6.2 Workplaces (supervisor)
- Create unlimited workplaces: name, address (Google Places autocomplete), map pin (draggable), geofence radius (50–300 m, default 100 m), timezone (default Europe/London), main contact (name, phone, PIN → creates Workplace Manager login), status.
- Workplace detail: overview (today's shifts, who is in, hours today/week/month), members, roster, tasks, reports, settings.

### 6.3 Workplace Manager experience
- Dashboard for their workplace: today's roster, live in/out board, total hours by day/week/month/custom range, late/absent list, tasks Kanban.
- Team list (assigned members, hours; no money).
- Send urgent notifications: to supervisor / all members at the workplace / a group / one member; schedule for later.
- Manage workplace details; change PIN.

### 6.4 Team members (supervisor)
- Create a member: name, phone, email (optional), hours per day, hours per week, pay rate £/h, billing rate £/h per workplace, assigned workplaces, groups, PIN (auto-generated or typed).
- **Share login**: after creation (or a PIN reset), show a "Share login" card with the app link, phone and PIN. One tap opens the native share sheet (WhatsApp, Messenger, Instagram, Mail, SMS…). Direct buttons are also available for WhatsApp and Email.
- Member detail: profile, assignments, roster, attendance history, earnings, pay status, notes.

### 6.5 Team Member experience
- Dashboard: next shift card (countdown, workplace, map link), big **Check in / Check out** button, today's tasks, this week's hours and earnings.
- Duty roster (list + calendar).
- Earnings: by period, pay status (unpaid / scheduled on date / paid).
- Notifications; profile; change PIN.

### 6.6 Duty roster
- Recurring template per member per workplace: same start/end for every day, or per weekday.
- Override any specific date (change times, cancel, add an extra shift).
- Interactive roster: week grid (members × days) per workplace. Tap a cell to open a bottom sheet editor. Long-press to copy/paste. Swipe weeks. Colour-coded by status.
- Conflict warnings (overlapping shifts, exceeding hours per day/week).

### 6.7 Attendance
- Check-in allowed when within the geofence radius (default 100 m; configurable 50–300 m). Uses Geolocation with an accuracy check.
- Fallback: **photo check-in** with the in-app camera only (no gallery). Records a server timestamp, device timestamp, GPS (if available), accuracy and device info. Flagged for supervisor approval.
- Check-out follows the same rules. Auto-close reminder if the member forgot to check out.
- Offline check-in queues with device time + location and is marked `offline_captured`.
- Late detection: the "late by N min" badge and alerts.

### 6.8 Alerts for delays
- Push to the member: "Your shift at X starts in 30 min" (configurable), then "You're late — check in now" at start + grace period.
- Push to the supervisor (and optionally the manager): "Alex hasn't checked in at Site A (5 min late)".

### 6.9 Dashboards
- **Supervisor**: day summary for all workplaces. Per workplace: rostered vs present, each member's in/out times, hours worked, late/absent. Period switcher: Today / Week / Month / Custom. KPIs: total hours, labour cost, billable amount, margin (supervisor only).
- Notification bell with unread badge; dedicated Notifications page.

### 6.10 Day Kanban & timesheets
- Per workplace per day: columns To do / In progress / Done. Each card shows task, assigned member (avatar), and the member's check-in/out times.
- Timesheet view: per member per day: scheduled vs actual in/out, break, worked h:mm, late minutes, status.

### 6.11 Notifications
- Compose: title, message, priority (normal/urgent), audience (one member, group, all members at a workplace, all workplaces, supervisor, workplace managers), send now or schedule (date + time picker).
- Delivery: push (FCM) plus an in-app inbox (always). Email is optional per message.
- Notification centre: grouped by day, unread/read, swipe to mark read, tap to deep-link.
- Quick "Alert" button on a member's card (one-tap preset messages such as "Please call me", "Where are you?").

### 6.12 Payroll
- Calculation per member per period: worked minutes × pay rate (effective-dated), with late deductions per rule, overtime optional.
- Supervisor adjustments (+/–, with a reason); final amount.
- Status: Unpaid → Scheduled (pay date) → Paid (paid_at, method, reference).
- Payslip view/export per member.

### 6.13 Reports
- Workplace-wise: daily, weekly, monthly, custom range.
- Per member: check-in/out times, hours in decimal and h:mm, total per day per workplace, grand totals.
- Exports: PDF, XLSX, CSV. Email them via SMTP, now or on a schedule (e.g. every Monday 08:00 to the client). Supervisor-only versions include money.

## 7. User stories (selection) with acceptance criteria

**US-01 Login.** As any user, I enter my UK phone and 4-digit PIN to log in.
- Given a correct phone + PIN → I land on my role's dashboard in under 2 s on 4G.
- Wrong PIN → shake animation + "Incorrect PIN, 4 attempts left". After 5 → locked 15 min with a countdown.
- First login with a supervisor-set PIN → forced Change PIN screen.

**US-07 Geofenced check-in.** As a team member at my workplace, I tap Check in.
- If GPS accuracy ≤ 100 m and distance ≤ radius → check-in saved, success haptic + toast, card shows "Checked in 08:02 (2 min late)".
- If outside the radius → sheet shows distance ("You're 340 m away") with options: Retry location / Check in with photo.
- If offline → saved locally with the "Pending sync" chip, and synced automatically later.

**US-12 Share login.** As the supervisor, after creating a member I tap Share.
- The native share sheet opens with: "Hi {name}, your ShiftPilot login: {url} · Phone: {phone} · PIN: {pin}. You'll be asked to change your PIN on first login."
- The plain-text PIN is only available right after creation or a reset. It's never stored in plain text.

**US-18 Scheduled urgent notice.** As a workplace manager, I schedule "Fire drill at 14:00" for all members at my workplace for tomorrow 09:00.
- At 09:00 (±1 min) every member with push enabled gets the push. Everyone sees it in the inbox. Urgent ones show with a red badge and stay pinned until read.

**US-25 Pay run.** As the supervisor, I create a pay run for 1–31 Dec.
- Each member line shows hours, rate, gross, late deductions, adjustments, net. I can adjust with a reason, set a pay date (Scheduled), or mark as Paid. The member sees the status update on their Earnings screen.

**US-30 Workplace report email.** As the supervisor, I email the weekly hours report for Site A to its manager.
- They get an email with a PDF and XLSX attached containing hours only, no money columns.

## 8. Non-functional requirements

| Area | Target |
|------|--------|
| Performance | Lighthouse mobile ≥ 90 performance; app shell interactive < 2.5 s on mid-range Android / 4G; route transitions < 150 ms (client-side) |
| Offline | All primary tabs open offline with the last synced data; check-in/out works offline |
| Availability | Vercel + Supabase managed; 99.9% target |
| Security | RLS on every table; Argon2id PIN hashes; lockout; HTTPS only; secrets server-side; audit log for money and attendance edits |
| Privacy (UK GDPR) | Location collected only at check-in/out (no background tracking); photo retention policy (e.g. 90 days); privacy notice in onboarding; data export/delete on request |
| Accessibility | WCAG 2.2 AA colour contrast in both themes; 44×44 px touch targets; respects reduced-motion |
| Localisation | en-GB first; i18n-ready strings; currency GBP default, per-org configurable |
