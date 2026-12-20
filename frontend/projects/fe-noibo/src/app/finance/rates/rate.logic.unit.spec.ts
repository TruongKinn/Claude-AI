import { describe, expect, it } from 'vitest';
import { checkRateCsvFile, daysBetween, isCarryOverRate, isRateStale } from './rate.logic';

describe('rate carry-over', () => {
  it('flags a rate carried over from an earlier date', () => {
    expect(isCarryOverRate({ isCarriedOver: true })).toBe(true);
    expect(isCarryOverRate({ isCarriedOver: false })).toBe(false);
    expect(isCarryOverRate(null)).toBe(false);
  });
});

describe('rate staleness', () => {
  it('counts whole days between two dates', () => {
    expect(daysBetween('2026-12-16', '2026-12-18')).toBe(2);
  });

  it('is stale when the latest rate is older than the threshold', () => {
    expect(isRateStale('2026-12-16', '2026-12-18')).toBe(true);
    expect(isRateStale('2026-12-18', '2026-12-18')).toBe(false);
  });

  it('is stale when no rate has ever been recorded', () => {
    expect(isRateStale(null, '2026-12-18')).toBe(true);
  });
});

describe('checkRateCsvFile', () => {
  it('accepts a small CSV and rejects other files', () => {
    expect(checkRateCsvFile({ name: 'exchange-rates.csv', size: 1024 })).toBeNull();
    expect(checkRateCsvFile({ name: 'exchange-rates.xlsx', size: 1024 })).toBe('NOT_CSV');
    expect(checkRateCsvFile({ name: 'exchange-rates.csv', size: 0 })).toBe('EMPTY');
    expect(checkRateCsvFile({ name: 'exchange-rates.csv', size: 6 * 1024 * 1024 })).toBe('TOO_LARGE');
  });
});
