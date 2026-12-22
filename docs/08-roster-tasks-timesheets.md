# 08 — Duty Roster, Day Kanban & Timesheets

## 1. Roster model

- **Template** = recurring rule per member × workplace:
  - "Same for all days": one row with `weekday = null`, e.g. 09:00–17:00 every day.
  - Per weekday: up to 7 rows (Mon 08–16, Tue 08–16, Sat 10–14…).
  - `effective_from/to` let you change the pattern from a date without rewriting history.
- **Shifts** are generated from templates **21 days ahead** (nightly cron `generate_shifts(today, today+21)`, and on demand after a template edit, which regenerates future `source='template'` shifts that haven't been touched).
- **Override a specific date** = edit that shift row (`source → 'override'`) or cancel it (`status='cancelled'`). Overridden shifts are never overwritten by regeneration.
- **Extra shift** = insert a `source='manual'` shift.
- Overnight shifts (22:00–06:00) are supported (`end_time <= start_time` → the next day).
- Times are workplace-local. DST is handled by `AT TIME ZONE` (see 03 §10).

### Validation rules (client + server)
- No overlapping shifts for a member (DB exclusion constraint).
- Warn (don't block) when the day total exceeds `hours_per_day` or the ISO-week total exceeds `hours_per_week`.
- Warn on rest-gap < 11 h between shifts (UK Working Time Regulations guidance).

## 2. Interactive roster (supervisor)

**Layout — Week grid (per workplace):**

```
 Site A ▾         ‹  15–21 Dec 2026  ›        [Week|Day|Month]
 ───────────────────────────────────────────────────────────
           Mon   Tue   Wed   Thu   Fri   Sat   Sun   Σ h
 🟢 Alex   9–17  9–17  9–17  OFF   9–17  —     —     32
 🟡 Priya  7–15  7–15  7–15  7–15  7–15  —     —     40 ⚠
 ⚪ Sam    —     12–20 12–20 12–20 12–20 10–14 —     36
 ───────────────────────────────────────────────────────────
 Σ staff    2     3     3     2     3     1     0
```

- Horizontally scrollable with a sticky first column (member) and sticky header (days). Today's column is highlighted.
- **Cell chip** colours: scheduled (primary-soft), override (dashed border), cancelled (strikethrough), completed (success tint, actual times underneath), missed (danger tint), late (amber dot).
- **Tap a cell** → Shift editor sheet: start/end TimeField, break, note, "Apply to: this day only / all future {weekday}s / every day" (that last option updates the template), Cancel shift, Delete.
- **Tap an empty cell** → quick add with the member's template times prefilled, or custom times.
- **Long-press a chip** → copy mode: tap other cells to paste. Drag across a row to fill (dnd-kit sensors with a 250 ms long-press delay so scrolling stays smooth).
- **Week actions** (⋯): Copy last week, Clear week, Publish & notify (sends a push to affected members: "Your roster for next week is ready").
- **Day view**: vertical timeline (06:00–24:00) with members as lanes and shift bars, plus actual check-in/out overlays (a green bar inside a grey bar), so you can spot lateness instantly.
- **Month view**: calendar with dots per member count. Tap a day → Day view.
- Swipe left/right on the header to change week. A week strip shows dates.
- Realtime: other supervisors' edits appear live.

**Templates screen** (member detail → Roster → "Set regular pattern"):
- Toggle: **Same every day** ↔ **Different by weekday**
- Same: one start/end + weekday chips (M T W T F S S) to choose working days.
- Different: 7 rows each with an on/off switch + start/end.
- Effective from (DateField, default today).

## 3. Member roster view
- List of upcoming shifts grouped by week, with a countdown on the next shift, workplace chip, address, a "Directions" link (opens Google/Apple Maps), and the actual attendance once done.
- Month calendar toggle.
- Pushed changes: "Your Tue 23 Dec shift changed to 10:00–18:00".

## 4. Day Kanban (per workplace per day)

```
 Site A · Mon 21 Dec            [+ Task]
 ┌ To do (3) ───┐ ┌ In progress (2) ┐ ┌ Done (4) ─────┐
 │ Restock bay 2│ │ Deep clean lobby│ │ Delivery check │
 │ 👤 Alex      │ │ 👤 Priya        │ │ 👤 Sam   ✓ 11:20│
 │ ⏱ due 12:00  │ │ in 07:02 · 1h48 │ │ in 12:05        │
 └──────────────┘ └─────────────────┘ └────────────────┘
```

- On mobile: columns are horizontally snap-scrolled (one column ≈ 85% width), with a segmented header that shows counts and jumps to columns.
- Card: title, assignee avatar with status ring, the assignee's **check-in time and live worked duration** (or "Not checked in"), due time, description indicator.
- Drag between columns (dnd-kit; touch sensor with a 200 ms delay). Ordering uses fractional `position`. Works offline through the outbox (`task.move`).
- Tap → task sheet: edit title/description/assignee/due/status, delete.
- **Create:** title, assignee (members rostered that day appear first), due time, repeat (none/daily/weekdays, creating tasks for future dates via the generator).
- Members see only their own tasks (on Home and in a Tasks list) and can move them across statuses. Moving a task to Done stamps `completed_at`.
- Filters: assignee, status. "Show all workplaces" (supervisor) groups by workplace.

## 5. Timesheets

Per workplace, per period (day/week/custom), one row per member per day:

| Date | Member | Scheduled | In | Out | Break | Worked (h:mm) | Worked (dec) | Late | Method | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| Mon 21 | Alex | 09:00–17:00 | 09:07 | 17:02 | 0:30 | 7:25 | 7.42 | 2m | 📍 | Approved |

- Footer totals per member and per day. The grand total uses both formats.
- Tap a row → attendance detail (map, photo, edit history).
- Supervisor can edit inline (with a reason sheet). Managers have read-only access.
- Export button → reports engine (see 10) with the same filters.

Formatting helpers (`lib/time.ts`):
```ts
export const formatHM = (min: number) => `${Math.floor(min/60)}:${String(min%60).padStart(2,'0')}`;
export const toDecimal = (min: number) => Math.round((min/60)*100)/100;
```
