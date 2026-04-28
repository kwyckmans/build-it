import { describe, test, expect } from 'bun:test';
import { inflatieData, formatEur } from './inflation';
import type { Settings } from '../../shared/types';

const s3: Settings = { inflatiePercentage: 3, tijdlijnHorizon: 5 };
const CURRENT_YEAR = new Date().getFullYear();

describe('inflatieData', () => {
  test('current year: factor 1, pct 0, no adjustment', () => {
    const d = inflatieData(CURRENT_YEAR, s3);
    expect(d.factor).toBeCloseTo(1, 10);
    expect(d.pct).toBe(0);
    expect(d.gecorrigeerd(1000)).toBe(1000);
  });

  test('one year ahead at 3%: gecorrigeerd rounds correctly', () => {
    const d = inflatieData(CURRENT_YEAR + 1, s3);
    expect(d.gecorrigeerd(1000)).toBe(1030);
    expect(d.pct).toBe(3);
  });

  test('two years ahead at 3%: compounding (1000 * 1.03^2 → 1061)', () => {
    const d = inflatieData(CURRENT_YEAR + 2, s3);
    expect(d.gecorrigeerd(1000)).toBe(1061);
    expect(d.pct).toBe(6);
  });

  test('past year: factor 1, no deflation', () => {
    const d = inflatieData(CURRENT_YEAR - 1, s3);
    expect(d.factor).toBe(1);
    expect(d.pct).toBe(0);
    expect(d.gecorrigeerd(1000)).toBe(1000);
  });

  test('0% inflation: returns base cost unchanged', () => {
    const s0: Settings = { inflatiePercentage: 0, tijdlijnHorizon: 5 };
    const d = inflatieData(CURRENT_YEAR + 3, s0);
    expect(d.gecorrigeerd(5000)).toBe(5000);
    expect(d.pct).toBe(0);
  });
});

describe('formatEur', () => {
  test('formats with nl-NL locale and no decimals', () => {
    // The nl-NL locale formats 4500 as "€ 4.500"
    expect(formatEur(4500)).toMatch(/4\.500/);
    expect(formatEur(4500)).toMatch(/€/);
  });

  test('rounds at the formatting stage', () => {
    // 1000.7 → "€ 1.001" (maximumFractionDigits: 0)
    expect(formatEur(1000.7)).toMatch(/1\.001/);
  });
});
