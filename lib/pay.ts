import type { AttendanceStatus } from './types';

export interface PaySegment {
  date: string; // YYYY-MM-DD
  workplaceId: string;
  workplaceName?: string;
  workedMin: number;
  lateMin: number;
  status: AttendanceStatus;
}

export interface EffectiveRate {
  workplaceId: string | null;
  hourly: number;
  from: string; // YYYY-MM-DD
  to?: string | null;
}

export type LateRule =
  | { type: 'none' }
  | { type: 'per_minute' }
  | { type: 'round_up_15' }
  | { type: 'fixed_penalty'; amount: number }
  | { type: 'percent'; percent: number };

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Picks the applicable rate for a workplace & date:
 * workplace-specific beats default (null), and latest effective_from wins.
 */
export function pickRate(
  rates: EffectiveRate[],
  workplaceId: string,
  date: string,
): EffectiveRate {
  const matching = rates.filter(
    (r) =>
      (r.workplaceId === workplaceId || r.workplaceId === null) &&
      r.from <= date &&
      (!r.to || r.to >= date),
  );

  if (matching.length === 0) {
    return { workplaceId: null, hourly: 0, from: date };
  }

  matching.sort((a, b) => {
    const aSpecific = a.workplaceId === workplaceId ? 1 : 0;
    const bSpecific = b.workplaceId === workplaceId ? 1 : 0;
    if (aSpecific !== bSpecific) return bSpecific - aSpecific;
    return b.from.localeCompare(a.from);
  });

  return matching[0];
}

export function lateDeduction(
  rule: LateRule,
  lateMin: number,
  hourlyRate: number,
  shiftGross = 0,
): number {
  if (lateMin <= 0) return 0;
  switch (rule.type) {
    case 'none':
    case 'per_minute':
      return 0;
    case 'round_up_15': {
      const blocks = Math.ceil(lateMin / 15);
      const extraUnpaidMin = blocks * 15 - lateMin;
      return round2((extraUnpaidMin / 60) * hourlyRate);
    }
    case 'fixed_penalty':
      return round2(rule.amount);
    case 'percent':
      return round2((shiftGross * rule.percent) / 100);
    default:
      return 0;
  }
}

export function calcPay(
  segs: PaySegment[],
  rates: EffectiveRate[],
  rule: LateRule = { type: 'per_minute' },
  opts: { includeFlagged?: boolean; nmwHourly?: number } = {},
) {
  const includeFlagged = opts.includeFlagged ?? false;
  const usable = segs.filter(
    (s) => s.status !== 'rejected' && (includeFlagged || s.status !== 'flagged'),
  );

  const lines = usable.map((s) => {
    const r = pickRate(rates, s.workplaceId, s.date);
    const gross = round2((s.workedMin / 60) * r.hourly);
    const late = lateDeduction(rule, s.lateMin, r.hourly, gross);
    return { ...s, rate: r.hourly, gross, late };
  });

  const breakdownMap = new Map<
    string,
    { workplaceId: string; workplaceName?: string; rate: number; minutes: number; amount: number }
  >();

  for (const l of lines) {
    const key = `${l.workplaceId}:${l.rate}`;
    const prev = breakdownMap.get(key);
    if (prev) {
      prev.minutes += l.workedMin;
      prev.amount = round2(prev.amount + l.gross);
    } else {
      breakdownMap.set(key, {
        workplaceId: l.workplaceId,
        workplaceName: l.workplaceName,
        rate: l.rate,
        minutes: l.workedMin,
        amount: l.gross,
      });
    }
  }

  const minutes = lines.reduce((acc, l) => acc + l.workedMin, 0);
  const lateMinutes = lines.reduce((acc, l) => acc + l.lateMin, 0);
  const gross = round2(lines.reduce((acc, l) => acc + l.gross, 0));
  const totalLateDeduction = round2(lines.reduce((acc, l) => acc + l.late, 0));
  const net = round2(gross - totalLateDeduction);

  const nmwFloor = opts.nmwHourly ?? 12.21; // UK National Living Wage reference
  const effectiveHourly = minutes > 0 ? net / (minutes / 60) : nmwFloor;
  const belowNmw = minutes > 0 && effectiveHourly < nmwFloor;

  return {
    minutes,
    lateMinutes,
    gross,
    lateDeduction: totalLateDeduction,
    net,
    belowNmw,
    breakdown: Array.from(breakdownMap.values()),
  };
}
