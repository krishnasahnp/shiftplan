# 10 — Payroll & Reports

## 1. Pay calculation (pure function, unit-tested)

```ts
// lib/pay.ts
type Seg = { date: string; workplaceId: string; workedMin: number; lateMin: number; status: 'approved'|'open'|'closed'|'flagged'|'rejected' };
type Rate = { workplaceId: string | null; hourly: number; from: string; to?: string };

export function calcPay(segs: Seg[], rates: Rate[], rule: LateRule, opts: { includeFlagged: boolean }) {
  const usable = segs.filter(s => s.status !== 'rejected' && (opts.includeFlagged || s.status !== 'flagged'));
  const lines = usable.map(s => {
    const r = pickRate(rates, s.workplaceId, s.date);             // workplace-specific beats default; latest effective
    const gross = round2((s.workedMin / 60) * r.hourly);
    const late = lateDeduction(rule, s.lateMin, r.hourly);
    return { ...s, rate: r.hourly, gross, late };
  });
  return {
    minutes: sum(lines, 'workedMin'), lateMinutes: sum(lines, 'lateMin'),
    gross: round2(sum(lines, 'gross')), lateDeduction: round2(sum(lines, 'late')),
    breakdown: groupBy(lines, l => `${l.workplaceId}:${l.rate}`),
  };
}
```

**Late rules** (`organizations.late_rule`, editable in Settings → Payroll):
| Type | Behaviour |
|---|---|
| `none` | No deduction (late minutes are already unpaid because worked time starts at check-in) |
| `per_minute` | *(default)* Same as none: pay = actual worked minutes |
| `round_up_15` | Lateness rounded up to the next 15 min, unpaid |
| `fixed_penalty` | £X per late occurrence beyond grace |
| `percent` | Y% of that shift's pay |

> Note on rounding: by default, worked time = check-out − check-in − break, computed to the minute. Optional rounding to the nearest 5/15 min can be set per org. **Check UK National Minimum Wage rules**: deductions must not take pay for hours worked below NMW. The app shows a warning if `net / hours < NMW rate` (configurable value).

## 2. Pay runs workflow

```mermaid
stateDiagram-v2
  [*] --> Draft: Create (period, members)
  Draft --> Draft: Recalculate / Adjust lines
  Draft --> Finalised: Finalise (locks hours)
  Finalised --> Closed: All items paid
  state Items {
    Unpaid --> Scheduled: Set pay date
    Scheduled --> Paid: Mark paid (date, method, ref)
    Unpaid --> Paid
  }
```

- **Create**: choose the period (presets: this week, last week, last fortnight, last month, custom) + members (default: all with attendance). The server (`/api/payroll/run`) gathers approved attendance → `calcPay` → inserts `pay_items` with a `breakdown` snapshot (rates used).
- Flagged records warning: "4 check-ins need review before finalising", with a link to the review queue. Option: include or exclude flagged records.
- **Adjust**: +/− amount with a required reason (bonus, expenses, correction). Audited.
- **Finalise**: locks the run (attendance edits after this produce a warning and a "re-open" requirement).
- **Pay status**: per item or bulk: *Schedule for date* (DateField) → `scheduled`; *Mark paid* → `paid_at`, method (Bank transfer / Cash / Other), reference. The member gets a push: "Your pay for 1–31 Dec is scheduled for 5 Jan" / "has been paid".
- **Payslip** (PDF): member name, period, lines per workplace (hours, rate, amount), deductions, adjustments, net, status. **No billing info.** The member can download it from Earnings.
- **Margin view** (supervisor only): per workplace per period: hours, labour cost (pay), billable (billing rate × hours), margin, margin %. Computed server-side only.

> This plan is an internal pay tracker, not a full UK PAYE payroll (no tax/NI/RTI). If you need PAYE, export to your payroll provider (CSV mapping) or integrate later (Phase 10+).

## 3. Reports engine

### 3.1 Report types
| Type | Grouping | Contents |
|---|---|---|
| **Daily** | Workplace → member | In/out times, break, worked h:mm + decimal, late, method, status; day total per workplace |
| **Weekly** | Workplace → member × 7 days | Daily hours grid + weekly totals per member, per day and grand total |
| **Monthly** | Workplace → member | Days worked, total hours, late count/minutes, per-week subtotals |
| **Custom range** | Same as weekly for ≤ 31 days; monthly-style above that | |
| **All workplaces summary** | Workplace rows | Members, total hours, late minutes (+ money columns for supervisor) |
| **Member statement** | Member → days | For member/supervisor; earnings only in the member's own or supervisor's version |

### 3.2 Money visibility switch
- `include_money` is available **only** when the requester is a supervisor **and** every email recipient is a supervisor. The server enforces this; it isn't just a hidden UI toggle.
- Money columns: pay rate, labour cost, billing rate, billable, margin (supervisor variant). A manager-facing "client" variant has **hours only**.

### 3.3 Generation pipeline
1. `GET /api/reports/{type}?workplaceId&from&to&format=pdf|xlsx|csv&money=0|1`
2. Query (`lib/reports/queries.ts`) through the service role **after** the role check, or through the user's client so RLS applies (managers).
3. Build a normalised `ReportModel` `{ title, period, generatedAt, tz, sections: [{ workplace, rows, totals }] }`.
4. Renderers:
   - **PDF**: `@react-pdf/renderer`, A4 portrait/landscape (auto for weekly grids), Urbanist registered, brand header, page numbers, totals footer.
   - **XLSX**: `exceljs`, one sheet per workplace + a Summary sheet. Frozen header, real number formats (`[h]:mm` for durations stored as Excel day fractions, `0.00` for decimals, `£#,##0.00`), autofilter.
   - **CSV**: UTF-8 with BOM, one row per attendance.
5. Return as a download (`Content-Disposition`) or, for email, upload to the `reports` bucket and attach.
6. Long reports (> 10 s): run in `after()` or a queued job, then notify "Your report is ready" with a link.

### 3.4 Report builder UI
Workplace (single/multi/all) → Range (DateRangeField with presets) → Type → Group by (workplace / member) → Format chips → Toggle "Include money" (supervisor) → **Preview** (scrollable table in the app, totals pinned) → **Download** / **Share** (Web Share API with file: `navigator.share({ files: [pdfFile] })`) / **Email** (recipients chips: workplace manager, saved contacts, custom).

**Schedules**: "Every Monday 08:00, last week's report for Site A → manager@client.com (PDF+XLSX, hours only)". Stored in `report_schedules`, processed by the cron tick.

### 3.5 Dashboard aggregates (fast queries)
- Materialise daily totals via the `v_daily_workplace_totals` view. If it gets slow at scale, add a `daily_totals` table maintained by triggers on attendance close.
- Indices: `attendance(workplace_id, check_in_at)`, `attendance(user_id, check_in_at)`.
- Supervisor dashboard query example (today, per workplace):

```sql
select w.id, w.name,
  count(distinct s.id) filter (where s.status <> 'cancelled') as rostered,
  count(distinct a.id) filter (where a.check_out_at is null) as on_site_now,
  coalesce(sum(a.worked_minutes),0)
    + coalesce(sum(extract(epoch from (now()-a.check_in_at))/60) filter (where a.check_out_at is null),0) as minutes_so_far,
  count(a.*) filter (where a.late_minutes > 0) as late
from workplaces w
left join shifts s on s.workplace_id = w.id and s.shift_date = (now() at time zone w.timezone)::date and s.deleted_at is null
left join attendance a on a.shift_id = s.id
where w.org_id = auth_org() and w.archived_at is null
group by w.id;
```
