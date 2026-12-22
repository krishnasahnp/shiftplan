'use client';
import * as React from 'react';
import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  format,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from 'date-fns';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Camera,
  AlertTriangle,
  Check,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/db/dexie';
import { enqueueOp } from '@/lib/sync/engine';
import { formatHM, toDecimalHours } from '@/lib/time';
import type { Attendance, Profile, Workplace } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { SegmentedControl } from '@/components/forms/SegmentedControl';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from '@/components/ui/drawer';

interface TimesheetsViewProps {
  workplace: Workplace | undefined;
  members: Profile[];
  attendance: Attendance[];
}

export function TimesheetsView({ workplace, members, attendance }: TimesheetsViewProps) {
  const [rangeMode, setRangeMode] = React.useState<'week' | 'month'>('week');
  const [anchorDate, setAnchorDate] = React.useState(() => new Date());
  const [selectedAtt, setSelectedAtt] = React.useState<Attendance | null>(null);

  const rangeStart =
    rangeMode === 'week'
      ? startOfWeek(anchorDate, { weekStartsOn: 1 })
      : startOfMonth(anchorDate);
  const rangeEnd =
    rangeMode === 'week'
      ? endOfWeek(anchorDate, { weekStartsOn: 1 })
      : endOfMonth(anchorDate);

  const fromStr = format(rangeStart, 'yyyy-MM-dd');
  const toStr = format(rangeEnd, 'yyyy-MM-dd');

  const rows = attendance
    .filter((a) => !workplace || a.workplace_id === workplace.id)
    .filter((a) => {
      const d = a.check_in_at.slice(0, 10);
      return d >= fromStr && d <= toStr;
    })
    .sort((a, b) => b.check_in_at.localeCompare(a.check_in_at));

  // Group day-wise
  const dayMap = new Map<string, Attendance[]>();
  for (const r of rows) {
    const d = r.check_in_at.slice(0, 10);
    const list = dayMap.get(d) ?? [];
    list.push(r);
    dayMap.set(d, list);
  }
  const dayEntries = Array.from(dayMap.entries()).sort((a, b) => b[0].localeCompare(a[0]));

  const totalMinutes = rows.reduce((acc, a) => acc + (a.worked_minutes ?? 0), 0);
  const lateCount = rows.filter((a) => a.late_minutes > 0).length;
  const flaggedCount = rows.filter((a) => a.status === 'flagged').length;

  const updateStatus = async (id: string, status: 'approved' | 'rejected') => {
    const patch = {
      status,
      reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    await db.attendance.update(id, patch);
    void enqueueOp('attendance.update', { id, ...patch });
    setSelectedAtt(null);
    toast.success(`Attendance ${status}`);
  };

  return (
    <div className="space-y-3">
      {/* Week / Month Switcher & Navigator */}
      <SegmentedControl
        value={rangeMode}
        onChange={(v) => setRangeMode(v as 'week' | 'month')}
        options={[
          { value: 'week', label: 'Week View' },
          { value: 'month', label: 'Month View' },
        ]}
      />

      <div className="flex items-center justify-between rounded-2xl border border-border/80 bg-card px-2.5 py-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={() =>
            setAnchorDate((d) => (rangeMode === 'week' ? subWeeks(d, 1) : subMonths(d, 1)))
          }
          aria-label="Previous period"
        >
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <div className="text-center">
          <p className="text-xs font-bold tabular-nums">
            {rangeMode === 'week'
              ? `${format(rangeStart, 'd MMM')} – ${format(addDays(rangeStart, 6), 'd MMM yyyy')}`
              : format(anchorDate, 'MMMM yyyy')}
          </p>
          <p className="text-[10px] text-muted-foreground">Day-wise attendance log</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={() =>
            setAnchorDate((d) => (rangeMode === 'week' ? addWeeks(d, 1) : addMonths(d, 1)))
          }
          aria-label="Next period"
        >
          <ChevronRight className="h-5 w-5" />
        </Button>
      </div>

      {/* Compact Telemetry Strip */}
      <div className="grid grid-cols-3 gap-2">
        <Card className="rounded-2xl">
          <CardContent className="p-2.5">
            <p className="text-[10px] font-bold uppercase text-muted-foreground">Total</p>
            <p className="text-base font-bold tabular-nums text-primary">{formatHM(totalMinutes)}</p>
            <p className="text-[10px] text-muted-foreground tabular-nums">
              {toDecimalHours(totalMinutes).toFixed(2)}h dec
            </p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="p-2.5">
            <p className="text-[10px] font-bold uppercase text-muted-foreground">Check-ins</p>
            <p className="text-base font-bold tabular-nums">{rows.length}</p>
            <p className="text-[10px] text-muted-foreground">{dayEntries.length} active days</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="p-2.5">
            <p className="text-[10px] font-bold uppercase text-muted-foreground">Late / Flag</p>
            <p className="text-base font-bold tabular-nums text-amber-600">
              {lateCount} / {flaggedCount}
            </p>
            <p className="text-[10px] text-muted-foreground">Exceptions</p>
          </CardContent>
        </Card>
      </div>

      {/* Day-wise Cards */}
      {dayEntries.length === 0 ? (
        <Card className="rounded-2xl">
          <CardContent className="py-10 text-center text-xs text-muted-foreground">
            No attendance records for this {rangeMode}.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {dayEntries.map(([dateStr, dayRows]) => {
            const dayMins = dayRows.reduce((acc, r) => acc + (r.worked_minutes ?? 0), 0);
            return (
              <Card key={dateStr} className="rounded-2xl overflow-hidden">
                <div className="flex items-center justify-between border-b border-border/70 bg-muted/40 px-3.5 py-2">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-primary" />
                    <span className="text-xs font-bold">
                      {format(new Date(dateStr), 'EEE, d MMM yyyy')}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-bold tabular-nums">
                    <span className="text-muted-foreground">{dayRows.length} staff</span>
                    <Badge variant="soft">{formatHM(dayMins)}</Badge>
                  </div>
                </div>

                <CardContent className="divide-y divide-border/60 p-0">
                  {dayRows.map((a) => {
                    const member = members.find((m) => m.id === a.user_id);
                    const ringCls =
                      a.status === 'flagged' || a.late_minutes > 0
                        ? 'ring-amber-500'
                        : a.status === 'rejected'
                          ? 'ring-danger'
                          : 'ring-emerald-500';

                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setSelectedAtt(a)}
                        className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left hover:bg-muted/30 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            className={`h-9 w-9 text-xs ring-2 ring-offset-1 ring-offset-background shrink-0 ${ringCls}`}
                          >
                            <AvatarFallback>
                              {(member?.full_name ?? 'M')
                                .split(' ')
                                .map((n) => n[0])
                                .join('')
                                .slice(0, 2)}
                            </AvatarFallback>
                          </Avatar>

                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate text-sm font-bold">
                                {member?.full_name ?? 'Member'}
                              </p>
                              {a.check_in_method === 'photo' ? (
                                <Camera className="h-3 w-3 text-amber-500 shrink-0" />
                              ) : (
                                <MapPin className="h-3 w-3 text-primary shrink-0" />
                              )}
                            </div>

                            <div className="flex items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {a.check_in_at.slice(11, 16)} →{' '}
                                {a.check_out_at ? a.check_out_at.slice(11, 16) : 'Active'}
                              </span>
                              {a.late_minutes > 0 ? (
                                <span className="inline-flex items-center gap-0.5 font-bold text-amber-600">
                                  <AlertTriangle className="h-3 w-3" /> +{a.late_minutes}m
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold tabular-nums">
                            {a.worked_minutes !== null ? formatHM(a.worked_minutes) : 'Open'}
                          </p>
                          <Badge
                            variant={
                              a.status === 'flagged'
                                ? 'warning'
                                : a.status === 'rejected'
                                  ? 'danger'
                                  : 'success'
                            }
                            className="text-[10px]"
                          >
                            {a.status}
                          </Badge>
                        </div>
                      </button>
                    );
                  })}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Attendance Detail Bottom Sheet */}
      <Drawer open={Boolean(selectedAtt)} onOpenChange={(o) => !o && setSelectedAtt(null)}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>
              {selectedAtt
                ? members.find((m) => m.id === selectedAtt.user_id)?.full_name ?? 'Attendance'
                : 'Attendance'}
            </DrawerTitle>
            <DrawerDescription>
              {selectedAtt ? selectedAtt.check_in_at.slice(0, 10) : ''} · {workplace?.name ?? 'Site'}
            </DrawerDescription>
          </DrawerHeader>

          {selectedAtt ? (
            <div className="space-y-3 py-2 text-xs">
              <div className="rounded-2xl border border-border p-3.5 space-y-2">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Check In</span>
                  <span className="font-bold tabular-nums">
                    {new Date(selectedAtt.check_in_at).toLocaleTimeString('en-GB', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Check Out</span>
                  <span className="font-bold tabular-nums">
                    {selectedAtt.check_out_at
                      ? new Date(selectedAtt.check_out_at).toLocaleTimeString('en-GB', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'Still clocked in'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Method</span>
                  <span className="font-bold uppercase">{selectedAtt.check_in_method}</span>
                </div>
                {selectedAtt.check_in_distance_m !== null &&
                selectedAtt.check_in_distance_m !== undefined ? (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Site Distance</span>
                    <span className="font-bold tabular-nums">
                      {Math.round(selectedAtt.check_in_distance_m)}m
                    </span>
                  </div>
                ) : null}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Worked</span>
                  <span className="font-bold text-primary tabular-nums">
                    {selectedAtt.worked_minutes !== null
                      ? `${formatHM(selectedAtt.worked_minutes)} (${toDecimalHours(selectedAtt.worked_minutes).toFixed(2)}h)`
                      : 'Open'}
                  </span>
                </div>
              </div>
              {selectedAtt.flag_reason ? (
                <p className="rounded-xl bg-amber-500/10 px-3 py-2 font-semibold text-amber-600">
                  {selectedAtt.flag_reason}
                </p>
              ) : null}
            </div>
          ) : null}

          <DrawerFooter className="flex-row gap-2">
            {selectedAtt?.status === 'flagged' ? (
              <>
                <Button
                  variant="outline"
                  size="lg"
                  className="flex-1 text-danger border-danger/30"
                  onClick={() => selectedAtt && void updateStatus(selectedAtt.id, 'rejected')}
                >
                  <X className="h-4 w-4" />
                  Reject
                </Button>
                <Button
                  size="lg"
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700"
                  onClick={() => selectedAtt && void updateStatus(selectedAtt.id, 'approved')}
                >
                  <Check className="h-4 w-4" />
                  Approve
                </Button>
              </>
            ) : (
              <Button size="lg" variant="outline" className="w-full" onClick={() => setSelectedAtt(null)}>
                Close
              </Button>
            )}
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
