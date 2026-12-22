import { format } from 'date-fns';
import { TZDate } from '@date-fns/tz';

export function formatHM(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
}

export function toDecimalHours(totalMinutes: number): number {
  return Math.round((Math.max(0, totalMinutes) / 60) * 100) / 100;
}

export function minutesBetween(startIso: string, endIso: string): number {
  const ms = new Date(endIso).getTime() - new Date(startIso).getTime();
  return Math.max(0, Math.round(ms / 60_000));
}

export function formatInTz(
  isoOrDate: string | Date,
  timeZone = 'Europe/London',
  pattern = 'HH:mm',
): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const tzDate = new TZDate(d, timeZone);
  return format(tzDate, pattern);
}

export function toLocalDateString(
  isoOrDate: string | Date,
  timeZone = 'Europe/London',
): string {
  return formatInTz(isoOrDate, timeZone, 'yyyy-MM-dd');
}

export function isOvernightTime(startHHMM: string, endHHMM: string): boolean {
  return endHHMM <= startHHMM;
}

export function shiftDurationMinutes(
  startHHMM: string,
  endHHMM: string,
  breakMinutes = 0,
): number {
  const [sh, sm] = startHHMM.split(':').map(Number);
  const [eh, em] = endHHMM.split(':').map(Number);
  const startMin = sh * 60 + sm;
  let endMin = eh * 60 + em;
  if (endMin <= startMin) endMin += 24 * 60;
  return Math.max(0, endMin - startMin - breakMinutes);
}

export function restGapHours(prevEndIso: string, nextStartIso: string): number {
  const ms = new Date(nextStartIso).getTime() - new Date(prevEndIso).getTime();
  return Math.round((ms / 3_600_000) * 10) / 10;
}

export function getDeviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/London';
  } catch {
    return 'Europe/London';
  }
}
