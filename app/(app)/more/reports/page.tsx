'use client';
import * as React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Download, Mail, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/db/dexie';
import { useClientSession } from '@/lib/auth/use-session';
import { formatHM, toDecimalHours } from '@/lib/time';
import { pickRate } from '@/lib/pay';
import { AppHeader } from '@/components/app/AppHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SelectField } from '@/components/forms/SelectField';
import { SegmentedControl, SwitchRow } from '@/components/forms/SegmentedControl';
import { ReportExportPanel } from '@/components/features/reports/ReportExportPanel';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerFooter,
} from '@/components/ui/drawer';

export default function ReportsPage() {
  const { session } = useClientSession();
  const isSupervisor = session?.role === 'supervisor';

  const [workplaceId, setWorkplaceId] = React.useState('all');
  const [reportType, setReportType] = React.useState('weekly');
  const [fmt, setFmt] = React.useState<'pdf' | 'xlsx' | 'csv'>('pdf');
  const [includeMoney, setIncludeMoney] = React.useState(false);
  const [emailOpen, setEmailOpen] = React.useState(false);
  const [recipientEmail, setRecipientEmail] = React.useState('');
  const [exporting, setExporting] = React.useState(false);

  const workplaces = useLiveQuery(() => db.workplaces.toArray(), []) ?? [];
  const profiles = useLiveQuery(() => db.profiles.toArray(), []) ?? [];
  const attendance = useLiveQuery(() => db.attendance.toArray(), []) ?? [];
  const payRates = useLiveQuery(() => db.pay_rates.toArray(), []) ?? [];
  const billingRates = useLiveQuery(() => db.billing_rates.toArray(), []) ?? [];

  if (!session) return null;

  const rows = attendance
    .filter((a) => workplaceId === 'all' || a.workplace_id === workplaceId)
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
        ...(isSupervisor && includeMoney
          ? {
              payRate: pr.hourly,
              labourCost: Math.round((mins / 60) * pr.hourly * 100) / 100,
              billingRate: br.hourly,
              billableAmount: Math.round((mins / 60) * br.hourly * 100) / 100,
            }
          : {}),
      };
    });

  const handleDownload = async () => {
    setExporting(true);
    try {
      const res = await fetch(`/api/reports/${reportType}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format: fmt,
          includeMoney: isSupervisor && includeMoney,
          rows,
        }),
      });
      if (!res.ok) {
        toast.error('Export failed');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `shiftpilot-${reportType}.${fmt}`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded ${fmt.toUpperCase()} report`);
    } finally {
      setExporting(false);
    }
  };

  const handleSendEmail = async () => {
    if (!recipientEmail.includes('@')) {
      toast.error('Enter a valid email address');
      return;
    }
    const res = await fetch('/api/reports/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipients: [recipientEmail.trim()],
        subject: `ShiftPilot ${reportType} Report`,
        includeMoney: false,
        allRecipientsAreSupervisors: false,
        rows,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || 'Could not send email');
      return;
    }
    setEmailOpen(false);
    toast.success(
      d.emailResult?.skipped
        ? 'Report generated (configure SMTP env vars to deliver emails)'
        : 'Report emailed successfully',
    );
  };

  const totalMins = rows.reduce((acc, r) => acc + r.workedMinutes, 0);

  return (
    <div>
      <AppHeader title="Reports" subtitle="Export & Email" backHref="/more" />

      <div className="space-y-4 p-4">
        <div className="space-y-1.5">
          <Label>Workplace</Label>
          <SelectField
            value={workplaceId}
            onChange={setWorkplaceId}
            options={[
              { value: 'all', label: 'All Workplaces' },
              ...workplaces.map((w) => ({ value: w.id, label: w.name })),
            ]}
          />
        </div>

        <SegmentedControl
          value={reportType}
          onChange={setReportType}
          options={[
            { value: 'daily', label: 'Daily' },
            { value: 'weekly', label: 'Weekly' },
            { value: 'monthly', label: 'Monthly' },
          ]}
        />

        <SegmentedControl
          value={fmt}
          onChange={(v) => setFmt(v as 'pdf' | 'xlsx' | 'csv')}
          options={[
            { value: 'pdf', label: 'PDF (.pdf)' },
            { value: 'xlsx', label: 'Excel (.xlsx)' },
            { value: 'csv', label: 'CSV (.csv)' },
          ]}
        />

        {isSupervisor ? (
          <SwitchRow
            label="Include money columns"
            description="Pay rate, labour cost, billing rate & billable (supervisor only)"
            checked={includeMoney}
            onCheckedChange={setIncludeMoney}
          />
        ) : (
          <div className="flex items-center gap-2 rounded-2xl bg-muted px-3.5 py-2.5 text-xs font-semibold text-muted-foreground">
            <Lock className="h-4 w-4" />
            <span>Hours-only report (rates hidden for non-supervisors)</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Button size="lg" disabled={exporting} onClick={handleDownload}>
            <Download className="h-4 w-4" />
            {exporting ? 'Building...' : `Export ${fmt.toUpperCase()}`}
          </Button>
          <Button variant="outline" size="lg" onClick={() => setEmailOpen(true)}>
            <Mail className="h-4 w-4" />
            Email Report
          </Button>
        </div>

        {/* Preview Table */}
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/50 text-left font-bold">
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-2 py-2.5">Member</th>
                  <th className="px-2 py-2.5 text-right">h:mm</th>
                  <th className="px-3 py-2.5 text-right">Dec</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, idx) => (
                  <tr key={idx} className="border-b border-border/60 last:border-0">
                    <td className="px-3 py-2 tabular-nums">{r.date}</td>
                    <td className="px-2 py-2 font-semibold">{r.memberName}</td>
                    <td className="px-2 py-2 text-right font-bold tabular-nums">
                      {formatHM(r.workedMinutes)}
                    </td>
                    <td className="px-3 py-2 text-right text-muted-foreground tabular-nums">
                      {toDecimalHours(r.workedMinutes).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border bg-muted/40 font-bold">
                  <td colSpan={2} className="px-3 py-2.5">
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

        <ReportExportPanel
          scope="all"
          scopeName="All Workplaces"
        />
      </div>

      <Drawer open={emailOpen} onOpenChange={setEmailOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Email Hours Report</DrawerTitle>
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
              Sends hours-only XLSX and CSV attachments via SMTP (no money columns).
            </p>
          </div>

          <DrawerFooter>
            <Button size="lg" className="w-full" onClick={handleSendEmail}>
              <Mail className="h-4 w-4" />
              Send Email
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
