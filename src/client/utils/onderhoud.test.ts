import { describe, test, expect } from 'bun:test';
import { groupMaintenanceTasks } from './onderhoud';
import type { Task, HistoryEntry } from '../../shared/types';

const CY = 2026; // fixed current year for deterministic tests

function makeTask(overrides: Partial<Task> & { id: string }): Task {
  return {
    title: 'Test taak',
    startYear: 2020,
    recurrence: { kind: 'terugkerend', intervalJaar: 5 },
    currency: 'EUR',
    status: 'gepland',
    ...overrides,
  };
}

function makeEntry(taskId: string, jaar: number, maand?: number): HistoryEntry {
  return {
    id: `h-${taskId}-${jaar}`,
    taskId,
    title: 'Test taak',
    completedAt: { jaar, maand },
  };
}

describe('groupMaintenanceTasks', () => {
  test('excludes non-recurring tasks', () => {
    const task = makeTask({ id: 't1', recurrence: { kind: 'eenmalig' } });
    const result = groupMaintenanceTasks([task], [], CY);
    expect(result.achterstallig).toHaveLength(0);
    expect(result.ditJaar).toHaveLength(0);
    expect(result.aankomend).toHaveLength(0);
  });

  test('never-done task uses startYear as volgendJaar', () => {
    const task = makeTask({ id: 't1', startYear: 2020, recurrence: { kind: 'terugkerend', intervalJaar: 5 } });
    const result = groupMaintenanceTasks([task], [], CY);
    expect(result.achterstallig).toHaveLength(1);
    expect(result.achterstallig[0]!.volgendJaar).toBe(2020);
    expect(result.achterstallig[0]!.lastEntry).toBeUndefined();
  });

  test('once-done task: volgendJaar = completedAt.jaar + intervalJaar', () => {
    const task = makeTask({ id: 't1', startYear: 2020, recurrence: { kind: 'terugkerend', intervalJaar: 5 } });
    const entry = makeEntry('t1', 2022);
    const result = groupMaintenanceTasks([task], [entry], CY);
    expect(result.aankomend).toHaveLength(1);
    expect(result.aankomend[0]!.volgendJaar).toBe(2027);
    expect(result.aankomend[0]!.lastEntry).toEqual(entry);
  });

  test('picks most recent history entry when multiple exist', () => {
    const task = makeTask({ id: 't1', startYear: 2015, recurrence: { kind: 'terugkerend', intervalJaar: 5 } });
    const older = makeEntry('t1', 2015);
    const newer = makeEntry('t1', 2021);
    const result = groupMaintenanceTasks([task], [older, newer], CY);
    expect(result.ditJaar).toHaveLength(1);
    expect(result.ditJaar[0]!.lastEntry).toEqual(newer);
  });

  test('uses maand as tiebreaker when jaar is equal', () => {
    const task = makeTask({ id: 't1', startYear: 2015, recurrence: { kind: 'terugkerend', intervalJaar: 5 } });
    const earlyMonth = makeEntry('t1', 2020, 3);
    const lateMonth = makeEntry('t1', 2020, 11);
    const result = groupMaintenanceTasks([task], [earlyMonth, lateMonth], CY);
    expect(result.achterstallig).toHaveLength(1);
    expect(result.achterstallig[0]!.lastEntry).toEqual(lateMonth);
  });

  test('groups correctly: past → achterstallig, current → ditJaar, future → aankomend', () => {
    const t1 = makeTask({ id: 't1', startYear: 2020, recurrence: { kind: 'terugkerend', intervalJaar: 5 } });
    const t2 = makeTask({ id: 't2', startYear: 2021, recurrence: { kind: 'terugkerend', intervalJaar: 5 } });
    const t3 = makeTask({ id: 't3', startYear: 2022, recurrence: { kind: 'terugkerend', intervalJaar: 5 } });
    const h2 = makeEntry('t2', 2021);
    const h3 = makeEntry('t3', 2022);
    const result = groupMaintenanceTasks([t1, t2, t3], [h2, h3], CY);
    expect(result.achterstallig.map(i => i.task.id)).toEqual(['t1']);
    expect(result.ditJaar.map(i => i.task.id)).toEqual(['t2']);
    expect(result.aankomend.map(i => i.task.id)).toEqual(['t3']);
  });

  test('history entries for other tasks are ignored', () => {
    const task = makeTask({ id: 't1', startYear: 2020, recurrence: { kind: 'terugkerend', intervalJaar: 5 } });
    const unrelated = makeEntry('t-other', 2023);
    const result = groupMaintenanceTasks([task], [unrelated], CY);
    expect(result.achterstallig).toHaveLength(1);
    expect(result.achterstallig[0]!.lastEntry).toBeUndefined();
  });
});
