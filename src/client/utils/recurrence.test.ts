import { describe, test, expect } from 'bun:test';
import { expandRecurring } from './recurrence';
import type { Task, HistoryEntry, Settings } from '../../shared/types';

const settings: Settings = { inflatiePercentage: 3, tijdlijnHorizon: 5 };
const CY = new Date().getFullYear();

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'x',
    title: 'Test',
    startYear: CY,
    recurrence: { kind: 'terugkerend', intervalJaar: 1 },
    currency: 'EUR',
    status: 'gepland',
    ...overrides,
  };
}

describe('expandRecurring', () => {
  test('skips one-off tasks', () => {
    const task = makeTask({ recurrence: { kind: 'eenmalig' } });
    expect(expandRecurring([task], [], settings)).toHaveLength(0);
  });

  test('emits one occurrence per year within horizon', () => {
    const task = makeTask({ startYear: CY });
    const result = expandRecurring([task], [], settings);
    // CY, CY+1, ..., CY+tijdlijnHorizon = 6 occurrences
    expect(result).toHaveLength(settings.tijdlijnHorizon + 1);
  });

  test('respects endYear', () => {
    const task = makeTask({ startYear: CY, endYear: CY + 2 });
    const result = expandRecurring([task], [], settings);
    expect(result).toHaveLength(3);
    expect(result.map(o => o.year)).toEqual([CY, CY + 1, CY + 2]);
  });

  test('interval 2: only even offsets from startYear', () => {
    const task = makeTask({ startYear: CY, recurrence: { kind: 'terugkerend', intervalJaar: 2 } });
    const result = expandRecurring([task], [], settings);
    expect(result.every(o => (o.year - CY) % 2 === 0)).toBe(true);
  });

  test('virtualId is taskId:year', () => {
    const task = makeTask({ id: 'abc' });
    const result = expandRecurring([task], [], settings);
    expect(result[0]!.virtualId).toBe(`abc:${CY}`);
  });

  test('status "gedaan" when matching history entry exists', () => {
    const task = makeTask({ id: 'x' });
    const history: HistoryEntry[] = [{ id: 'h1', taskId: 'x', title: 'Test', completedAt: { jaar: CY } }];
    const occ = expandRecurring([task], history, settings).find(o => o.year === CY)!;
    expect(occ.status).toBe('gedaan');
    expect(occ.completedEntry).toBeDefined();
  });

  test('status "gemist" for past year with no history', () => {
    const task = makeTask({ startYear: CY - 2, id: 'x' });
    const result = expandRecurring([task], [], settings);
    const past = result.find(o => o.year === CY - 1)!;
    expect(past.status).toBe('gemist');
  });

  test('current year, task.status "bezig" → occurrence status "bezig"', () => {
    const task = makeTask({ status: 'bezig' });
    const occ = expandRecurring([task], [], settings).find(o => o.year === CY)!;
    expect(occ.status).toBe('bezig');
  });

  test('current year, task.status "gepland" → occurrence status "gepland"', () => {
    const task = makeTask({ status: 'gepland' });
    const occ = expandRecurring([task], [], settings).find(o => o.year === CY)!;
    expect(occ.status).toBe('gepland');
  });

  test('future year with no history → "gepland"', () => {
    const task = makeTask();
    const occ = expandRecurring([task], [], settings).find(o => o.year === CY + 2)!;
    expect(occ.status).toBe('gepland');
  });

  test('history match uses both taskId AND jaar — wrong taskId does not match', () => {
    const task = makeTask({ id: 'x' });
    // entry has different taskId — should NOT match
    const history: HistoryEntry[] = [{ id: 'h1', taskId: 'y', title: 'Other', completedAt: { jaar: CY } }];
    const occ = expandRecurring([task], history, settings).find(o => o.year === CY)!;
    expect(occ.status).not.toBe('gedaan');
  });

  test('history entry with no taskId is not matched', () => {
    const task = makeTask({ id: 'x' });
    const history: HistoryEntry[] = [{ id: 'h1', title: 'Ongepland', completedAt: { jaar: CY } }];
    const occ = expandRecurring([task], history, settings).find(o => o.year === CY)!;
    expect(occ.status).not.toBe('gedaan');
  });
});
