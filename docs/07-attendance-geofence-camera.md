# 07 — Attendance: Geofence, Camera & Late Detection

## 1. Check-in decision flow

```mermaid
flowchart TD
  A[Tap Check in] --> B{Open attendance?}
  B -- yes --> X[Show Check out flow]
  B -- no --> C[Find shift: today ±3h window, else 'unscheduled']
  C --> D[getCurrentPosition high accuracy, 15s timeout, maximumAge 10s]
  D -->|denied / timeout| P[Offer Photo check-in]
  D --> E{accuracy ≤ max(100m, radius)?}
  E -- no --> F[Retry up to 3x with watchPosition 10s; show 'Improving GPS…']
  F -->|still poor| P
  E -- yes --> G{distance ≤ radius + min(accuracy, 25m)?}
  G -- yes --> H[Geofence check-in ✅]
  G -- no --> I[Sheet: 'You're 340 m from Site A' → Retry / Photo check-in / Directions]
  I --> P
  P --> Q[In-app camera → capture → watermark → save]
  Q --> R[Photo check-in ⚑ status=flagged → supervisor review]
  H --> S{online?}
  R --> S
  S -- yes --> T[POST /api/attendance/checkin]
  S -- no --> U[Dexie + outbox, chip 'Pending sync']
```

- **Radius:** per workplace, default 100 m, configurable 30–300 m (the UI recommends 50–100 m). A tolerance of `min(accuracy, 25 m)` allows for GPS jitter at the boundary.
- **Multiple workplaces:** if the member has shifts at several workplaces today, preselect the one whose shift is nearest in time. Otherwise pick the nearest workplace by distance, with a selector to change it.
- **Unscheduled check-in:** allowed (setting), linked to no shift and flagged "unscheduled" for review.

## 2. Server validation (`/api/attendance/checkin`)

The client is never trusted. The server:
1. Authenticates the user (`getClaims`) and checks they're assigned to the workplace.
2. Recomputes distance: `st_distance(workplaces.location, st_point(lng,lat)::geography)`.
3. Decides the trusted time:
   - Online: `check_in_at = now()` (server). Store the device time too.
   - Offline-captured: `check_in_at = device_at` if `received_at - device_at` is between 0 and 72 h **and** the device clock skew (measured at the last online sync, stored in `meta.clockSkew` and sent with the op) is under 2 min. Otherwise use device time but flag `clock_suspect`.
4. Links the shift: same user + workplace, `start_at - 3h ≤ check_in_at ≤ end_at`.
5. `late_minutes = greatest(0, floor((check_in_at - shift.start_at)/60) - org.late_grace_minutes)`. Keep the raw lateness in `breakdown` too.
6. Inserts with `client_id` (idempotent). Status: `open` (geofence, good) or `flagged` (photo / out of radius / clock suspect / mock-location suspicion).
7. Broadcasts via Realtime. If late, triggers a notification to the supervisor (and manager, per setting).

Check-out does the same, plus: `end` must be after `check_in_at`. If the member checks out outside the geofence, it's allowed but flagged (configurable: strict mode requires geofence or photo). The server also sets `break_minutes` from the shift (or a manual entry by the supervisor).

## 3. In-app camera (photo check-in)

Requirement: **camera only, no gallery**. A plain `<input type="file" capture>` still lets users pick a gallery photo on some platforms, and the browser strips GPS EXIF on camera captures anyway (iOS and Android). So:

- Use `navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' /* selfie for identity */, width: { ideal: 1280 } }, audio: false })`. A toggle switches to the rear camera ("show the site").
- Render the live `<video playsInline muted autoPlay>` full screen with a shutter button. Capture to `<canvas>` → `toBlob('image/webp', 0.8)`, max 1280 px.
- **Burn in a watermark** on the canvas: workplace name, date/time (device local + tz), lat/lng ± accuracy, member name. That makes the photo self-describing evidence.
- Store **metadata as fields** (not EXIF): `device_at`, geolocation (if available), accuracy, `navigator.userAgent`, app version, plus server `received_at`.
- Optional liveness nudge: require the shutter within 60 s of opening the camera, and the gallery is never offered.
- Permission denied → explain how to enable the camera (iOS: Settings → Safari → Camera, or per-site settings; Android: site settings) and offer "Ask supervisor to check you in".
- iOS standalone PWAs support `getUserMedia` (iOS 13.4+). Test on real devices; stop all tracks when leaving the screen.

## 4. Anti-spoofing measures (practical, not bulletproof)
- Flag when accuracy is suspiciously perfect (`accuracy < 3 m` repeatedly) or position is identical across days (classic mock pattern).
- Flag impossible travel (previous check-out location → new check-in location speed > 150 km/h).
- Photo fallback is always flagged for review.
- Every manual edit goes to `attendance_edits` with a reason.
- Be transparent: a PWA can't detect Android "mock location" apps reliably, so the review queue is the safeguard.

## 5. Forgotten check-out
- At `shift.end_at + 30 min`, if attendance is still open: push the member "Did you forget to check out?" with **Check out now** (the deep link opens the check-out flow; it still needs location or photo).
- At `end_at + 4 h` (configurable): auto-close at `shift.end_at`, flag `auto_closed`, notify the supervisor.

## 6. Late & absence alerts (server-side, no background location needed)

Runs every minute in the cron tick (see 09):

| When | Condition | Notify |
|---|---|---|
| `start_at − prefs.shift_reminder_minutes` (default 30) | Shift scheduled, no attendance | Member: "Your shift at {wp} starts at 09:00" |
| `start_at + grace` (5 min) | No check-in | Member: "You're late — check in now" (urgent) · Supervisor (+ manager if enabled): "{name} not checked in at {wp} ({n} min)" |
| `start_at + 30 min` | Still no check-in | Supervisor: escalation (urgent) |
| `end_at` | Never checked in | Mark shift `missed`; supervisor daily digest |

Each alert is sent once, deduplicated by a unique key `(shift_id, alert_type)` in a `sent_alerts` table.

"Getting delayed" heads-up (optional): if the member opens the app before the shift and grants location while far away (distance > 2 km at T−20 min), show an in-app banner "You may be late — let your supervisor know" with a one-tap "Running late" message (prefilled ETA chips: 5/10/15/30 min) that notifies the supervisor.

## 7. Supervisor review queue
- List of flagged records: photo thumbnail, map pin vs geofence circle, distance, device vs server time, reason chips.
- Actions: **Approve** (status → approved), **Reject** (excluded from pay), **Edit times** (requires a reason, logs before/after), **Message member**.
- Bulk approve.

## 8. Manual attendance
The supervisor can add or edit attendance for a member (method `manual`), with a required reason. This is used when a phone died, and the record is audited.

## 9. Privacy
- Location is captured **only** at check-in/out moments. No background tracking.
- Photos are kept for `org.photo_retention_days` (default 90). A nightly cron job deletes Storage objects and nulls the paths.
- The onboarding privacy screen explains this. The permission prompt is preceded by a pre-permission sheet explaining why.
