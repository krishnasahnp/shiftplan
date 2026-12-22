'use client';
import * as React from 'react';
import Link from 'next/link';
import {
  format,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  subWeeks,
  subMonths,
} from 'date-fns';
import type { DateRange } from 'react-day-picker';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  PoundSterling,
  TrendingUp,
  CheckCircle2,
  Clock,
  Calendar,
  Download,
  Share2,
  Plus,
  Receipt,
  CalendarRange,
  ArrowUpRight,
  Lock,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { toast } from 'sonner';
import { db } from '@/lib/db/dexie';
import { enqueueOp } from '@/lib/sync/engine';
import { useClientSession } from '@/lib/auth/use-session';
import { formatHM, toDecimalHours } from '@/lib/time';
import { pickRate } from '@/lib/pay';
import { AppHeader } from '@/components/app/AppHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Calendar as RangeCalendar } from '@/components/ui/calendar';
import { SegmentedControl } from '@/components/forms/SegmentedControl';
import { MoneyField } from '@/components/forms/MoneyField';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from '@/components/ui/drawer';
import type { PayItem, PaymentRequest } from '@/lib/types';

export default function FinanceDashboardPage() {
  const { session } = useClientSession();
  const [period, setPeriod] = React.useState('month');
  const [customRange, setCustomRange] = React.useState<DateRange>(() => ({
    from: startOfWeek(new Date(), { weekStartsOn: 1 }),
    to: endOfWeek(new Date(), { weekStartsOn: 1 }),
  }));
  const [customOpen, setCustomOpen] = React.useState(false);

  // Transaction Detail Drawer
  const [selectedTx, setSelectedTx] = React.useState<PayItem | null>(null);

  // Payment Request Drawer (Team Member)
  const [reqOpen, setReqOpen] = React.useState(false);
  const [reqAmount, setReqAmount] = React.useState(100);
  const [reqNote, setReqNote] = React.useState('');

  const attendance = useLiveQuery(() => db.attendance.toArray(), []) ?? [];
  const workplaces = useLiveQuery(() => db.workplaces.toArray(), []) ?? [];
  const profiles = useLiveQuery(() => db.profiles.toArray(), []) ?? [];
  const payRates = useLiveQuery(() => db.pay_rates.toArray(), []) ?? [];
  const billingRates = useLiveQuery(() => db.billing_rates.toArray(), []) ?? [];
  const payItems = useLiveQuery(() => db.pay_items.toArray(), []) ?? [];
  const paymentRequests = useLiveQuery(() => db.payment_requests.toArray(), []) ?? [];

  if (!session) return null;

  const isSupervisor = session.role === 'supervisor';
  const isManager = session.role === 'workplace_manager';
  const isMember = session.role === 'team_member';
  const todayStr = format(new Date(), 'yyyy-MM-dd');

  const inRange = (dateStr: string) => {
    const d = dateStr.slice(0, 10);
    if (period === 'today') return d === todayStr;
    if (period === 'week') {
      const from = format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');
      const to = format(endOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');
      return d >= from && d <= to;
    }
    if (period === 'month') {
      const from = format(startOfMonth(new Date()), 'yyyy-MM-dd');
      const to = format(endOfMonth(new Date()), 'yyyy-MM-dd');
      return d >= from && d <= to;
    }
    if (period === 'custom' && customRange.from) {
      const from = format(customRange.from, 'yyyy-MM-dd');
      const to = format(customRange.to ?? customRange.from, 'yyyy-MM-dd');
      return d >= from && d <= to;
    }
    return true;
  };

  const scopedAtt = attendance.filter((a) => {
    if (!inRange(a.check_in_at)) return false;
    if (isMember) return a.user_id === session.userId;
    return true;
  });

  const totalMinutes = scopedAtt.reduce((acc, a) => acc + (a.worked_minutes ?? 120), 0);

  // Financials
  let labourTotal = 0;
  let billableTotal = 0;
  for (const a of scopedAtt) {
    const hrs = (a.worked_minutes ?? 120) / 60;
    const d = a.check_in_at.slice(0, 10);
    if (isSupervisor || (isMember && a.user_id === session.userId)) {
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
      labourTotal += hrs * pr.hourly;
    }
    if (isSupervisor) {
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
      billableTotal += hrs * br.hourly;
    }
  }
  const marginTotal = billableTotal - labourTotal;

  // Pay items scoped by role
  const scopedPayItems = isSupervisor
    ? payItems
    : isMember
      ? payItems.filter((i) => i.user_id === session.userId)
      : [];

  const paidSum = scopedPayItems
    .filter((i) => i.status === 'paid')
    .reduce((s, i) => s + i.net, 0);
  const scheduledSum = scopedPayItems
    .filter((i) => i.status === 'scheduled')
    .reduce((s, i) => s + i.net, 0);
  const unpaidSum = scopedPayItems
    .filter((i) => i.status === 'unpaid')
    .reduce((s, i) => s + i.net, 0);

  // Chart data by workplace
  const chartData = workplaces.map((w) => {
    const wpAtt = scopedAtt.filter((a) => a.workplace_id === w.id);
    const mins = wpAtt.reduce((acc, a) => acc + (a.worked_minutes ?? 120), 0);
    const hrs = toDecimalHours(mins);
    const cost = wpAtt.reduce((acc, a) => {
      const pr = pickRate(
        payRates
          .filter((r) => r.user_id === a.user_id)
          .map((r) => ({
            workplaceId: r.workplace_id,
            hourly: r.hourly_rate,
            from: r.effective_from,
            to: r.effective_to,
          })),
        w.id,
        a.check_in_at.slice(0, 10),
      );
      return acc + ((a.worked_minutes ?? 120) / 60) * pr.hourly;
    }, 0);
    const bill = wpAtt.reduce((acc, a) => {
      const br = pickRate(
        billingRates
          .filter((r) => r.workplace_id === w.id)
          .map((r) => ({
            workplaceId: r.workplace_id,
            hourly: r.hourly_rate,
            from: r.effective_from,
            to: r.effective_to,
          })),
        w.id,
        a.check_in_at.slice(0, 10),
      );
      return acc + ((a.worked_minutes ?? 120) / 60) * br.hourly;
    }, 0);

    return {
      name: w.name.split(' ')[0],
      hours: hrs,
      cost: Math.round(cost * 100) / 100,
      billable: Math.round(bill * 100) / 100,
    };
  });

  const buildInvoiceText = (tx?: PayItem) => {
    if (tx) {
      const m = profiles.find((p) => p.id === tx.user_id);
      return [
        `SHIFTPILOT PAY STATEMENT / INVOICE`,
        `Statement ID: ${tx.id}`,
        `Member: ${m?.full_name ?? session.fullName}`,
        `Worked: ${formatHM(tx.minutes_worked)} (${toDecimalHours(tx.minutes_worked).toFixed(2)}h)`,
        `Gross: £${tx.gross.toFixed(2)}`,
        `Adjustment: £${tx.adjustment.toFixed(2)} ${tx.adjustment_reason ? `(${tx.adjustment_reason})` : ''}`,
        `Net Payable: £${tx.net.toFixed(2)}`,
        `Status: ${tx.status.toUpperCase()}`,
        tx.pay_date ? `Scheduled Date: ${tx.pay_date}` : '',
        tx.payment_method ? `Method: ${tx.payment_method}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    }

    return [
      `SHIFTPILOT FINANCE SUMMARY (${period.toUpperCase()})`,
      `Generated: ${new Date().toLocaleString('en-GB')}`,
      `Total Hours: ${formatHM(totalMinutes)} (${toDecimalHours(totalMinutes).toFixed(2)}h)`,
      ...(isSupervisor
        ? [
            `Billable Revenue: £${billableTotal.toFixed(2)}`,
            `Labour Cost: £${labourTotal.toFixed(2)}`,
            `Net Margin: £${marginTotal.toFixed(2)}`,
          ]
        : isMember
          ? [`Total Earned: £${labourTotal.toFixed(2)}`, `Paid: £${paidSum.toFixed(2)}`]
          : [`Hours-only client statement (no pay rates included)`]),
    ].join('\n');
  };

  const downloadInvoice = (tx?: PayItem) => {
    const content = buildInvoiceText(tx);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = tx ? `shiftpilot-statement-${tx.id.slice(0, 8)}.txt` : `shiftpilot-finance-${period}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Invoice / statement downloaded');
  };

  const shareInvoice = async (tx?: PayItem) => {
    const text = buildInvoiceText(tx);
    if (navigator.share) {
      try {
        await navigator.share({ title: 'ShiftPilot Finance Statement', text });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await navigator.clipboard.writeText(text);
    toast.success('Statement copied to clipboard');
  };

  const handleSubmitRequest = async () => {
    if (reqAmount <= 0) {
      toast.error('Enter a valid amount');
      return;
    }
    const reqPayload = {
      id: crypto.randomUUID(),
      org_id: session.orgId,
      user_id: session.userId,
      amount: reqAmount,
      note: reqNote.trim() || 'Payment request for completed shifts',
      status: 'pending' as const,
      created_at: new Date().toISOString(),
    };
    await db.payment_requests.put(reqPayload);
    void enqueueOp('payment_request.upsert', reqPayload);
    setReqOpen(false);
    setReqNote('');
    toast.success('Payment request sent to supervisor');
  };

  const updateRequestStatus = async (req: PaymentRequest, status: PaymentRequest['status']) => {
    await db.payment_requests.update(req.id, { status });
    void enqueueOp('payment_request.upsert', { ...req, status });
    toast.success(`Request marked as ${status}`);
  };

  const visibleRequests = isSupervisor
    ? paymentRequests
    : isMember
      ? paymentRequests.filter((r) => r.user_id === session.userId)
      : [];

  return (
    <div className="space-y-3 pb-4">
      <AppHeader
        title="Finance"
        subtitle={
          isSupervisor
            ? 'Revenue, Payroll & Invoices'
            : isManager
              ? 'Site Hours & Statements'
              : 'Earnings, Payouts & Requests'
        }
        backHref="/more"
        rightSlot={
          <Button size="sm" variant="soft" onClick={() => void shareInvoice()}>
            <Share2 className="h-4 w-4" />
            Share
          </Button>
        }
      />

      <div className="space-y-3 px-3.5">
        {/* Period Filter */}
        <div className="space-y-1.5">
          <SegmentedControl
            value={period}
            onChange={(val) => {
              setPeriod(val);
              if (val === 'custom') setCustomOpen(true);
            }}
            options={[
              { value: 'today', label: 'Today' },
              { value: 'week', label: 'Week' },
              { value: 'month', label: 'Month' },
              { value: 'custom', label: 'Custom' },
            ]}
          />
          {period === 'custom' && customRange.from ? (
            <button
              type="button"
              onClick={() => setCustomOpen(true)}
              className="flex w-full items-center justify-between rounded-xl bg-primary-soft px-3 py-1.5 text-xs font-bold text-primary cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <CalendarRange className="h-3.5 w-3.5" />
                {format(customRange.from, 'd MMM yyyy')} –{' '}
                {format(customRange.to ?? customRange.from, 'd MMM yyyy')}
              </span>
              <span className="underline">Change</span>
            </button>
          ) : null}
        </div>

        {/* Status Cards */}
        {isManager ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2 rounded-2xl bg-muted px-3 py-2 text-xs font-semibold text-muted-foreground">
              <Lock className="h-4 w-4 shrink-0" />
              <span>Hours-only finance view (member pay rates protected by RLS)</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Link href="/more/reports" className="block">
                <Card className="rounded-2xl h-full active:scale-[0.98] transition-transform">
                  <CardContent className="p-3.5">
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">Total Hours</p>
                    <p className="text-2xl font-bold tabular-nums">{formatHM(totalMinutes)}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {toDecimalHours(totalMinutes).toFixed(2)} decimal hrs
                    </p>
                  </CardContent>
                </Card>
              </Link>
              <Link href="/roster" className="block">
                <Card className="rounded-2xl h-full active:scale-[0.98] transition-transform">
                  <CardContent className="p-3.5">
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">Entries</p>
                    <p className="text-2xl font-bold tabular-nums">{scopedAtt.length}</p>
                    <p className="text-[11px] text-muted-foreground">Verified shifts</p>
                  </CardContent>
                </Card>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {isSupervisor ? (
              <>
                <Link href="/more/reports" className="block">
                  <Card className="rounded-2xl h-full bg-gradient-to-br from-[#04142e] to-[#004aad] text-white border-0 active:scale-[0.98] transition-transform">
                    <CardContent className="p-3.5">
                      <div className="flex items-center justify-between text-white/75">
                        <span className="text-[10px] font-bold uppercase">Billable</span>
                        <ArrowUpRight className="h-4 w-4" />
                      </div>
                      <p className="mt-1 text-2xl font-bold tabular-nums">£{billableTotal.toFixed(2)}</p>
                      <p className="text-[10px] text-white/75">{formatHM(totalMinutes)} billed</p>
                    </CardContent>
                  </Card>
                </Link>

                <Link href="/more/payroll" className="block">
                  <Card className="rounded-2xl h-full border-emerald-500/30 bg-emerald-500/10 active:scale-[0.98] transition-transform">
                    <CardContent className="p-3.5">
                      <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400">
                        <span className="text-[10px] font-bold uppercase">Net Margin</span>
                        <TrendingUp className="h-4 w-4" />
                      </div>
                      <p className="mt-1 text-2xl font-bold text-emerald-600 tabular-nums">
                        £{marginTotal.toFixed(2)}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        Cost £{labourTotal.toFixed(2)}
                      </p>
                    </CardContent>
                  </Card>
                </Link>
              </>
            ) : (
              <Link href="/more/earnings" className="col-span-2 block">
                <Card className="rounded-2xl bg-gradient-to-br from-[#04142e] to-[#004aad] text-white border-0 active:scale-[0.98] transition-transform">
                  <CardContent className="p-4 flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-white/75">
                        Earned This Period
                      </p>
                      <p className="text-3xl font-bold tabular-nums">£{labourTotal.toFixed(2)}</p>
                      <p className="text-xs text-white/80">{formatHM(totalMinutes)} worked</p>
                    </div>
                    <PoundSterling className="h-9 w-9 text-white/70" />
                  </CardContent>
                </Card>
              </Link>
            )}

            <Link href={isSupervisor ? '/more/payroll' : '/more/earnings'} className="block">
              <Card className="rounded-2xl h-full active:scale-[0.98] transition-transform">
                <CardContent className="p-3">
                  <div className="flex items-center justify-between text-emerald-600">
                    <span className="text-[10px] font-bold uppercase">Paid</span>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </div>
                  <p className="mt-0.5 text-lg font-bold tabular-nums">£{paidSum.toFixed(2)}</p>
                </CardContent>
              </Card>
            </Link>

            <Link href={isSupervisor ? '/more/payroll' : '/more/earnings'} className="block">
              <Card className="rounded-2xl h-full active:scale-[0.98] transition-transform">
                <CardContent className="p-3">
                  <div className="flex items-center justify-between text-amber-600">
                    <span className="text-[10px] font-bold uppercase">Scheduled / Due</span>
                    <Clock className="h-3.5 w-3.5" />
                  </div>
                  <p className="mt-0.5 text-lg font-bold tabular-nums">
                    £{(scheduledSum + unpaidSum).toFixed(2)}
                  </p>
                </CardContent>
              </Card>
            </Link>
          </div>
        )}

        {/* Quick Actions: Download / Share / Request Payment */}
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={() => downloadInvoice()}>
            <Download className="h-4 w-4" />
            Download Invoice
          </Button>
          {isMember ? (
            <Button className="flex-1" onClick={() => setReqOpen(true)}>
              <Plus className="h-4 w-4" />
              Request Payment
            </Button>
          ) : (
            <Button className="flex-1" onClick={() => void shareInvoice()}>
              <Share2 className="h-4 w-4" />
              Share Report
            </Button>
          )}
        </div>

        {/* Earnings / Hours Chart */}
        {chartData.length > 0 ? (
          <Card className="rounded-2xl">
            <CardContent className="p-3.5">
              <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                {isSupervisor
                  ? 'Billable vs Labour Cost (£)'
                  : isMember
                    ? 'Earnings by Site (£)'
                    : 'Hours by Site'}
              </h2>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" opacity={0.5} vertical={false} />
                    <XAxis
                      dataKey="name"
                      fontSize={10}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: 'var(--muted-foreground)' }}
                    />
                    <YAxis
                      fontSize={10}
                      tickLine={false}
                      axisLine={false}
                      width={30}
                      tick={{ fill: 'var(--muted-foreground)' }}
                    />
                    <Tooltip
                      cursor={{ fill: 'var(--primary-soft)', opacity: 0.35 }}
                      contentStyle={{
                        backgroundColor: 'var(--card)',
                        borderColor: 'var(--border)',
                        borderRadius: '14px',
                        color: 'var(--foreground)',
                        fontSize: '12px',
                      }}
                      labelStyle={{ color: 'var(--foreground)', fontWeight: 700 }}
                    />
                    {isSupervisor ? (
                      <>
                        <Bar dataKey="billable" name="Billable £" fill="var(--primary)" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="cost" name="Labour £" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                      </>
                    ) : isMember ? (
                      <Bar dataKey="cost" name="Earned £" fill="var(--primary)" radius={[6, 6, 0, 0]} />
                    ) : (
                      <Bar dataKey="hours" name="Hours" fill="var(--primary)" radius={[6, 6, 0, 0]} />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {/* Payment Requests (Member & Supervisor) */}
        {visibleRequests.length > 0 ? (
          <Card className="rounded-2xl">
            <CardContent className="p-3.5 space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Payment Requests ({visibleRequests.length})
              </h2>
              {visibleRequests.map((r) => {
                const m = profiles.find((p) => p.id === r.user_id);
                return (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border p-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold truncate">
                        {isSupervisor ? `${m?.full_name ?? 'Member'} · ` : ''}£{r.amount.toFixed(2)}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">{r.note}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge
                        variant={
                          r.status === 'paid'
                            ? 'success'
                            : r.status === 'approved'
                              ? 'soft'
                              : 'warning'
                        }
                      >
                        {r.status}
                      </Badge>
                      {isSupervisor && r.status === 'pending' ? (
                        <Button
                          size="sm"
                          variant="soft"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => void updateRequestStatus(r, 'paid')}
                        >
                          Mark Paid
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        ) : null}

        {/* Recent Payments & Transactions */}
        {!isManager ? (
          <div className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground px-0.5">
              Recent Payments &amp; Transactions ({scopedPayItems.length})
            </h2>
            {scopedPayItems.length === 0 ? (
              <Card className="rounded-2xl">
                <CardContent className="p-4 text-center text-xs text-muted-foreground">
                  No pay transactions recorded yet.
                </CardContent>
              </Card>
            ) : (
              scopedPayItems.map((tx) => {
                const m = profiles.find((p) => p.id === tx.user_id);
                return (
                  <Card
                    key={tx.id}
                    onClick={() => setSelectedTx(tx)}
                    className="rounded-2xl cursor-pointer active:scale-[0.99] transition-transform"
                  >
                    <CardContent className="flex items-center justify-between p-3.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                          <Receipt className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold">
                            {isSupervisor ? m?.full_name ?? 'Member' : 'Pay Statement'}
                          </p>
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            {formatHM(tx.minutes_worked)} · {tx.payment_method ?? 'Bank transfer'}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-base font-bold text-primary tabular-nums">
                          £{tx.net.toFixed(2)}
                        </p>
                        <Badge
                          variant={
                            tx.status === 'paid'
                              ? 'success'
                              : tx.status === 'scheduled'
                                ? 'soft'
                                : 'warning'
                          }
                          className="text-[10px]"
                        >
                          {tx.status}
                        </Badge>
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        ) : null}
      </div>

      {/* Transaction & Invoice Detail Bottom Sheet */}
      <Drawer open={Boolean(selectedTx)} onOpenChange={(o) => !o && setSelectedTx(null)}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Transaction &amp; Invoice Details</DrawerTitle>
            <DrawerDescription>
              {selectedTx
                ? profiles.find((p) => p.id === selectedTx.user_id)?.full_name ?? 'Statement'
                : ''}
            </DrawerDescription>
          </DrawerHeader>

          {selectedTx ? (
            <div className="space-y-3 py-2 text-sm">
              <div className="rounded-2xl bg-primary-soft p-4 flex items-center justify-between">
                <span className="font-bold text-primary">Net Amount</span>
                <span className="text-2xl font-bold text-primary tabular-nums">
                  £{selectedTx.net.toFixed(2)}
                </span>
              </div>

              <div className="rounded-2xl border border-border p-3.5 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Status</span>
                  <span className="font-bold uppercase">{selectedTx.status}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Hours Worked</span>
                  <span className="font-bold tabular-nums">{formatHM(selectedTx.minutes_worked)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Gross Pay</span>
                  <span className="font-bold tabular-nums">£{selectedTx.gross.toFixed(2)}</span>
                </div>
                {selectedTx.adjustment !== 0 ? (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Adjustment ({selectedTx.adjustment_reason})
                    </span>
                    <span className="font-bold tabular-nums">
                      £{selectedTx.adjustment.toFixed(2)}
                    </span>
                  </div>
                ) : null}
                {selectedTx.pay_date ? (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Scheduled Pay Date</span>
                    <span className="font-bold tabular-nums flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" /> {selectedTx.pay_date}
                    </span>
                  </div>
                ) : null}
              </div>

              {selectedTx.breakdown.length > 0 ? (
                <div className="space-y-1.5">
                  <Label>Workplace Breakdown</Label>
                  {selectedTx.breakdown.map((b, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-xl bg-muted/60 px-3 py-2 text-xs"
                    >
                      <span className="font-semibold">
                        {b.workplaceName ?? 'Site'} ({formatHM(b.minutes)} @ £{b.rate}/h)
                      </span>
                      <span className="font-bold tabular-nums">£{b.amount.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          <DrawerFooter className="flex-row gap-2">
            <Button
              variant="outline"
              size="lg"
              className="flex-1"
              onClick={() => selectedTx && downloadInvoice(selectedTx)}
            >
              <Download className="h-4 w-4" />
              Download
            </Button>
            <Button
              size="lg"
              className="flex-1"
              onClick={() => selectedTx && void shareInvoice(selectedTx)}
            >
              <Share2 className="h-4 w-4" />
              Share Invoice
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Request Payment Bottom Sheet (Team Member) */}
      <Drawer open={reqOpen} onOpenChange={setReqOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Request Payment</DrawerTitle>
            <DrawerDescription>
              Submit a payout or advance request to your supervisor.
            </DrawerDescription>
          </DrawerHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Amount (£)</Label>
              <MoneyField value={reqAmount} onChange={setReqAmount} />
            </div>
            <div className="space-y-1.5">
              <Label>Note / Reference</Label>
              <Input
                value={reqNote}
                onChange={(e) => setReqNote(e.target.value)}
                placeholder="e.g. Completed Canary Wharf shifts"
              />
            </div>
          </div>

          <DrawerFooter>
            <Button size="lg" className="w-full" onClick={handleSubmitRequest}>
              Submit Payment Request
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Custom Date Range Bottom Sheet */}
      <Drawer open={customOpen} onOpenChange={setCustomOpen}>
        <DrawerContent className="h-auto max-h-[55dvh]">
          <DrawerHeader>
            <DrawerTitle>Select Custom Date Range</DrawerTitle>
            <DrawerDescription>
              Filter finance totals, charts, and statements by any date range.
            </DrawerDescription>
          </DrawerHeader>

          <div className="mb-3 flex flex-wrap gap-2">
            {[
              {
                label: 'This week',
                range: {
                  from: startOfWeek(new Date(), { weekStartsOn: 1 }),
                  to: endOfWeek(new Date(), { weekStartsOn: 1 }),
                },
              },
              {
                label: 'Last week',
                range: {
                  from: startOfWeek(subWeeks(new Date(), 1), { weekStartsOn: 1 }),
                  to: endOfWeek(subWeeks(new Date(), 1), { weekStartsOn: 1 }),
                },
              },
              {
                label: 'This month',
                range: {
                  from: startOfMonth(new Date()),
                  to: endOfMonth(new Date()),
                },
              },
              {
                label: 'Last month',
                range: {
                  from: startOfMonth(subMonths(new Date(), 1)),
                  to: endOfMonth(subMonths(new Date(), 1)),
                },
              },
            ].map((preset) => (
              <Button
                key={preset.label}
                type="button"
                variant="soft"
                size="sm"
                onClick={() => {
                  setCustomRange(preset.range);
                  setCustomOpen(false);
                }}
              >
                {preset.label}
              </Button>
            ))}
          </div>

          <div className="flex justify-center">
            <RangeCalendar
              mode="range"
              selected={customRange}
              onSelect={(r) => {
                if (r) setCustomRange(r);
              }}
            />
          </div>

          <DrawerFooter>
            <Button size="lg" className="w-full" onClick={() => setCustomOpen(false)}>
              Apply Range
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
