import { describe, expect, it } from 'vitest';
import { haversineDistanceM, isAccuracyAcceptable, isWithinGeofence } from '@/lib/geo';
import { formatHM, isOvernightTime, shiftDurationMinutes, toDecimalHours } from '@/lib/time';

describe('lib/geo', () => {
  it('calculates haversine distance accurately', () => {
    // Same point -> 0m
    expect(haversineDistanceM(51.5049, -0.0195, 51.5049, -0.0195)).toBe(0);
    // ~111m per 0.001 deg lat
    const d = haversineDistanceM(51.5049, -0.0195, 51.5059, -0.0195);
    expect(d).toBeGreaterThan(100);
    expect(d).toBeLessThan(120);
  });

  it('applies boundary tolerance capped at 25m', () => {
    expect(isWithinGeofence(115, 100, 20)).toBe(true);
    expect(isWithinGeofence(130, 100, 50)).toBe(false); // 100 + 25 = 125
    expect(isAccuracyAcceptable(80, 100)).toBe(true);
    expect(isAccuracyAcceptable(150, 100)).toBe(false);
  });
});

describe('lib/time', () => {
  it('formats h:mm and decimal hours', () => {
    expect(formatHM(455)).toBe('7:35');
    expect(toDecimalHours(450)).toBe(7.5);
  });

  it('handles overnight shift durations', () => {
    expect(isOvernightTime('22:00', '06:00')).toBe(true);
    expect(shiftDurationMinutes('22:00', '06:00', 30)).toBe(450);
  });
});
