# 06 — Design System & Screen Inventory

## 1. Design direction

**"Calm command centre."** Clean, airy surfaces, with the brand blue `#004aad` as the single confident accent. Large rounded cards (radius 20–24 px), soft depth (layered shadows in light mode, subtle borders + inner glow in dark mode). Bold Urbanist numerals for KPIs, and a floating bottom tab bar with a raised centre action. The look borrows from iOS (large titles, sheets, blur) and Android Material You (tonal surfaces, ripple-free but springy press states).

Creative signatures to make it memorable:
- **Status ring avatars**: each member avatar has a ring (green = in, amber = late, grey = not started, red = absent, blue = done).
- **Shift ribbon**: a horizontal 24-hour timeline on dashboard cards showing rostered vs actual time, with check-in/out dots.
- **Big check-in orb**: a 180 px circular button with a breathing glow when inside the geofence, a distance ring when outside, and a satisfying fill animation on success.
- **Gradient hero header** on the dashboard: `#004aad → #2a6fdb` with a subtle noise texture, greeting + date + weather-free context chips.

## 2. Tokens (Tailwind v4 `@theme`)

```css
@import "tailwindcss";
@custom-variant dark (&:is(.dark *));

:root {
  --radius: 1.25rem;
  --background: oklch(0.985 0.004 250);   /* #f7f9fc */
  --foreground: oklch(0.21 0.03 260);     /* #141b2d */
  --card: oklch(1 0 0);
  --card-foreground: var(--foreground);
  --primary: #004aad;
  --primary-foreground: #ffffff;
  --primary-soft: #e6eefa;                /* tonal chips/backgrounds */
  --secondary: oklch(0.95 0.01 250);
  --muted: oklch(0.955 0.008 250);
  --muted-foreground: oklch(0.52 0.02 260);
  --accent: #e6eefa;
  --success: #16a34a; --warning: #f59e0b; --danger: #dc2626; --info: #0ea5e9;
  --border: oklch(0.92 0.01 250);
  --input: oklch(0.92 0.01 250);
  --ring: #004aad;
}
.dark {
  --background: #0b1220;
  --foreground: #e8edf7;
  --card: #121a2b;
  --primary: #3d7be0;                     /* lifted brand blue for contrast on dark */
  --primary-foreground: #ffffff;
  --primary-soft: #14284d;
  --secondary: #1a2338; --muted: #172033; --muted-foreground: #93a0b8;
  --accent: #14284d; --border: #222c42; --input: #222c42; --ring: #3d7be0;
}
@theme inline {
  --font-sans: var(--font-urbanist), ui-sans-serif, system-ui;
  --color-background: var(--background); --color-foreground: var(--foreground);
  --color-card: var(--card); --color-primary: var(--primary); --color-primary-foreground: var(--primary-foreground);
  --color-primary-soft: var(--primary-soft); --color-muted: var(--muted); --color-muted-foreground: var(--muted-foreground);
  --color-success: var(--success); --color-warning: var(--warning); --color-danger: var(--danger);
  --color-border: var(--border); --color-ring: var(--ring);
  --radius-lg: var(--radius); --radius-xl: calc(var(--radius) + 4px);
}
```

Check contrast: `#004aad` on white = 8.6:1 ✅. In dark mode, white text on `#3d7be0` must stay ≥ 4.5:1 for button labels; adjust to `#2f6fd6` if a check fails.

**Type scale (Urbanist):** Display 34/700 · Title 28/700 · H2 22/700 · H3 18/600 · Body 16/500 · Small 14/500 · Caption 12/600 uppercase tracking 0.04em. Numerals: `font-variant-numeric: tabular-nums` for times and money.

**Spacing:** 4-pt grid; screen padding 20 px; card padding 16–20 px; gap 12 px.

**Motion:** spring `{ type: 'spring', stiffness: 420, damping: 34 }` for sheets; 180 ms ease-out for fades; press state `scale: 0.97`.

## 3. App shell

```
┌──────────────────────────────┐
│ safe-area                     │
│ Large Title        🔔3  ●Sync │  ← collapsing header (blur on scroll)
│                               │
│   scrollable content          │
│                               │
│                               │
│ ╭──────────────────────────╮  │
│ │ 🏠   👥    📅    🔔    ⋯  │  │  ← floating bottom nav (pill, blur)
│ ╰──────────────────────────╯  │
│ safe-area-bottom              │
└──────────────────────────────┘
```

**Bottom nav tabs:** Dashboard · Teams · Duty Roster · Notifications (badge) · More.
- Active tab: filled icon + label + a primary-soft pill background that slides between tabs (`layoutId`).
- Role variants: Team Member sees **Home · Roster · Check-in (raised centre orb) · Alerts · More**. Their "Teams" tab is replaced by Check-in. Managers keep Teams (scoped to their workplace).
- Hide the nav while the keyboard is open (`visualViewport` resize) and on full-screen flows (camera, PIN).

**Bottom sheet overlay** (shadcn Drawer/Vaul): the standard pattern for create/edit forms, filters, pickers, confirmations and quick actions. Drag handle, snap points `[0.5, 0.92]`, background scale effect (`shouldScaleBackground`), dims to 40%. A global `SheetHost` (Zustand) opens sheets by id from anywhere.

**FAB / speed dial** on Dashboard and Teams for the supervisor: + Workplace, + Member, + Shift, + Notification.

## 4. Form component kit (`components/forms/*`)

| Component | Built from | Behaviour |
|---|---|---|
| `PhoneField` | react-phone-number-input + Input + country Drawer (Command search) | Default GB, formats live, E.164 value |
| `PinField` | InputOTP (4 slots) + optional custom keypad | Masked, auto-submit, shake on error |
| `DateField` | Drawer + Calendar (react-day-picker) | Big touch calendar in a bottom sheet; quick chips: Today / Tomorrow / Next Mon |
| `DateRangeField` | Drawer + Calendar `mode="range"` | Presets: Today, This week, Last week, This month, Last month, Custom |
| `TimeField` | Custom wheel picker (scroll-snap columns HH : MM, 5-min step) in a Drawer | Native-feel iOS wheel; 24 h by default (UK) |
| `DateTimeField` | DateField + TimeField in one sheet | Used for scheduling notifications |
| `MoneyField` | Input with £ prefix, `inputMode="decimal"`, 2-dp formatting | Uses the currency from org settings |
| `NumberStepper` | Buttons − / + around Input | Hours per day/week |
| `SelectField` | Drawer list with radio rows (better than a dropdown on mobile) | Searchable when > 8 items |
| `MultiSelectField` | Drawer + checkbox rows + chips summary | Workplaces, groups, audience |
| `SegmentedControl` | ToggleGroup | Period switch (Day/Week/Month/Custom), theme |
| `SwitchRow` | Switch + label + description | Settings |
| `PlacesField` | Google Places Autocomplete (New) in a full-screen sheet | Returns address + place_id + lat/lng |
| `MapPinField` | Google Map + fixed centre pin; drag the map to adjust; radius circle overlay | Geofence radius Slider (30–300 m) shows live |
| `AvatarField` | Camera/gallery → crop (1:1) → webp | Profile only |
| `TextareaField` | Textarea with counter | Notification body |

All are wrapped in shadcn `Form`/`Field` with zod validation, inline error text, and 56 px tall inputs with rounded-2xl corners.

## 5. Screen inventory

### Public
1. **Splash** (animated handoff)
2. **Onboarding** (3 slides, Carousel + dots, Skip): ① "All your workplaces in one place" ② "Check in with a tap — right at the door" ③ "Hours, pay & reports done for you". Final CTA: **Get started → Login**. Includes a privacy note link (location only at check-in).
3. **Login**: logo, "Welcome back", PhoneField (🇬🇧 +44), PinField, Login button, "Forgot PIN?"
4. **Locked**: countdown
5. **Install guide** (iOS steps / Android button)
6. **Offline fallback** (`/~offline`)

### Supervisor
7. **Dashboard**: gradient hero (greeting, date, org) → period SegmentedControl (Today/Week/Month/Custom) → KPI row (Hours worked, Members on shift now, Late today, Labour cost, Billable, Margin) as horizontal snap cards → "Live now" strip (avatars with status rings) → **Workplaces list** (each card: name, rostered vs present `7/9`, hours, shift ribbon, late count; tap → workplace detail) → Alerts (flagged check-ins needing approval) → Notifications preview (latest 3) → Charts (hours by day, stacked by workplace).
8. **Workplace detail**: header with map thumbnail + tabs [Overview · Team · Roster · Tasks · Reports · Settings]
9. **Workplace form** (sheet, multi-step): Details → Location (Places + map pin + radius) → Main contact (name, phone, PIN generate) → Review
10. **Teams**: segmented [Members · Groups] · search · filter by workplace · member rows (avatar ring, name, workplace chips, today's status, hours this week) · swipe actions (Call, Alert, Edit)
11. **Member detail**: profile header → quick actions (Call, WhatsApp, Alert, Reset PIN, Share login) → tabs [Overview · Roster · Attendance · Earnings · Settings]
12. **Member form** (sheet, multi-step): Personal (name, PhoneField, email) → Work (workplaces, groups, hours per day/week) → Rates (pay rate; billing rate per workplace, with a lock icon and "Never shown to team or management") → PIN (auto/typed) → **Share login card**
13. **Group form**
14. **Duty Roster** (see 08): top segmented [Roster · Kanban · Timesheets]; workplace selector; week strip
15. **Shift editor** (sheet)
16. **Attendance review** (flagged queue: photo, map with distance, times, approve/reject/edit with reason)
17. **Notifications** page: filter chips [All · Urgent · Unread · Sent by me] · grouped by Today/Yesterday/Earlier · swipe to mark read
18. **Compose notification** (sheet): Audience picker → Title/Message → Priority toggle (Urgent) → Also email (switch) → Send now / Schedule (DateTimeField) → Preview → Send
19. **Scheduled notifications** list (edit/cancel)
20. **More**: profile card → Workplaces · Payroll · Reports · Scheduled notifications · Attendance review · Groups · Settings (Theme, Notifications, App lock, Offline data, Sync status, Install app, About, Logout)
21. **Payroll**: pay runs list → pay run detail (member lines, totals, bulk actions) → pay item sheet (breakdown, adjust, schedule, mark paid)
22. **Reports**: builder (Workplace, Range, Type: Daily/Weekly/Monthly/Custom, Include money toggle [supervisor only], Format) → preview table → Export / Email → Schedules
23. **Profile**: avatar, name, email, phone (read-only), Change PIN, theme
24. **Change PIN** (3-step)

### Workplace Manager
25. **Dashboard**: workplace hero (name, address, today's date) → KPIs (On shift now, Late, Hours today/week/month) → Live board (in/out per member with times) → Today's Kanban preview → Urgent notice button (big)
26. **Team** (assigned members, hours; no money)
27. **Roster** (read-only grid + Kanban edit + timesheets)
28. **Notifications** + compose (scoped audiences)
29. **More**: Workplace details (edit), Reports (hours only), Profile, Change PIN, Settings

### Team Member
30. **Home**: greeting → **Next shift card** (workplace, time, countdown, map/directions link, distance if permission granted) → Check-in orb shortcut → Today's tasks → This week (hours progress ring vs hours_per_week, earnings so far)
31. **Check-in** (full screen): map with geofence circle + "you" dot → status text ("You're at Site A · 24 m") → orb → result animation. Fallback → **Camera screen** (live viewfinder, shutter, retake, confirm; watermark preview)
32. **Roster**: list (upcoming grouped by week) + month calendar toggle
33. **Earnings**: period selector → total, hours, list per day/workplace → Payslips & status (Unpaid / Scheduled 31 Dec / Paid ✓)
34. **Alerts** (notifications) + acknowledge button on urgent items
35. **More**: Profile, Change PIN, Theme, Notifications settings, Install, Logout

## 6. Empty, loading, error states
- Every list has an illustrated empty state (simple line illustrations in brand blue) with a primary action ("Add your first workplace").
- Skeletons match the final layout.
- Error: inline card with retry. Global errors go to a Sonner toast (bottom, above the nav).

## 7. Iconography & imagery
lucide icons at 22 px with stroke 1.75. Members get avatars or initials on tonal backgrounds. Workplaces get a coloured initial tile (`workplaces.color`).
