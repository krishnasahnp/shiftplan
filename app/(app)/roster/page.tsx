'use client';
import * as React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { format } from 'date-fns';
import { CalendarDays, CheckSquare, Clock } from 'lucide-react';
import { db } from '@/lib/db/dexie';
import { useClientSession } from '@/lib/auth/use-session';
import { SegmentedControl } from '@/components/forms/SegmentedControl';
import { SelectField } from '@/components/forms/SelectField';
import { SyncChip } from '@/components/app/SyncChip';
import { RosterGrid } from '@/components/features/roster/RosterGrid';
import { DayKanban } from '@/components/features/roster/DayKanban';
import { TimesheetsView } from '@/components/features/roster/TimesheetsView';

export default function RosterPage() {
  const { session } = useClientSession();
  const [subTab, setSubTab] = React.useState('roster');
  const [selectedWpId, setSelectedWpId] = React.useState<string>('');

  const workplaces = useLiveQuery(() => db.workplaces.toArray(), []) ?? [];
  const profiles = useLiveQuery(() => db.profiles.toArray(), []) ?? [];
  const shifts = useLiveQuery(() => db.shifts.toArray(), []) ?? [];
  const tasks = useLiveQuery(() => db.tasks.toArray(), []) ?? [];
  const attendance = useLiveQuery(() => db.attendance.toArray(), []) ?? [];

  if (!session) return null;

  const activeWorkplace = workplaces.find((w) => w.id === selectedWpId) ?? workplaces[0];
  const members = profiles.filter((p) => p.role === 'team_member');
  const todayStr = format(new Date(), 'yyyy-MM-dd');

  const todayShifts = shifts.filter(
    (s) => (!activeWorkplace || s.workplace_id === activeWorkplace.id) && s.shift_date === todayStr,
  ).length;
  const openTasks = tasks.filter(
    (t) => (!activeWorkplace || t.workplace_id === activeWorkplace.id) && t.status !== 'done',
  ).length;
  const onSiteNow = attendance.filter(
    (a) => (!activeWorkplace || a.workplace_id === activeWorkplace.id) && !a.check_out_at,
  ).length;

  return (
    <div className="space-y-3">
      {/* Futuristic Compact Command Header */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#04142e] via-[#004aad] to-[#1a75ff] px-3.5 pb-4 pt-4 text-white rounded-b-[24px] safe-top">
        <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-cyan-400/20 blur-2xl" />
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-cyan-200">
              {activeWorkplace?.name ?? 'Workforce Schedule'}
            </p>
            <h1 className="text-xl font-bold tracking-tight">Roster &amp; Operations</h1>
          </div>
          <SyncChip />
        </div>

        <div className="relative z-10 mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-white/12 px-2 py-1.5 backdrop-blur-sm">
            <p className="text-[9px] font-bold uppercase text-white/75 flex items-center justify-center gap-1">
              <CalendarDays className="h-3 w-3" /> Shifts
            </p>
            <p className="text-base font-bold tabular-nums">{todayShifts}</p>
          </div>
          <div className="rounded-xl bg-white/12 px-2 py-1.5 backdrop-blur-sm">
            <p className="text-[9px] font-bold uppercase text-white/75 flex items-center justify-center gap-1">
              <CheckSquare className="h-3 w-3" /> Open Tasks
            </p>
            <p className="text-base font-bold tabular-nums">{openTasks}</p>
          </div>
          <div className="rounded-xl bg-white/12 px-2 py-1.5 backdrop-blur-sm">
            <p className="text-[9px] font-bold uppercase text-white/75 flex items-center justify-center gap-1">
              <Clock className="h-3 w-3" /> On Site
            </p>
            <p className="text-base font-bold tabular-nums">{onSiteNow}</p>
          </div>
        </div>
      </div>

      <div className="space-y-2.5 px-3.5">
        <SegmentedControl
          value={subTab}
          onChange={setSubTab}
          options={[
            { value: 'roster', label: 'Roster' },
            { value: 'kanban', label: 'Kanban' },
            { value: 'timesheets', label: 'Timesheets' },
          ]}
        />

        {workplaces.length > 0 ? (
          <SelectField
            value={activeWorkplace?.id ?? ''}
            onChange={setSelectedWpId}
            options={workplaces.map((w) => ({
              value: w.id,
              label: w.name,
              sublabel: w.address ?? undefined,
            }))}
            title="Select Workplace"
          />
        ) : null}

        {subTab === 'roster' ? (
          <RosterGrid
            role={session.role}
            userId={session.userId}
            orgId={session.orgId}
            workplace={activeWorkplace}
            members={members}
            shifts={shifts}
          />
        ) : null}

        {subTab === 'kanban' ? (
          <DayKanban
            role={session.role}
            userId={session.userId}
            orgId={session.orgId}
            workplace={activeWorkplace}
            members={members}
            tasks={tasks}
            attendance={attendance}
          />
        ) : null}

        {subTab === 'timesheets' ? (
          <TimesheetsView
            workplace={activeWorkplace}
            members={members}
            attendance={attendance}
          />
        ) : null}
      </div>
    </div>
  );
}
