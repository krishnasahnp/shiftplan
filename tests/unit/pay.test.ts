import { describe, expect, it } from 'vitest';
import { calcPay, lateDeduction, pickRate } from '@/lib/pay';

describe('lib/pay', () => {
  it('prefers workplace-specific rate over default and latest effective_from', () => {
    const rates = [
      { workplaceId: null, hourly: 12.5, from: '2026-01-01' },
      { workplaceId: null, hourly: 13.5, from: '2026-06-01' },
      { workplaceId: 'wp-1', hourly: 15.0, from: '2026-03-01' },
    ];
    expect(pickRate(rates, 'wp-1', '2026-07-01').hourly).toBe(15.0);
    expect(pickRate(rates, 'wp-2', '2026-07-01').hourly).toBe(13.5);
    expect(pickRate(rates, 'wp-2', '2026-02-01').hourly).toBe(12.5);
  });

  it('excludes rejected and optionally excludes flagged attendance', () => {
    const segs = [
      { date: '2026-12-01', workplaceId: 'wp-1', workedMin: 480, lateMin: 0, status: 'approved' as const },
      { date: '2026-12-02', workplaceId: 'wp-1', workedMin: 480, lateMin: 0, status: 'flagged' as const },
      { date: '2026-12-03', workplaceId: 'wp-1', workedMin: 480, lateMin: 0, status: 'rejected' as const },
    ];
    const rates = [{ workplaceId: null, hourly: 15.0, from: '2026-01-01' }];

    const excl = calcPay(segs, rates, { type: 'per_minute' }, { includeFlagged: false });
    expect(excl.minutes).toBe(480);
    expect(excl.gross).toBe(120);

    const incl = calcPay(segs, rates, { type: 'per_minute' }, { includeFlagged: true });
    expect(incl.minutes).toBe(960);
    expect(incl.gross).toBe(240);
  });

  it('computes late deductions for round_up_15 and fixed_penalty', () => {
    expect(lateDeduction({ type: 'per_minute' }, 10, 12)).toBe(0);
    expect(lateDeduction({ type: 'round_up_15' }, 10, 12)).toBe(1); // 5 extra min @ £12/h = £1
    expect(lateDeduction({ type: 'fixed_penalty', amount: 5 }, 10, 12)).toBe(5);
  });

  it('flags NMW warning when deductions drop effective rate below threshold', () => {
    const res = calcPay(
      [{ date: '2026-12-01', workplaceId: 'wp-1', workedMin: 60, lateMin: 10, status: 'approved' }],
      [{ workplaceId: null, hourly: 12.5, from: '2026-01-01' }],
      { type: 'fixed_penalty', amount: 5 },
      { nmwHourly: 12.21 },
    );
    expect(res.net).toBe(7.5);
    expect(res.belowNmw).toBe(true);
  });
});
