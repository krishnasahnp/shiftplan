'use client';
import * as React from 'react';
import Link from 'next/link';
import { useLiveQuery } from 'dexie-react-hooks';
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
import {
  Clock,
  Users,
  AlertTriangle,
  PoundSterling,
  MapPin,
  ChevronRight,
  Flag,
  Megaphone,
  TrendingUp,
  CalendarRange,
  Bell,
  CheckSquare,
  Activity,
  Camera,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { db } from '@/lib/db/dexie';
import { useClientSession } from '@/lib/auth/use-session';
import { formatHM, toDecimalHours } from '@/lib/time';
import { pickRate } from '@/lib/pay';
import { SyncChip } from '@/components/app/SyncChip';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Progress } from '@/components/ui/progress';
import { SegmentedControl } from '@/components/forms/SegmentedControl';
import { Calendar } from '@/components/ui/calendar';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from '@/components/ui/drawer';

export default function DashboardPage() {
  const { session } = useClientSession();
  const [period, setPeriod] = React.useState('today');
  const [customRange, setCustomRange] = React.useState<DateRange>(() => ({
    from: startOfWeek(new Date(), { weekStartsOn: 1 }),
    to: endOfWeek(new Date(), { weekStartsOn: 1 }),
  }));
  const [customOpen, setCustomOpen] = React.useState(false);

  const workplaces = useLiveQuery(() => db.workplaces.toArray(), []) ?? [];
  const profiles = useLiveQuery(() => db.profiles.toArray(), []) ?? [];
  const shifts = useLiveQuery(() => db.shifts.toArray(), []) ?? [];
  const attendance = useLiveQuery(() => db.attendance.toArray(), []) ?? [];
  const tasks = useLiveQuery(() => db.tasks.toArray(), []) ?? [];
  const payRates = useLiveQuery(() => db.pay_rates.toArray(), []) ?? [];
  const billingRates = useLiveQuery(() => db.billing_rates.toArray(), []) ?? [];
  const notifications = useLiveQuery(() => db.notifications.toArray(), []) ?? [];
  const outboxCount = useLiveQuery(() => db.outbox.count(), []) ?? 0;

  if (!session) return null;

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const isSupervisor = session.role === 'supervisor';
  const isManager = session.role === 'workplace_manager';
  const isMember = session.role === 'team_member';

  const onShiftNow = attendance.filter((a) => !a.check_out_at);
  const flaggedList = attendance.filter((a) => a.status === 'flagged');
  const flaggedCount = flaggedList.length;
  const lateList = attendance.filter(
    (a) => a.check_in_at.startsWith(todayStr) && a.late_minutes > 0,
  );
  const lateToday = lateList.length;
  const unreadNotifs = notifications
    .filter((n) => !n.read_at)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const pendingTasksCount = tasks.filter((t) => t.status !== 'done').length;

  const scopedAttendance = attendance.filter((a) => {
    const d = a.check_in_at.slice(0, 10);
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
  });

  const totalMinutes = scopedAttendance.reduce(
    (acc, a) => acc + (a.worked_minutes ?? 120),
    0,
  );

  // Supervisor-only financials
  let labourCost = 0;
  let billableTotal = 0;
  if (isSupervisor) {
    for (const a of scopedAttendance) {
      const hrs = (a.worked_minutes ?? 120) / 60;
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
      labourCost += hrs * pr.hourly;
      billableTotal += hrs * br.hourly;
    }
  }
  const margin = billableTotal - labourCost;

  const chartData = workplaces.map((w) => {
    const mins = attendance
      .filter((a) => a.workplace_id === w.id)
      .reduce((acc, a) => acc + (a.worked_minutes ?? 120), 0);
    return {
      name: w.name.split(' ')[0],
      hours: toDecimalHours(mins),
    };
  });

  // TEAM MEMBER HOME
  if (isMember) {
    const myNextShift = shifts
      .filter((s) => s.user_id === session.userId && s.shift_date >= todayStr)
      .sort((a, b) => a.start_at.localeCompare(b.start_at))[0];
    const nextWp = workplaces.find((w) => w.id === myNextShift?.workplace_id);
    const myOpen = attendance.find(
      (a) => a.user_id === session.userId && !a.check_out_at,
    );
    const myWorkedMin = attendance
      .filter((a) => a.user_id === session.userId)
      .reduce((acc, a) => acc + (a.worked_minutes ?? 0), 0);
    const myTasks = tasks.filter(
      (t) => t.assignee_id === session.userId && t.status !== 'done',
    );
    const myProfile = profiles.find((p) => p.id === session.userId);
    const targetMin = (myProfile?.hours_per_week ?? 40) * 60;
    const pct = Math.min(100, Math.round((myWorkedMin / targetMin) * 100));

    return (
      <div className="space-y-4">
        <div className="bg-gradient-to-br from-[#004aad] to-[#2a6fdb] px-5 pb-6 pt-6 text-white rounded-b-[28px] safe-top">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-white/75">
                {format(new Date(), 'EEEE, d MMM yyyy')}
              </p>
              <h1 className="text-2xl font-bold tracking-tight">
                Hi, {session.fullName.split(' ')[0]}
              </h1>
            </div>
            <SyncChip />
          </div>

          <Card className="mt-5 border-0 bg-white/15 text-white backdrop-blur-md">
            <CardContent className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-white/75">
                  {myOpen ? 'Currently On Shift' : 'Next Shift'}
                </p>
                <p className="text-lg font-bold">
                  {nextWp?.name ?? 'Canary Wharf Tower'}
                </p>
                <p className="text-xs text-white/85 tabular-nums">
                  {myNextShift
                    ? `${myNextShift.shift_date} · ${myNextShift.start_at.slice(11, 16)}–${myNextShift.end_at.slice(11, 16)}`
                    : 'No shift scheduled today'}
                </p>
              </div>
              <Button asChild variant="secondary" className="shrink-0 font-bold">
                <Link href="/checkin">
                  <MapPin className="h-4 w-4 text-primary" />
                  {myOpen ? 'Check Out' : 'Check In'}
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4 px-4">
          <Link href="/more/earnings" className="block">
            <Card>
              <CardContent className="p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">This Week&apos;s Hours</span>
                  <span className="text-sm font-bold text-primary tabular-nums">
                    {formatHM(myWorkedMin)} / {myProfile?.hours_per_week ?? 40}h
                  </span>
                </div>
                <Progress value={pct} />
                <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
                  <span>{pct}% of weekly target</span>
                  <span className="font-bold text-primary">View payslips →</span>
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link href="/more/finance" className="block">
            <Card className="rounded-2xl border-primary/25 bg-primary-soft/25">
              <CardContent className="flex items-center justify-between p-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary text-white">
                    <PoundSterling className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold">Finance &amp; Payouts</p>
                    <p className="text-xs text-muted-foreground">
                      Earnings chart, request payment &amp; statements
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 text-primary" />
              </CardContent>
            </Card>
          </Link>

          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-base font-bold">Today&apos;s Tasks ({myTasks.length})</h2>
              <Link href="/roster" className="text-xs font-bold text-primary">
                Open Kanban
              </Link>
            </div>
            {myTasks.map((t) => (
              <Link key={t.id} href="/roster" className="block">
                <Card className="active:scale-[0.99] transition-transform">
                  <CardContent className="flex items-center justify-between p-3.5">
                    <span className="text-sm font-semibold">{t.title}</span>
                    <Badge variant="soft">{t.status.replace('_', ' ')}</Badge>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // SUPERVISOR & WORKPLACE MANAGER DASHBOARD
  return (
    <div className="space-y-2.5 pb-2">
      {/* Futuristic Compact Command Hero */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#04142e] via-[#004aad] to-[#1a75ff] px-3.5 pb-4 pt-4 text-white rounded-b-[24px] safe-top">
        <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-cyan-400/20 blur-2xl" />
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <p className="text-[10px] font-bold uppercase tracking-widest text-cyan-200">
                Live Telemetry · {format(new Date(), 'EEE d MMM')}
              </p>
            </div>
            <h1 className="text-xl font-bold tracking-tight">
              {isManager ? 'Site Command' : 'Operations Command'}
            </h1>
          </div>
          <SyncChip />
        </div>

        <div className="relative z-10 mt-3 space-y-1.5">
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
            className="bg-white/12 text-white/85"
          />
          {period === 'custom' && customRange.from ? (
            <button
              type="button"
              onClick={() => setCustomOpen(true)}
              className="flex w-full items-center justify-between rounded-xl bg-white/15 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur-sm cursor-pointer"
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
      </div>

      <div className="space-y-2.5 px-3">
        {/* Compact 3-col Telemetry Strip */}
        <div className="grid grid-cols-3 gap-2">
          <Link href="/teams" className="rounded-2xl border border-border/80 bg-card p-2.5 active:scale-[0.98] transition-transform">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase text-muted-foreground">
              <span>On Shift</span>
              <Users className="h-3.5 w-3.5 text-emerald-500" />
            </div>
            <p className="mt-0.5 text-lg font-bold tabular-nums">{onShiftNow.length}</p>
            <p className="text-[10px] text-emerald-600 font-semibold">Active now</p>
          </Link>

          <Link href="/roster" className="rounded-2xl border border-border/80 bg-card p-2.5 active:scale-[0.98] transition-transform">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase text-muted-foreground">
              <span>Late</span>
              <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
            </div>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-amber-600">{lateToday}</p>
            <p className="text-[10px] text-muted-foreground">Today</p>
          </Link>

          <Link href="/more/review" className="rounded-2xl border border-border/80 bg-card p-2.5 active:scale-[0.98] transition-transform">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase text-muted-foreground">
              <span>Flagged</span>
              <Flag className="h-3.5 w-3.5 text-danger" />
            </div>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-danger">{flaggedCount}</p>
            <p className="text-[10px] text-muted-foreground">To review</p>
          </Link>
        </div>

        {/* Hours & Financial KPIs */}
        <div className="grid grid-cols-2 gap-2">
          <Link href="/more/reports" className="block">
            <Card className="rounded-2xl h-full active:scale-[0.98] transition-transform">
              <CardContent className="p-3">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span className="text-[10px] font-bold uppercase tracking-wider">Hours</span>
                  <Clock className="h-3.5 w-3.5 text-primary" />
                </div>
                <p className="mt-0.5 text-xl font-bold tabular-nums">{formatHM(totalMinutes)}</p>
                <p className="text-[10px] text-muted-foreground tabular-nums">
                  {toDecimalHours(totalMinutes).toFixed(2)} dec · {pendingTasksCount} open tasks
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/notifications" className="block">
            <Card className="rounded-2xl h-full active:scale-[0.98] transition-transform">
              <CardContent className="p-3">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span className="text-[10px] font-bold uppercase tracking-wider">Alerts</span>
                  <Bell className="h-3.5 w-3.5 text-primary" />
                </div>
                <p className="mt-0.5 text-xl font-bold tabular-nums">{unreadNotifs.length}</p>
                <p className="text-[10px] text-muted-foreground">
                  {outboxCount > 0 ? `${outboxCount} queued sync` : 'All synced'}
                </p>
              </CardContent>
            </Card>
          </Link>

          {isSupervisor ? (
            <>
              <Link href="/more/payroll" className="block">
                <Card className="rounded-2xl h-full border-primary/20 bg-primary-soft/20 active:scale-[0.98] transition-transform">
                  <CardContent className="p-3">
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span className="text-[10px] font-bold uppercase tracking-wider">Labour Cost</span>
                      <PoundSterling className="h-3.5 w-3.5 text-primary" />
                    </div>
                    <p className="mt-0.5 text-xl font-bold tabular-nums">£{labourCost.toFixed(2)}</p>
                    <p className="text-[10px] text-muted-foreground">Payable to staff</p>
                  </CardContent>
                </Card>
              </Link>

              <Link href="/more/finance" className="block">
                <Card className="rounded-2xl h-full border-emerald-500/25 bg-emerald-500/5 active:scale-[0.98] transition-transform">
                  <CardContent className="p-3">
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span className="text-[10px] font-bold uppercase tracking-wider">Est. Margin</span>
                      <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
                    </div>
                    <p className="mt-0.5 text-xl font-bold text-emerald-600 tabular-nums">
                      £{margin.toFixed(2)}
                    </p>
                    <p className="text-[10px] text-muted-foreground tabular-nums">
                      Billable £{billableTotal.toFixed(2)}
                    </p>
                  </CardContent>
                </Card>
              </Link>
            </>
          ) : null}
        </div>

        {/* Finance Dashboard Shortcut Card */}
        <Link href="/more/finance" className="block">
          <Card className="rounded-2xl border-primary/25 bg-gradient-to-r from-primary-soft/50 to-card">
            <CardContent className="flex items-center justify-between p-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary text-white shadow-xs">
                  <PoundSterling className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold">Finance Dashboard</p>
                  <p className="text-[11px] text-muted-foreground">
                    {isSupervisor
                      ? 'Revenue, margin, invoices & payment requests'
                      : 'Site hours chart & client statements'}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 text-primary shrink-0" />
            </CardContent>
          </Card>
        </Link>

        {/* All Alerts & Action Feed */}
        <Card className="rounded-2xl">
          <CardContent className="p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Activity className="h-4 w-4 text-primary" />
                <h2 className="text-xs font-bold uppercase tracking-wider">
                  All Alerts &amp; Signals
                </h2>
              </div>
              <Link href="/notifications" className="text-[11px] font-bold text-primary">
                Inbox →
              </Link>
            </div>

            {flaggedList.length === 0 && lateList.length === 0 && unreadNotifs.length === 0 ? (
              <p className="py-2 text-xs text-muted-foreground">
                No active alerts — all sites operating normally.
              </p>
            ) : (
              <div className="space-y-1.5">
                {isSupervisor &&
                  flaggedList.map((a) => {
                    const member = profiles.find((p) => p.id === a.user_id);
                    const wp = workplaces.find((w) => w.id === a.workplace_id);
                    return (
                      <Link
                        key={`flag-${a.id}`}
                        href="/more/review"
                        className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Camera className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                          <span className="truncate font-semibold">
                            {member?.full_name ?? 'Member'} · {a.flag_reason || 'Flagged'} ({wp?.name})
                          </span>
                        </div>
                        <ChevronRight className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                      </Link>
                    );
                  })}

                {lateList.map((a) => {
                  const member = profiles.find((p) => p.id === a.user_id);
                  const wp = workplaces.find((w) => w.id === a.workplace_id);
                  return (
                    <Link
                      key={`late-${a.id}`}
                      href={`/teams/view?id=${a.user_id}`}
                      className="flex items-center justify-between rounded-xl border border-border bg-muted/50 px-2.5 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                        <span className="truncate font-semibold">
                          {member?.full_name ?? 'Member'} +{a.late_minutes}m late at {wp?.name}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-muted-foreground tabular-nums">
                        {a.check_in_at.slice(11, 16)}
                      </span>
                    </Link>
                  );
                })}

                {unreadNotifs.map((n) => (
                  <Link
                    key={`notif-${n.id}`}
                    href="/notifications"
                    className={`flex items-center justify-between rounded-xl border px-2.5 py-2 text-xs ${
                      n.priority === 'urgent'
                        ? 'border-danger/40 bg-red-500/10'
                        : 'border-primary/25 bg-primary-soft/40'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Bell
                        className={`h-3.5 w-3.5 shrink-0 ${
                          n.priority === 'urgent' ? 'text-danger' : 'text-primary'
                        }`}
                      />
                      <span className="truncate font-semibold">{n.title}</span>
                    </div>
                    <Badge variant={n.priority === 'urgent' ? 'danger' : 'soft'} className="text-[10px]">
                      {n.priority}
                    </Badge>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {isManager ? (
          <Button asChild size="default" className="w-full">
            <Link href="/notifications">
              <Megaphone className="h-4 w-4" />
              Send Urgent Site Notice
            </Link>
          </Button>
        ) : null}

        {/* Live Now Strip */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Live On Site ({onShiftNow.length})
            </h2>
            <Link href="/roster" className="text-[11px] font-bold text-primary flex items-center gap-1">
              <CheckSquare className="h-3 w-3" /> {pendingTasksCount} tasks
            </Link>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
            {onShiftNow.map((a) => {
              const member = profiles.find((p) => p.id === a.user_id);
              const wp = workplaces.find((w) => w.id === a.workplace_id);
              return (
                <Link
                  key={a.id}
                  href={`/teams/view?id=${a.user_id}`}
                  className="flex w-20 shrink-0 flex-col items-center text-center gap-1 rounded-2xl border border-border/70 bg-card p-2"
                >
                  <Avatar
                    className={`h-10 w-10 ring-2 ring-offset-2 ring-offset-background ${
                      a.late_minutes > 0 ? 'ring-amber-500' : 'ring-emerald-500'
                    }`}
                  >
                    <AvatarFallback>
                      {(member?.full_name ?? 'M').slice(0, 2)}
                    </AvatarFallback>
                  </Avatar>
                  <p className="w-full truncate text-[11px] font-bold">
                    {member?.full_name.split(' ')[0]}
                  </p>
                  <p className="w-full truncate text-[9px] text-muted-foreground tabular-nums">
                    {wp?.name.split(' ')[0]} · {a.check_in_at.slice(11, 16)}
                  </p>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Workplaces Summary */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Workplaces ({workplaces.length})
            </h2>
            <Link href="/more/workplaces" className="text-[11px] font-bold text-primary">
              Manage →
            </Link>
          </div>
          {workplaces.map((w) => {
            const rostered = shifts.filter(
              (s) => s.workplace_id === w.id && s.shift_date === todayStr,
            ).length;
            const present = onShiftNow.filter((a) => a.workplace_id === w.id).length;
            const late = attendance.filter(
              (a) =>
                a.workplace_id === w.id &&
                a.check_in_at.startsWith(todayStr) &&
                a.late_minutes > 0,
            ).length;

            return (
              <Link key={w.id} href={`/more/workplaces/view?id=${w.id}`} className="block">
                <Card className="rounded-2xl">
                  <CardContent className="p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: w.color }}
                        />
                        <span className="text-sm font-bold">{w.name}</span>
                      </div>
                      <Badge variant="soft" className="text-[10px]">
                        {present}/{Math.max(rostered, present)} on site
                      </Badge>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{
                          width: `${Math.min(100, (present / Math.max(1, rostered, present)) * 100)}%`,
                        }}
                      />
                    </div>
                    {late > 0 ? (
                      <div className="flex items-center gap-1 text-[10px] font-semibold text-amber-600">
                        <AlertTriangle className="h-3 w-3" />
                        <span>{late} late arrival today</span>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>

        {/* Hours Chart */}
        {chartData.length > 0 ? (
          <Card className="rounded-2xl">
            <CardContent className="p-3">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Hours by Workplace
              </h3>
              <div className="h-36 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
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
                      width={24}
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
                    <Bar dataKey="hours" fill="var(--primary)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        ) : null}
      </div>

      {/* Custom Date Range Bottom Sheet */}
      <Drawer open={customOpen} onOpenChange={setCustomOpen}>
        <DrawerContent className="h-auto max-h-[55dvh]">
          <DrawerHeader>
            <DrawerTitle>Select Custom Date Range</DrawerTitle>
            <DrawerDescription>
              Filter dashboard hours, labour cost, and margin by any date range.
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
            <Calendar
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
