'use client';
import * as React from 'react';
import { addDays, format, startOfMonth, startOfWeek } from 'date-fns';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Download, Link2, Lock, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/db/dexie';
import { useClientSession } from '@/lib/auth/use-session';
import { formatHM, shiftDurationMinutes, toDecimalHours } from '@/lib/time';
import { pickRate } from '@/lib/pay';
import { AppHeader } from '@/components/app/AppHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SegmentedControl, SwitchRow } from '@/components/forms/SegmentedControl';
import { ReportExportPanel } from '@/components/features/reports/ReportExportPanel';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerFooter,
} from '@/components/ui/drawer';
import { cn } from '@/lib/utils';

type DatasetType = 'worksheet' | 'roster' | 'finance';
type PeriodType = 'day' | 'week' | 'month' | 'custom';

export default function ReportsPage() {
  const { session } = useClientSession();
  const isSupervisor = session?.role === 'supervisor';

  const [selectedWpIds, setSelectedWpIds] = React.useState<string[]>([]);
  const [dataset, setDataset] = React.useState<DatasetType>('worksheet');
  const [period, setPeriod] = React.useState<PeriodType>('week');
  const [customFrom, setCustomFrom] = React.useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [customTo, setCustomTo] = React.useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [fmt, setFmt] = React.useState<'pdf' | 'xlsx' | 'csv'>('pdf');
  const [includeMoney, setIncludeMoney] = React.useState(false);
  const [emailOpen, setEmailOpen] = React.useState(false);
  const [recipientEmail, setRecipientEmail] = React.useState('');
  const [exporting, setExporting] = React.useState(false);

  const workplaces = useLiveQuery(() => db.workplaces.toArray(), []) ?? [];
  const profiles = useLiveQuery(() => db.profiles.toArray(), []) ?? [];
  const attendance = useLiveQuery(() => db.attendance.toArray(), []) ?? [];
  const shifts = useLiveQuery(() => db.shifts.toArray(), []) ?? [];
  const payRates = useLiveQuery(() => db.pay_rates.toArray(), []) ?? [];
  const billingRates = useLiveQuery(() => db.billing_rates.toArray(), []) ?? [];

  if (!session) return null;

  const isAllWorkplaces = selectedWpIds.length === 0;
  const toggleWorkplace = (id: string) => {
    setSelectedWpIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  // Resolve date range from period
  const today = new Date();
  let dateFrom = format(today, 'yyyy-MM-dd');
  let dateTo = dateFrom;
  if (period === 'week') {
    const ws = startOfWeek(today, { weekStartsOn: 1 });
    dateFrom = format(ws, 'yyyy-MM-dd');
    dateTo = format(addDays(ws, 6), 'yyyy-MM-dd');
  } else if (period === 'month') {
    const ms = startOfMonth(today);
    dateFrom = format(ms, 'yyyy-MM-dd');
    dateTo = format(addDays(ms, 30), 'yyyy-MM-dd');
  } else if (period === 'custom') {
    dateFrom = customFrom <= customTo ? customFrom : customTo;
    dateTo = customFrom <= customTo ? customTo : customFrom;
  }

  const effectiveIncludeMoney = isSupervisor && (includeMoney || dataset === 'finance');

  const matchesWorkplace = (wpId: string) =>
    isAllWorkplaces || selectedWpIds.includes(wpId);

  const rows =
    dataset === 'roster'
      ? shifts
          .filter(
            (s) =>
              s.status !== 'cancelled' &&
              matchesWorkplace(s.workplace_id) &&
              s.shift_date >= dateFrom &&
              s.shift_date <= dateTo,
          )
          .sort((a, b) => a.shift_date.localeCompare(b.shift_date))
          .map((s) => {
            const wp = workplaces.find((w) => w.id === s.workplace_id);
            const member = profiles.find((p) => p.id === s.user_id);
            const start = s.start_at.slice(11, 16);
            const end = s.end_at.slice(11, 16);
            const mins = shiftDurationMinutes(start, end, s.break_minutes);
            return {
              date: s.shift_date,
              workplaceName: wp?.name ?? 'Workplace',
              memberName: member?.full_name ?? 'Member',
              checkIn: start,
              checkOut: end,
              workedMinutes: mins,
              lateMinutes: 0,
              status: s.roster_track === 'team' ? 'team-roster' : s.status,
            };
          })
      : attendance
          .filter((a) => {
            const d = a.check_in_at.slice(0, 10);
            return matchesWorkplace(a.workplace_id) && d >= dateFrom && d <= dateTo;
          })
          .sort((a, b) => a.check_in_at.localeCompare(b.check_in_at))
          .map((a) => {
            const wp = workplaces.find((w) => w.id === a.workplace_id);
            const member = profiles.find((p) => p.id === a.user_id);
            const mins = a.worked_minutes ?? 0;
            const d = a.check_in_at.slice(0, 10);
            const pr = pickRate(
              payRates
                .filter((r) => r.user_id === a.user_id)
                .map((r) => ({
                  workplaceId: r.workplace_id,
                  hourly: r.hourly_rate,
                  from: r.effective_from,
                  to: r.effective_to,
                })),
              a.workplace_id,
              d,
            );
            const br = pickRate(
              billingRates
                .filter((r) => r.workplace_id === a.workplace_id)
                .map((r) => ({
                  workplaceId: r.workplace_id,
                  hourly: r.hourly_rate,
                  from: r.effective_from,
                  to: r.effective_to,
                })),
              a.workplace_id,
              d,
            );
            return {
              date: d,
              workplaceName: wp?.name ?? 'Workplace',
              memberName: member?.full_name ?? 'Member',
              checkIn: a.check_in_at.slice(11, 16),
              checkOut: a.check_out_at ? a.check_out_at.slice(11, 16) : 'Open',
              workedMinutes: mins,
              lateMinutes: a.late_minutes,
              status: a.status,
              ...(effectiveIncludeMoney
                ? {
                    payRate: pr.hourly,
                    labourCost: Math.round((mins / 60) * pr.hourly * 100) / 100,
                    billingRate: br.hourly,
                    billableAmount: Math.round((mins / 60) * br.hourly * 100) / 100,
                  }
                : {}),
            };
          });

  const scopeLabel = isAllWorkplaces
    ? 'All Workplaces'
    : selectedWpIds
        .map((id) => workplaces.find((w) => w.id === id)?.name)
        .filter(Boolean)
        .join(', ');

  const datasetLabel =
    dataset === 'roster' ? 'Duty Roster' : dataset === 'finance' ? 'Finance' : 'Worksheet';

  const runUnifiedExport = async (mode: 'download' | 'email' | 'public_link') => {
    if (mode === 'email' && !recipientEmail.includes('@')) {
      toast.error('Enter a valid recipient email');
      return;
    }
    setExporting(true);
    try {
      const res = await fetch('/api/reports/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scope: isAllWorkplaces ? 'all' : 'workplace',
          scopeRefId: selectedWpIds.length === 1 ? selectedWpIds[0] : null,
          scopeName: `${scopeLabel} · ${datasetLabel}`,
          periodType: period,
          dateFrom,
          dateTo,
          format: fmt,
          includeMoney: mode !== 'public_link' && effectiveIncludeMoney,
          deliveryMode: mode,
          recipientEmail: mode === 'email' ? recipientEmail.trim() : null,
          rows,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Export failed');
        return;
      }

      await db.report_exports.put({
        id: data.reportId,
        org_id: session.orgId,
        scope: isAllWorkplaces ? 'all' : 'workplace',
        scope_ref_id: selectedWpIds.length === 1 ? selectedWpIds[0] : null,
        scope_name: `${scopeLabel} · ${datasetLabel}`,
        period_type: period,
        date_from: dateFrom,
        date_to: dateTo,
        format: fmt,
        include_money: mode !== 'public_link' && effectiveIncludeMoney,
        delivery_mode: mode,
        recipient_email: mode === 'email' ? recipientEmail.trim() : null,
        public_token: data.publicToken,
        status: data.status,
        progress: 100,
        row_count: data.rowCount,
        total_minutes: data.totalMinutes,
        created_at: new Date().toISOString(),
      });

      if (mode === 'download' && data.fileBase64) {
        const bin = atob(data.fileBase64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: data.mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `shiftplan-${dataset}-${dateFrom}-to-${dateTo}.${fmt}`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success(`Downloaded ${datasetLabel} (${fmt.toUpperCase()})`);
      } else if (mode === 'email') {
        setEmailOpen(false);
        toast.success(`Emailed ${datasetLabel} (${fmt.toUpperCase()}) to ${recipientEmail}`);
      } else {
        const url = `${window.location.origin}/r/${data.publicToken}`;
        await navigator.clipboard.writeText(url).catch(() => {});
        toast.success('Public report link copied');
      }
    } finally {
      setExporting(false);
    }
  };

  const totalMins = rows.reduce((acc, r) => acc + r.workedMinutes, 0);

  return (
    <div>
      <AppHeader
        title="Reports & Multi-Site Export"
        subtitle="Duty Roster, Finance & Worksheets"
        backHref="/more"
      />

      <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-12">
        {/* Left Column: Builder + Preview */}
        <div className="space-y-4 lg:col-span-7">
          <Card>
            <CardContent className="space-y-4 p-4">
              {/* Multi-Workspace Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Workspaces ({isAllWorkplaces ? 'All' : `${selectedWpIds.length} selected`})</Label>
                  {!isAllWorkplaces ? (
                    <button
                      type="button"
                      onClick={() => setSelectedWpIds([])}
                      className="text-xs font-bold text-primary hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedWpIds([])}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold transition cursor-pointer',
                      isAllWorkplaces
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-muted/50 text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {isAllWorkplaces ? <Check className="h-3 w-3" /> : null}
                    All Workspaces
                  </button>
                  {workplaces.map((w) => {
                    const active = selectedWpIds.includes(w.id);
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => toggleWorkplace(w.id)}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold transition cursor-pointer',
                          active
                            ? 'border-primary bg-primary-soft text-primary'
                            : 'border-border bg-card text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {active ? <Check className="h-3 w-3" /> : null}
                        {w.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dataset: Worksheet / Duty Roster / Finance */}
              <div className="space-y-1.5">
                <Label>Report Type</Label>
                <SegmentedControl
                  value={dataset}
                  onChange={(v) => setDataset(v as DatasetType)}
                  options={[
                    { value: 'worksheet', label: 'Worksheet' },
                    { value: 'roster', label: 'Duty Roster' },
                    ...(isSupervisor ? [{ value: 'finance', label: 'Finance' }] : []),
                  ]}
                />
              </div>

              {/* Period: Day / Week / Month / Custom */}
              <div className="space-y-1.5">
                <Label>Date Range</Label>
                <SegmentedControl
                  value={period}
                  onChange={(v) => setPeriod(v as PeriodType)}
                  options={[
                    { value: 'day', label: 'Day' },
                    { value: 'week', label: 'Week' },
                    { value: 'month', label: 'Month' },
                    { value: 'custom', label: 'Custom' },
                  ]}
                />
                {period === 'custom' ? (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <Label className="text-[11px] text-muted-foreground">From</Label>
                      <Input
                        type="date"
                        value={customFrom}
                        onChange={(e) => setCustomFrom(e.target.value)}
                        className="h-10 text-xs"
                      />
                    </div>
                    <div>
                      <Label className="text-[11px] text-muted-foreground">To</Label>
                      <Input
                        type="date"
                        value={customTo}
                        onChange={(e) => setCustomTo(e.target.value)}
                        className="h-10 text-xs"
                      />
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] font-medium text-muted-foreground tabular-nums">
                    Range: {dateFrom} to {dateTo}
                  </p>
                )}
              </div>

              {/* Format: PDF / XLSX / CSV */}
              <div className="space-y-1.5">
                <Label>File Format</Label>
                <SegmentedControl
                  value={fmt}
                  onChange={(v) => setFmt(v as 'pdf' | 'xlsx' | 'csv')}
                  options={[
                    { value: 'pdf', label: 'PDF (.pdf)' },
                    { value: 'xlsx', label: 'Excel (.xlsx)' },
                    { value: 'csv', label: 'CSV (.csv)' },
                  ]}
                />
              </div>

              {isSupervisor ? (
                <SwitchRow
                  label="Include money columns"
                  description="Pay rate, labour cost, billing rate & billable (supervisor only)"
                  checked={effectiveIncludeMoney}
                  onCheckedChange={setIncludeMoney}
                />
              ) : (
                <div className="flex items-center gap-2 rounded-2xl bg-muted px-3.5 py-2.5 text-xs font-semibold text-muted-foreground">
                  <Lock className="h-4 w-4" />
                  <span>Hours-only report (rates hidden for non-supervisors)</span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <Button disabled={exporting} onClick={() => void runUnifiedExport('download')}>
                  <Download className="h-4 w-4" />
                  {exporting ? '...' : 'Download'}
                </Button>
                <Button variant="outline" disabled={exporting} onClick={() => setEmailOpen(true)}>
                  <Mail className="h-4 w-4" />
                  Email
                </Button>
                <Button variant="soft" disabled={exporting} onClick={() => void runUnifiedExport('public_link')}>
                  <Link2 className="h-4 w-4" />
                  Link
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Preview Table */}
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/50 text-left font-bold">
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-2 py-2.5">Site</th>
                    <th className="px-2 py-2.5">Member</th>
                    <th className="px-2 py-2.5 text-right">h:mm</th>
                    <th className="px-3 py-2.5 text-right">Dec</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-muted-foreground">
                        No records in selected range.
                      </td>
                    </tr>
                  ) : (
                    rows.map((r, idx) => (
                      <tr key={idx} className="border-b border-border/60 last:border-0">
                        <td className="px-3 py-2 tabular-nums">{r.date}</td>
                        <td className="px-2 py-2 text-muted-foreground truncate max-w-[100px]">
                          {r.workplaceName}
                        </td>
                        <td className="px-2 py-2 font-semibold">{r.memberName}</td>
                        <td className="px-2 py-2 text-right font-bold tabular-nums">
                          {formatHM(r.workedMinutes)}
                        </td>
                        <td className="px-3 py-2 text-right text-muted-foreground tabular-nums">
                          {toDecimalHours(r.workedMinutes).toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr className="border-t border-border bg-muted/40 font-bold">
                    <td colSpan={3} className="px-3 py-2.5">
                      Total ({rows.length} rows)
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{formatHM(totalMins)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {toDecimalHours(totalMins).toFixed(2)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Export History & Quick Panel */}
        <div className="lg:col-span-5">
          <ReportExportPanel scope="all" scopeName={scopeLabel} />
        </div>
      </div>

      <Drawer open={emailOpen} onOpenChange={setEmailOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Email {datasetLabel} ({fmt.toUpperCase()})</DrawerTitle>
          </DrawerHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Recipient Email</Label>
              <Input
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="manager@client.co.uk"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Sends {scopeLabel} ({dateFrom} to {dateTo}) as a {fmt.toUpperCase()} attachment via SMTP.
            </p>
          </div>

          <DrawerFooter>
            <Button
              size="lg"
              className="w-full"
              disabled={exporting}
              onClick={() => void runUnifiedExport('email')}
            >
              <Mail className="h-4 w-4" />
              {exporting ? 'Sending...' : 'Send Email'}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
