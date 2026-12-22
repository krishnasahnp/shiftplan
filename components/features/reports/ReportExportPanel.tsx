'use client';
import * as React from 'react';
import {
  format,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
} from 'date-fns';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Download,
  Mail,
  Link2,
  Copy,
  FileSpreadsheet,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/db/dexie';
import { useClientSession } from '@/lib/auth/use-session';
import { formatHM } from '@/lib/time';
import { pickRate } from '@/lib/pay';
import type { ReportExportRecord } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { SegmentedControl, SwitchRow } from '@/components/forms/SegmentedControl';
import { DateField } from '@/components/forms/DateField';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from '@/components/ui/drawer';

interface ReportExportPanelProps {
  scope: 'team' | 'group' | 'workplace' | 'all';
  scopeRefId?: string | null;
  scopeName: string;
  defaultRecipientEmail?: string | null;
  memberIdsFilter?: string[];
  workplaceIdFilter?: string;
  showTriggerButton?: boolean;
}

export function ReportExportPanel({
  scope,
  scopeRefId = null,
  scopeName,
  defaultRecipientEmail,
  memberIdsFilter,
  workplaceIdFilter,
  showTriggerButton = true,
}: ReportExportPanelProps) {
  const { session } = useClientSession();
  const isSupervisor = session?.role === 'supervisor';

  const [open, setOpen] = React.useState(false);
  const [periodType, setPeriodType] = React.useState<'day' | 'week' | 'month' | 'custom'>('week');
  const [fromDate, setFromDate] = React.useState<Date>(() =>
    startOfWeek(new Date(), { weekStartsOn: 1 }),
  );
  const [toDate, setToDate] = React.useState<Date>(() =>
    endOfWeek(new Date(), { weekStartsOn: 1 }),
  );
  const [fmt, setFmt] = React.useState<'pdf' | 'xlsx' | 'csv'>('pdf');
  const [deliveryMode, setDeliveryMode] = React.useState<'download' | 'email' | 'public_link'>(
    'download',
  );
  const [recipientEmail, setRecipientEmail] = React.useState(defaultRecipientEmail || '');
  const [includeMoney, setIncludeMoney] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [processing, setProcessing] = React.useState(false);
  const [lastPublicUrl, setLastPublicUrl] = React.useState<string | null>(null);

  const attendance = useLiveQuery(() => db.attendance.toArray(), []) ?? [];
  const workplaces = useLiveQuery(() => db.workplaces.toArray(), []) ?? [];
  const profiles = useLiveQuery(() => db.profiles.toArray(), []) ?? [];
  const payRates = useLiveQuery(() => db.pay_rates.toArray(), []) ?? [];
  const billingRates = useLiveQuery(() => db.billing_rates.toArray(), []) ?? [];
  const history =
    useLiveQuery(async () => {
      const all = await db.report_exports.toArray();
      return all
        .filter((r) => scope === 'all' || (r.scope === scope && r.scope_ref_id === scopeRefId))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    }, [scope, scopeRefId]) ?? [];

  React.useEffect(() => {
    if (defaultRecipientEmail && !recipientEmail) {
      setRecipientEmail(defaultRecipientEmail);
    }
  }, [defaultRecipientEmail, recipientEmail]);

  const handlePeriodChange = (val: string) => {
    const p = val as 'day' | 'week' | 'month' | 'custom';
    setPeriodType(p);
    const now = new Date();
    if (p === 'day') {
      setFromDate(now);
      setToDate(now);
    } else if (p === 'week') {
      setFromDate(startOfWeek(now, { weekStartsOn: 1 }));
      setToDate(endOfWeek(now, { weekStartsOn: 1 }));
    } else if (p === 'month') {
      setFromDate(startOfMonth(now));
      setToDate(endOfMonth(now));
    }
  };

  const dateFromStr = format(fromDate, 'yyyy-MM-dd');
  const dateToStr = format(toDate, 'yyyy-MM-dd');

  const filteredRows = attendance
    .filter((a) => {
      const d = a.check_in_at.slice(0, 10);
      if (d < dateFromStr || d > dateToStr) return false;
      if (workplaceIdFilter && a.workplace_id !== workplaceIdFilter) return false;
      if (memberIdsFilter && !memberIdsFilter.includes(a.user_id)) return false;
      return true;
    })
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
        ...(isSupervisor && includeMoney && deliveryMode !== 'public_link'
          ? {
              payRate: pr.hourly,
              labourCost: Math.round((mins / 60) * pr.hourly * 100) / 100,
              billingRate: br.hourly,
              billableAmount: Math.round((mins / 60) * br.hourly * 100) / 100,
            }
          : {}),
      };
    });

  const triggerDownloadBase64 = (base64: string, mimeType: string, filename: string) => {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunExport = async () => {
    if (!session) return;
    if (deliveryMode === 'email' && !recipientEmail.includes('@')) {
      toast.error('Please enter a valid recipient email');
      return;
    }

    setProcessing(true);
    setProgress(25);
    setLastPublicUrl(null);

    try {
      setProgress(55);
      const res = await fetch('/api/reports/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scope,
          scopeRefId,
          scopeName,
          periodType,
          dateFrom: dateFromStr,
          dateTo: dateToStr,
          format: fmt,
          includeMoney: isSupervisor && includeMoney && deliveryMode !== 'public_link',
          deliveryMode,
          recipientEmail: deliveryMode === 'email' ? recipientEmail.trim() : null,
          rows: filteredRows,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Export failed');
        return;
      }

      // Verify progress API
      const progRes = await fetch(`/api/reports/progress/${data.reportId}`);
      if (progRes.ok) {
        const progData = await progRes.json();
        setProgress(progData.progress ?? 100);
      } else {
        setProgress(100);
      }

      const fullPublicUrl = `${window.location.origin}/r/${data.publicToken}`;
      setLastPublicUrl(fullPublicUrl);

      const record: ReportExportRecord = {
        id: data.reportId,
        org_id: session.orgId,
        scope,
        scope_ref_id: scopeRefId,
        scope_name: scopeName,
        period_type: periodType,
        date_from: dateFromStr,
        date_to: dateToStr,
        format: fmt,
        include_money: isSupervisor && includeMoney && deliveryMode !== 'public_link',
        delivery_mode: deliveryMode,
        recipient_email: deliveryMode === 'email' ? recipientEmail.trim() : null,
        public_token: data.publicToken,
        status: data.status,
        progress: 100,
        row_count: data.rowCount,
        total_minutes: data.totalMinutes,
        created_at: new Date().toISOString(),
      };
      await db.report_exports.put(record);

      if (deliveryMode === 'download' && data.fileBase64) {
        triggerDownloadBase64(data.fileBase64, data.mimeType, data.filename);
        toast.success(`Downloaded ${fmt.toUpperCase()} report & saved to history`);
      } else if (deliveryMode === 'email') {
        toast.success(
          data.emailResult?.skipped
            ? 'Report saved (configure SMTP env vars for live email delivery)'
            : `Report emailed to ${recipientEmail}`,
        );
      } else {
        await navigator.clipboard.writeText(fullPublicUrl).catch(() => {});
        toast.success('Public report link created & copied');
      }
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-3">
      {showTriggerButton ? (
        <Button variant="soft" className="w-full" onClick={() => setOpen(true)}>
          <FileSpreadsheet className="h-4 w-4" />
          Export / Email / Share Timesheet
        </Button>
      ) : null}

      {/* Mobile-Responsive Report History Table */}
      <Card className="rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-border/70 bg-muted/40 px-3.5 py-2.5">
          <span className="text-xs font-bold uppercase tracking-wider">
            Report History ({history.length})
          </span>
          <Badge variant="soft" className="text-[10px]">
            Stored Locally &amp; Cloud
          </Badge>
        </div>
        <CardContent className="p-0 overflow-x-auto">
          {history.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No exported reports yet. Tap Export above to generate PDF, XLSX, or CSV.
            </p>
          ) : (
            <table className="w-full min-w-[420px] border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-left font-bold">
                  <th className="px-3 py-2">Report</th>
                  <th className="px-2 py-2">Period</th>
                  <th className="px-2 py-2">Fmt</th>
                  <th className="px-2 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id} className="border-b border-border/60 last:border-0">
                    <td className="px-3 py-2.5">
                      <p className="font-bold truncate max-w-[120px]">{h.scope_name}</p>
                      <p className="text-[10px] text-muted-foreground tabular-nums">
                        {formatHM(h.total_minutes)} · {h.row_count} rows
                      </p>
                    </td>
                    <td className="px-2 py-2.5 tabular-nums text-[11px]">
                      <div>{h.date_from}</div>
                      <div className="text-[10px] text-muted-foreground">→ {h.date_to}</div>
                    </td>
                    <td className="px-2 py-2.5">
                      <Badge variant="outline" className="uppercase text-[10px]">
                        {h.format}
                      </Badge>
                    </td>
                    <td className="px-2 py-2.5">
                      <Badge
                        variant={h.status === 'sent' || h.status === 'ready' ? 'success' : 'warning'}
                        className="text-[10px]"
                      >
                        {h.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {h.public_token ? (
                          <>
                            <a
                              href={`/api/reports/public/${h.public_token}?download=${h.format}`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg bg-muted hover:bg-primary-soft hover:text-primary"
                              aria-label="Download"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                const url = `${window.location.origin}/r/${h.public_token}`;
                                void navigator.clipboard.writeText(url);
                                toast.success('Public link copied');
                              }}
                              className="flex h-7 w-7 items-center justify-center rounded-lg bg-muted hover:bg-primary-soft hover:text-primary cursor-pointer"
                              aria-label="Copy public link"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <a
                              href={`/r/${h.public_token}`}
                              target="_blank"
                              rel="noreferrer"
                              className="flex h-7 w-7 items-center justify-center rounded-lg bg-muted hover:bg-primary-soft hover:text-primary"
                              aria-label="Open public link"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Export Configuration Bottom Sheet */}
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Export Timesheet · {scopeName}</DrawerTitle>
            <DrawerDescription>
              Download PDF/XLSX/CSV, email directly, or share via public link.
            </DrawerDescription>
          </DrawerHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Period</Label>
              <SegmentedControl
                value={periodType}
                onChange={handlePeriodChange}
                options={[
                  { value: 'day', label: 'Day' },
                  { value: 'week', label: 'Week' },
                  { value: 'month', label: 'Month' },
                  { value: 'custom', label: 'Custom' },
                ]}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label>From Date</Label>
                <DateField
                  value={fromDate}
                  onChange={(d) => {
                    setPeriodType('custom');
                    setFromDate(d);
                  }}
                />
              </div>
              <div className="space-y-1">
                <Label>To Date</Label>
                <DateField
                  value={toDate}
                  onChange={(d) => {
                    setPeriodType('custom');
                    setToDate(d);
                  }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Format</Label>
              <SegmentedControl
                value={fmt}
                onChange={(v) => setFmt(v as 'pdf' | 'xlsx' | 'csv')}
                options={[
                  { value: 'pdf', label: 'PDF' },
                  { value: 'xlsx', label: 'Excel (.xlsx)' },
                  { value: 'csv', label: 'CSV' },
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Delivery</Label>
              <SegmentedControl
                value={deliveryMode}
                onChange={(v) => setDeliveryMode(v as 'download' | 'email' | 'public_link')}
                options={[
                  { value: 'download', label: 'Download' },
                  { value: 'email', label: 'Send Email' },
                  { value: 'public_link', label: 'Public Link' },
                ]}
              />
            </div>

            {deliveryMode === 'email' ? (
              <div className="space-y-1.5">
                <Label>
                  Recipient Email (
                  {scope === 'workplace'
                    ? 'Site Manager / Client'
                    : scope === 'team'
                      ? 'Team Member / Supervisor'
                      : 'Supervisor'}
                  )
                </Label>
                <Input
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="recipient@company.co.uk"
                />
              </div>
            ) : null}

            {isSupervisor && deliveryMode !== 'public_link' ? (
              <SwitchRow
                label="Include money columns"
                description="Pay & billing totals (supervisor only)"
                checked={includeMoney}
                onCheckedChange={setIncludeMoney}
              />
            ) : null}

            {processing || progress > 0 ? (
              <div className="space-y-1.5 rounded-2xl bg-muted/60 p-3">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>{processing ? 'Generating report...' : 'Export complete'}</span>
                  <span className="tabular-nums text-primary">{progress}%</span>
                </div>
                <Progress value={progress} />
              </div>
            ) : null}

            {lastPublicUrl ? (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span className="truncate font-semibold">{lastPublicUrl}</span>
                </div>
                <Button
                  size="sm"
                  variant="soft"
                  onClick={() => {
                    void navigator.clipboard.writeText(lastPublicUrl);
                    toast.success('Public link copied');
                  }}
                >
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : null}
          </div>

          <DrawerFooter>
            <Button
              size="lg"
              className="w-full"
              disabled={processing}
              onClick={() => void handleRunExport()}
            >
              {deliveryMode === 'download' ? (
                <Download className="h-4 w-4" />
              ) : deliveryMode === 'email' ? (
                <Mail className="h-4 w-4" />
              ) : (
                <Link2 className="h-4 w-4" />
              )}
              {processing
                ? `Processing (${progress}%)...`
                : deliveryMode === 'download'
                  ? `Download ${fmt.toUpperCase()} (${filteredRows.length} rows)`
                  : deliveryMode === 'email'
                    ? `Email ${fmt.toUpperCase()} Attachment`
                    : 'Generate Public Share Link'}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
