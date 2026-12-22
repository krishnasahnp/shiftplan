'use client';
import * as React from 'react';
import { addDays, format, startOfWeek, subWeeks, addWeeks } from 'date-fns';
import {
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Plus,
  Trash2,
  MapPin,
  Copy,
  Send,
  Clock,
  Download,
} from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/db/dexie';
import { enqueueOp } from '@/lib/sync/engine';
import { formatHM, shiftDurationMinutes } from '@/lib/time';
import type { Profile, Shift, UserRole, Workplace } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { TimeField } from '@/components/forms/TimeField';
import { SegmentedControl } from '@/components/forms/SegmentedControl';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from '@/components/ui/drawer';
import { cn } from '@/lib/utils';

interface RosterGridProps {
  role: UserRole;
  userId: string;
  orgId: string;
  workplace: Workplace | undefined;
  members: Profile[];
  shifts: Shift[];
}

export function RosterGrid({
  role,
  userId,
  orgId,
  workplace,
  members,
  shifts,
}: RosterGridProps) {
  const [weekStart, setWeekStart] = React.useState(() =>
    startOfWeek(new Date(), { weekStartsOn: 1 }),
  );
  const [viewMode, setViewMode] = React.useState<'week' | 'day'>('week');
  const [rosterTrack, setRosterTrack] = React.useState<'manager' | 'team'>('manager');
  const [selectedDayStr, setSelectedDayStr] = React.useState(() =>
    format(new Date(), 'yyyy-MM-dd'),
  );
  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editingShift, setEditingShift] = React.useState<Shift | null>(null);
  const [targetMember, setTargetMember] = React.useState<Profile | null>(null);
  const [targetDate, setTargetDate] = React.useState<string>('');
  const [startTime, setStartTime] = React.useState('09:00');
  const [endTime, setEndTime] = React.useState('17:00');
  const [breakMin, setBreakMin] = React.useState('30');
  const [applyScope, setApplyScope] = React.useState('single');
  const [note, setNote] = React.useState('');

  // Export Duty Roster Sheet
  const [exportOpen, setExportOpen] = React.useState(false);
  const [exportFmt, setExportFmt] = React.useState<'pdf' | 'xlsx' | 'csv'>('pdf');
  const [exportMode, setExportMode] = React.useState<'download' | 'email' | 'public_link'>('download');
  const [exportEmail, setExportEmail] = React.useState('');
  const [exporting, setExporting] = React.useState(false);

  const isSupervisor = role === 'supervisor';
  const activeTrack: 'manager' | 'team' =
    role === 'workplace_manager'
      ? 'manager'
      : role === 'team_member'
        ? 'team'
        : rosterTrack;

  const trackShifts = React.useMemo(() => {
    const matching = shifts.filter((s) => (s.roster_track ?? 'manager') === activeTrack);
    if (role === 'team_member' && matching.length === 0) {
      return shifts.filter((s) => (s.roster_track ?? 'manager') === 'manager');
    }
    return matching;
  }, [shifts, activeTrack, role]);

  const days = React.useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );
  const todayStr = format(new Date(), 'yyyy-MM-dd');

  const openEditor = (member: Profile, dateStr: string, existing?: Shift) => {
    if (!isSupervisor) return;
    setTargetMember(member);
    setTargetDate(dateStr);
    setEditingShift(existing ?? null);
    setStartTime(existing ? existing.start_at.slice(11, 16) : '09:00');
    setEndTime(existing ? existing.end_at.slice(11, 16) : '17:00');
    setBreakMin(existing ? String(existing.break_minutes) : '30');
    setApplyScope('single');
    setNote(existing?.note ?? '');
    setEditorOpen(true);
  };

  const handleSaveShift = async () => {
    if (!workplace || !targetMember) return;
    const brk = parseInt(breakMin, 10) || 0;
    const durationMin = shiftDurationMinutes(startTime, endTime, brk);
    if (targetMember.hours_per_day && durationMin / 60 > targetMember.hours_per_day) {
      toast.warning(
        `Heads up: ${(durationMin / 60).toFixed(1)}h exceeds ${targetMember.full_name}'s ${targetMember.hours_per_day}h/day target`,
      );
    }

    const datesToApply =
      applyScope === 'every_day' || applyScope === 'week'
        ? days.map((d) => format(d, 'yyyy-MM-dd'))
        : [targetDate];
    const membersToApply =
      applyScope === 'day_all' ? members : [targetMember];

    const nowIso = new Date().toISOString();
    for (const mTarget of membersToApply) {
      for (const dStr of datesToApply) {
        const startAt = `${dStr}T${startTime}:00.000Z`;
        const endDateStr =
          endTime <= startTime ? format(addDays(new Date(dStr), 1), 'yyyy-MM-dd') : dStr;
        const endAt = `${endDateStr}T${endTime}:00.000Z`;

        const existingForTarget =
          applyScope === 'day_all'
            ? trackShifts.find(
                (s) =>
                  s.user_id === mTarget.id &&
                  s.workplace_id === workplace.id &&
                  s.shift_date === dStr &&
                  s.status !== 'cancelled',
              )
            : editingShift && dStr === targetDate
              ? editingShift
              : undefined;

        if (existingForTarget) {
          const updated = {
            start_at: startAt,
            end_at: endAt,
            break_minutes: brk,
            source: 'override' as const,
            note: note || null,
            updated_at: nowIso,
          };
          await db.shifts.update(existingForTarget.id, updated);
          void enqueueOp('shift.upsert', { ...existingForTarget, ...updated });
        } else {
          const newShift = {
            id: crypto.randomUUID(),
            org_id: orgId,
            workplace_id: workplace.id,
            user_id: mTarget.id,
            template_id: null,
            shift_date: dStr,
            start_at: startAt,
            end_at: endAt,
            break_minutes: brk,
            source: (applyScope === 'single' ? 'override' : 'template') as 'override' | 'template',
            status: 'scheduled' as const,
            roster_track: activeTrack,
            note: note || null,
            updated_at: nowIso,
          };
          await db.shifts.put(newShift);
          void enqueueOp('shift.upsert', newShift);
        }
      }
    }

    setEditorOpen(false);
    toast.success('Roster updated');
  };

  const handleDeleteShift = async () => {
    if (!editingShift) return;
    await db.shifts.delete(editingShift.id);
    void enqueueOp('shift.delete', { id: editingShift.id });
    setEditorOpen(false);
    toast.success('Shift removed');
  };

  const handleCopyLastWeek = async () => {
    if (!workplace) return;
    const prevStart = subWeeks(weekStart, 1);
    let copied = 0;
    const nowIso = new Date().toISOString();
    for (let i = 0; i < 7; i++) {
      const prevDate = format(addDays(prevStart, i), 'yyyy-MM-dd');
      const nextDate = format(addDays(weekStart, i), 'yyyy-MM-dd');
      const prevShifts = trackShifts.filter(
        (s) => s.workplace_id === workplace.id && s.shift_date === prevDate && s.status !== 'cancelled',
      );
      for (const s of prevShifts) {
        const exists = trackShifts.some(
          (x) => x.user_id === s.user_id && x.workplace_id === workplace.id && x.shift_date === nextDate,
        );
        if (!exists) {
          const copiedShift = {
            id: crypto.randomUUID(),
            org_id: orgId,
            workplace_id: workplace.id,
            user_id: s.user_id,
            template_id: s.template_id,
            shift_date: nextDate,
            start_at: `${nextDate}T${s.start_at.slice(11)}`,
            end_at: `${nextDate}T${s.end_at.slice(11)}`,
            break_minutes: s.break_minutes,
            source: 'template' as const,
            status: 'scheduled' as const,
            roster_track: activeTrack,
            note: s.note,
            updated_at: nowIso,
          };
          await db.shifts.put(copiedShift);
          void enqueueOp('shift.upsert', copiedShift);
          copied += 1;
        }
      }
    }
    toast.success(copied > 0 ? `Copied ${copied} shifts from last week` : 'No new shifts to copy');
  };

  const handleCopyManagerToTeam = async () => {
    if (!workplace || !isSupervisor) return;
    const fromStr = format(weekStart, 'yyyy-MM-dd');
    const toStr = format(addDays(weekStart, 6), 'yyyy-MM-dd');
    const managerShifts = shifts.filter(
      (s) =>
        s.workplace_id === workplace.id &&
        (s.roster_track ?? 'manager') === 'manager' &&
        s.shift_date >= fromStr &&
        s.shift_date <= toStr &&
        s.status !== 'cancelled',
    );
    if (managerShifts.length === 0) {
      toast.warning('No Manager Roster shifts in this week to copy');
      return;
    }
    const existingTeam = shifts.filter(
      (s) =>
        s.workplace_id === workplace.id &&
        s.roster_track === 'team' &&
        s.shift_date >= fromStr &&
        s.shift_date <= toStr,
    );
    for (const old of existingTeam) {
      await db.shifts.delete(old.id);
      void enqueueOp('shift.delete', { id: old.id });
    }
    const nowIso = new Date().toISOString();
    for (const s of managerShifts) {
      const copiedShift = {
        ...s,
        id: crypto.randomUUID(),
        roster_track: 'team' as const,
        updated_at: nowIso,
      };
      await db.shifts.put(copiedShift);
      void enqueueOp('shift.upsert', copiedShift);
    }
    setRosterTrack('team');
    toast.success(`Copied ${managerShifts.length} shifts to Team Roster — adjust timings freely`);
  };

  const handlePublishNotify = async () => {
    if (!workplace) return;
    await fetch('/api/notify/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: `Roster Published · ${workplace.name}`,
        body: `Your shifts for ${format(weekStart, 'd MMM')} – ${format(addDays(weekStart, 6), 'd MMM')} are ready.`,
        priority: 'normal',
        audience: 'workplace',
        audienceRef: workplace.id,
        deepLink: '/roster',
      }),
    });
    toast.success(`Roster published & team notified for ${workplace.name}`);
  };

  const handleExportRoster = async () => {
    if (!workplace) return;
    if (exportMode === 'email' && !exportEmail.includes('@')) {
      toast.error('Enter a valid recipient email');
      return;
    }
    setExporting(true);
    try {
      const fromStr = format(weekStart, 'yyyy-MM-dd');
      const toStr = format(addDays(weekStart, 6), 'yyyy-MM-dd');
      const weekShifts = trackShifts
        .filter(
          (s) =>
            s.workplace_id === workplace.id &&
            s.shift_date >= fromStr &&
            s.shift_date <= toStr &&
            s.status !== 'cancelled',
        )
        .sort((a, b) => a.shift_date.localeCompare(b.shift_date));

      const rows = weekShifts.map((s) => {
        const m = members.find((x) => x.id === s.user_id);
        return {
          date: s.shift_date,
          workplaceName: workplace.name,
          memberName: m?.full_name ?? 'Member',
          checkIn: s.start_at.slice(11, 16),
          checkOut: s.end_at.slice(11, 16),
          workedMinutes: shiftDurationMinutes(
            s.start_at.slice(11, 16),
            s.end_at.slice(11, 16),
            s.break_minutes,
          ),
          lateMinutes: 0,
          status: s.status,
        };
      });

      const res = await fetch('/api/reports/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scope: 'workplace',
          scopeRefId: workplace.id,
          scopeName: `${workplace.name} Duty Roster`,
          periodType: 'week',
          dateFrom: fromStr,
          dateTo: toStr,
          format: exportFmt,
          includeMoney: false,
          deliveryMode: exportMode,
          recipientEmail: exportMode === 'email' ? exportEmail.trim() : null,
          rows,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Roster export failed');
        return;
      }

      await db.report_exports.put({
        id: data.reportId,
        org_id: orgId,
        scope: 'workplace',
        scope_ref_id: workplace.id,
        scope_name: `${workplace.name} Duty Roster`,
        period_type: 'week',
        date_from: fromStr,
        date_to: toStr,
        format: exportFmt,
        include_money: false,
        delivery_mode: exportMode,
        recipient_email: exportMode === 'email' ? exportEmail.trim() : null,
        public_token: data.publicToken,
        status: data.status,
        progress: 100,
        row_count: data.rowCount,
        total_minutes: data.totalMinutes,
        created_at: new Date().toISOString(),
      });

      if (exportMode === 'download' && data.fileBase64) {
        const bin = atob(data.fileBase64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: data.mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `duty-roster-${fromStr}.${exportFmt}`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success(`Duty roster downloaded (${exportFmt.toUpperCase()})`);
      } else if (exportMode === 'email') {
        toast.success(`Duty roster emailed to ${exportEmail}`);
      } else {
        const url = `${window.location.origin}/r/${data.publicToken}`;
        await navigator.clipboard.writeText(url).catch(() => {});
        toast.success('Public duty roster link copied');
      }
      setExportOpen(false);
    } finally {
      setExporting(false);
    }
  };

  // Team Member personal roster view
  if (role === 'team_member') {
    const myShifts = trackShifts
      .filter((s) => s.user_id === userId && s.status !== 'cancelled')
      .sort((a, b) => a.shift_date.localeCompare(b.shift_date));

    return (
      <div className="space-y-2.5">
        {myShifts.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No upcoming shifts scheduled.</p>
        ) : (
          myShifts.map((s) => (
            <Card key={s.id} className="rounded-2xl">
              <CardContent className="flex items-center justify-between p-3.5">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
                    {format(new Date(s.shift_date), 'EEE, d MMM')}
                  </p>
                  <p className="text-base font-bold tabular-nums">
                    {s.start_at.slice(11, 16)} – {s.end_at.slice(11, 16)}
                  </p>
                  {s.note ? <p className="text-xs text-muted-foreground mt-0.5">{s.note}</p> : null}
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge variant="soft">{workplace?.name ?? 'Site'}</Badge>
                  {workplace ? (
                    <a
                      href={`https://maps.google.com/?q=${workplace.lat},${workplace.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-primary"
                    >
                      <MapPin className="h-3 w-3" /> Directions
                    </a>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {/* Week Navigator & View Switch */}
      <div className="flex items-center justify-between rounded-2xl bg-card border border-border/80 px-2.5 py-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setWeekStart((w) => subWeeks(w, 1))}
          aria-label="Previous week"
        >
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <div className="text-center">
          <p className="text-xs font-bold tabular-nums">
            {format(weekStart, 'd MMM')} – {format(addDays(weekStart, 6), 'd MMM yyyy')}
          </p>
          <p className="text-[10px] text-muted-foreground">Tap cell to edit or schedule</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setWeekStart((w) => addWeeks(w, 1))}
          aria-label="Next week"
        >
          <ChevronRight className="h-5 w-5" />
        </Button>
      </div>

      {/* Supervisor Dual-Track Switch: Manager Roster vs Team Roster */}
      {isSupervisor ? (
        <div className="space-y-1.5">
          <SegmentedControl
            value={rosterTrack}
            onChange={(v) => setRosterTrack(v as 'manager' | 'team')}
            options={[
              { value: 'manager', label: 'Manager Roster' },
              { value: 'team', label: 'Team Roster' },
            ]}
          />
          <p className="px-1 text-[10px] font-medium text-muted-foreground">
            {rosterTrack === 'manager'
              ? 'Visible to Workspace Managers · Copy to Team to customize staff timings'
              : 'Visible to Team Members · Adjust individual timings without changing Manager Roster'}
          </p>
        </div>
      ) : null}

      {/* Mode & Supervisor Quick Actions (wraps cleanly, zero overflow) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="w-32 shrink-0">
          <SegmentedControl
            value={viewMode}
            onChange={(v) => setViewMode(v as 'week' | 'day')}
            options={[
              { value: 'week', label: 'Week' },
              { value: 'day', label: 'Day' },
            ]}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="outline" className="h-8 px-2.5 text-xs" onClick={() => setExportOpen(true)}>
            <Download className="h-3.5 w-3.5" />
            Export
          </Button>
          {isSupervisor ? (
            <>
              <Button size="sm" variant="outline" className="h-8 px-2.5 text-xs" onClick={() => void handleCopyLastWeek()}>
                <Copy className="h-3.5 w-3.5" />
                Copy Wk
              </Button>
              <Button size="sm" variant="outline" className="h-8 px-2.5 text-xs" onClick={() => void handleCopyManagerToTeam()}>
                <Copy className="h-3.5 w-3.5" />
                Copy to Team
              </Button>
              <Button size="sm" variant="soft" className="h-8 px-2.5 text-xs" onClick={() => void handlePublishNotify()}>
                <Send className="h-3.5 w-3.5" />
                Publish
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {viewMode === 'day' ? (
        <div className="space-y-2">
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {days.map((d) => {
              const dStr = format(d, 'yyyy-MM-dd');
              const active = dStr === selectedDayStr;
              return (
                <button
                  key={dStr}
                  type="button"
                  onClick={() => setSelectedDayStr(dStr)}
                  className={cn(
                    'flex min-w-[48px] flex-col items-center rounded-2xl px-2.5 py-2 text-xs font-bold transition-colors cursor-pointer',
                    active ? 'bg-primary text-white' : 'bg-card border border-border/70 text-foreground',
                  )}
                >
                  <span className="text-[10px] opacity-80">{format(d, 'EEE')}</span>
                  <span className="tabular-nums">{format(d, 'd')}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-2">
            {members.map((m) => {
              const s = trackShifts.find(
                (x) =>
                  x.user_id === m.id &&
                  x.shift_date === selectedDayStr &&
                  (!workplace || x.workplace_id === workplace.id) &&
                  x.status !== 'cancelled',
              );
              return (
                <Card
                  key={m.id}
                  onClick={() => openEditor(m, selectedDayStr, s)}
                  className={cn('rounded-2xl', isSupervisor && 'cursor-pointer')}
                >
                  <CardContent className="flex items-center justify-between p-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar className="h-9 w-9 text-xs">
                        <AvatarFallback>
                          {m.full_name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="text-sm font-bold">{m.full_name}</p>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          {s ? `${s.note || 'Scheduled shift'}` : 'Not rostered'}
                        </p>
                      </div>
                    </div>
                    {s ? (
                      <Badge variant="soft" className="tabular-nums">
                        <Clock className="h-3 w-3" />
                        {s.start_at.slice(11, 16)}–{s.end_at.slice(11, 16)}
                      </Badge>
                    ) : isSupervisor ? (
                      <Badge variant="outline">+ Add</Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">OFF</span>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      ) : (
        /* Horizontal scrollable week grid */
        <div className="overflow-x-auto rounded-[20px] border border-border bg-card shadow-xs">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                <th className="sticky left-0 z-10 min-w-[104px] bg-muted/95 px-2.5 py-2 text-left font-bold backdrop-blur-sm">
                  Member
                </th>
                {days.map((d) => {
                  const dStr = format(d, 'yyyy-MM-dd');
                  const isToday = dStr === todayStr;
                  return (
                    <th
                      key={dStr}
                      className={cn(
                        'min-w-[68px] px-1 py-2 text-center font-bold',
                        isToday && 'bg-primary-soft text-primary',
                      )}
                    >
                      <div>{format(d, 'EEE')}</div>
                      <div className="text-[10px] font-medium opacity-75">{format(d, 'd')}</div>
                    </th>
                  );
                })}
                <th className="min-w-[50px] px-2 py-2 text-right font-bold">Σ h</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => {
                let weekMin = 0;
                return (
                  <tr key={m.id} className="border-b border-border/60 last:border-0">
                    <td className="sticky left-0 z-10 bg-card/95 px-2.5 py-2 font-bold backdrop-blur-sm">
                      <div className="flex items-center gap-1.5">
                        <Avatar className="h-6 w-6 text-[9px] shrink-0">
                          <AvatarFallback>
                            {m.full_name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="truncate max-w-[70px]">{m.full_name.split(' ')[0]}</span>
                      </div>
                    </td>
                    {days.map((d) => {
                      const dStr = format(d, 'yyyy-MM-dd');
                      const s = trackShifts.find(
                        (x) =>
                          x.user_id === m.id &&
                          x.shift_date === dStr &&
                          (!workplace || x.workplace_id === workplace.id) &&
                          x.status !== 'cancelled',
                      );
                      if (s) {
                        weekMin += shiftDurationMinutes(
                          s.start_at.slice(11, 16),
                          s.end_at.slice(11, 16),
                          s.break_minutes,
                        );
                      }
                      const isToday = dStr === todayStr;
                      return (
                        <td
                          key={dStr}
                          className={cn('p-1 text-center', isToday && 'bg-primary-soft/25')}
                        >
                          {s ? (
                            <button
                              type="button"
                              onClick={() => openEditor(m, dStr, s)}
                              className={cn(
                                'w-full rounded-xl px-1 py-1.5 text-[10px] font-bold tabular-nums transition-transform active:scale-95 cursor-pointer',
                                s.source === 'override'
                                  ? 'border border-dashed border-primary bg-primary-soft text-primary'
                                  : 'bg-primary-soft text-primary',
                              )}
                            >
                              {s.start_at.slice(11, 16)}
                              <br />
                              {s.end_at.slice(11, 16)}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openEditor(m, dStr)}
                              className="flex h-9 w-full items-center justify-center rounded-xl text-muted-foreground/40 hover:bg-muted hover:text-primary cursor-pointer"
                              aria-label={`Add shift for ${m.full_name} on ${dStr}`}
                            >
                              {isSupervisor ? <Plus className="h-3.5 w-3.5" /> : '—'}
                            </button>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-2 py-2 text-right font-bold tabular-nums">
                      <span className="inline-flex items-center gap-0.5">
                        {formatHM(weekMin)}
                        {m.hours_per_week && weekMin / 60 > m.hours_per_week ? (
                          <AlertTriangle className="h-3 w-3 text-warning" />
                        ) : null}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-border bg-muted/40 font-bold text-[10px]">
                <td className="sticky left-0 z-10 bg-muted/95 px-2.5 py-2">Σ Staff</td>
                {days.map((d) => {
                  const dStr = format(d, 'yyyy-MM-dd');
                  const count = shifts.filter(
                    (x) =>
                      x.shift_date === dStr &&
                      (!workplace || x.workplace_id === workplace.id) &&
                      x.status !== 'cancelled',
                  ).length;
                  return (
                    <td key={dStr} className="px-1 py-2 text-center tabular-nums text-primary">
                      {count}
                    </td>
                  );
                })}
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {/* Shift Editor Drawer */}
      <Drawer open={editorOpen} onOpenChange={setEditorOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>
              {editingShift ? 'Edit Shift' : 'Add Shift'} · {targetMember?.full_name}
            </DrawerTitle>
            <DrawerDescription>
              {targetDate} · {workplace?.name}
            </DrawerDescription>
          </DrawerHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Start Time</Label>
                <TimeField value={startTime} onChange={setStartTime} label="Shift Start" />
              </div>
              <div className="space-y-1.5">
                <Label>End Time</Label>
                <TimeField value={endTime} onChange={setEndTime} label="Shift End" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Break (min)</Label>
                <Input
                  type="number"
                  value={breakMin}
                  onChange={(e) => setBreakMin(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Note</Label>
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional note"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Apply To</Label>
              <SegmentedControl
                value={applyScope}
                onChange={setApplyScope}
                options={[
                  { value: 'single', label: 'This day' },
                  { value: 'every_day', label: 'Whole week' },
                  { value: 'day_all', label: 'Whole team (day)' },
                ]}
              />
            </div>
          </div>

          <DrawerFooter className="flex-row gap-2">
            {editingShift ? (
              <Button variant="destructive" size="lg" onClick={handleDeleteShift}>
                <Trash2 className="h-4 w-4" />
              </Button>
            ) : null}
            <Button size="lg" className="flex-1" onClick={handleSaveShift}>
              Save Shift
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Export Duty Roster Drawer */}
      <Drawer open={exportOpen} onOpenChange={setExportOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Export Duty Roster</DrawerTitle>
            <DrawerDescription>
              {workplace?.name ?? 'Site'} · {format(weekStart, 'd MMM')} –{' '}
              {format(addDays(weekStart, 6), 'd MMM yyyy')}
            </DrawerDescription>
          </DrawerHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Format</Label>
              <SegmentedControl
                value={exportFmt}
                onChange={(v) => setExportFmt(v as 'pdf' | 'xlsx' | 'csv')}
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
                value={exportMode}
                onChange={(v) => setExportMode(v as 'download' | 'email' | 'public_link')}
                options={[
                  { value: 'download', label: 'Download' },
                  { value: 'email', label: 'Email' },
                  { value: 'public_link', label: 'Public Link' },
                ]}
              />
            </div>

            {exportMode === 'email' ? (
              <div className="space-y-1.5">
                <Label>Recipient Email</Label>
                <Input
                  type="email"
                  value={exportEmail}
                  onChange={(e) => setExportEmail(e.target.value)}
                  placeholder="manager@site.co.uk"
                />
              </div>
            ) : null}
          </div>

          <DrawerFooter>
            <Button
              size="lg"
              className="w-full"
              disabled={exporting}
              onClick={() => void handleExportRoster()}
            >
              <Download className="h-4 w-4" />
              {exporting
                ? 'Exporting...'
                : exportMode === 'download'
                  ? `Download Roster (${exportFmt.toUpperCase()})`
                  : exportMode === 'email'
                    ? `Email Roster (${exportFmt.toUpperCase()})`
                    : 'Copy Public Roster Link'}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
