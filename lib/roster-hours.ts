import { shiftDurationMinutes } from '@/lib/time';
import type { Attendance, Shift } from '@/lib/types';

export interface EffectiveWorkedRecord {
  id: string;
  org_id: string;
  workplace_id: string;
  user_id: string;
  date: string;
  check_in_at: string;
  check_out_at: string | null;
  worked_minutes: number;
  late_minutes: number;
  status: string;
  source: 'attendance' | 'roster';
}

/**
 * Merges actual check-in/check-out attendance with scheduled Duty Roster shifts.
 * If a team member did not manually check in/out for a scheduled shift, their
 * Duty Roster hours automatically count as worked hours (no check-in compulsion).
 */
export function mergeAttendanceAndRosterHours(
  attendance: Attendance[],
  shifts: Shift[],
  dateFrom?: string,
  dateTo?: string,
): EffectiveWorkedRecord[] {
  const actualKeys = new Set<string>();
  const out: EffectiveWorkedRecord[] = [];

  for (const a of attendance) {
    const d = a.check_in_at.slice(0, 10);
    if (dateFrom && d < dateFrom) continue;
    if (dateTo && d > dateTo) continue;
    actualKeys.add(`${a.user_id}:${a.workplace_id}:${d}`);
    const liveMins =
      a.worked_minutes ??
      (a.check_out_at
        ? Math.max(0, Math.round((new Date(a.check_out_at).getTime() - new Date(a.check_in_at).getTime()) / 60_000))
        : Math.max(0, Math.round((Date.now() - new Date(a.check_in_at).getTime()) / 60_000)));
    out.push({
      id: a.id,
      org_id: a.org_id,
      workplace_id: a.workplace_id,
      user_id: a.user_id,
      date: d,
      check_in_at: a.check_in_at,
      check_out_at: a.check_out_at ?? null,
      worked_minutes: liveMins,
      late_minutes: a.late_minutes,
      status: a.status,
      source: 'attendance',
    });
  }

  // Prefer team-track shifts over manager-track shifts for the same member/site/day
  const shiftByKey = new Map<string, Shift>();
  for (const s of shifts) {
    if (s.status === 'cancelled') continue;
    if (dateFrom && s.shift_date < dateFrom) continue;
    if (dateTo && s.shift_date > dateTo) continue;
    const key = `${s.user_id}:${s.workplace_id}:${s.shift_date}`;
    const existing = shiftByKey.get(key);
    if (!existing || s.roster_track === 'team') {
      shiftByKey.set(key, s);
    }
  }

  for (const [key, s] of shiftByKey.entries()) {
    if (actualKeys.has(key)) continue;
    const mins = shiftDurationMinutes(
      s.start_at.slice(11, 16),
      s.end_at.slice(11, 16),
      s.break_minutes,
    );
    out.push({
      id: `roster-${s.id}`,
      org_id: s.org_id,
      workplace_id: s.workplace_id,
      user_id: s.user_id,
      date: s.shift_date,
      check_in_at: s.start_at,
      check_out_at: s.end_at,
      worked_minutes: mins,
      late_minutes: 0,
      status: 'roster_auto',
      source: 'roster',
    });
  }

  return out;
}
