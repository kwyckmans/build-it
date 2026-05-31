import { describe, test, expect } from 'bun:test';
import { hasCycle, validateTask } from './tasks';
import type { Task } from '../../shared/types';

function makeTask(id: string, dependsOn: string[] = []): Task {
  return {
    id,
    title: id,
    startYear: 2026,
    recurrence: { kind: 'eenmalig' },
    currency: 'EUR',
    status: 'gepland',
    dependsOn,
  };
}

describe('hasCycle', () => {
  test('no cycle when deps is empty', () => {
    const tasks = [makeTask('a'), makeTask('b')];
    expect(hasCycle('a', [], tasks)).toBe(false);
  });

  test('no cycle — linear chain: c depends on b, b depends on a', () => {
    const tasks = [makeTask('a'), makeTask('b', ['a']), makeTask('c', ['b'])];
    expect(hasCycle('c', ['b'], tasks)).toBe(false);
  });

  test('direct cycle — a depends on b, b tries to depend on a', () => {
    const tasks = [makeTask('a', ['b']), makeTask('b')];
    expect(hasCycle('b', ['a'], tasks)).toBe(true);
  });

  test('indirect cycle — a→b, b→c, c tries to depend on a', () => {
    const tasks = [makeTask('a', ['b']), makeTask('b', ['c']), makeTask('c')];
    expect(hasCycle('c', ['a'], tasks)).toBe(true);
  });

  test('self-loop — task tries to depend on itself', () => {
    const tasks = [makeTask('a')];
    expect(hasCycle('a', ['a'], tasks)).toBe(true);
  });
});

describe('validateTask', () => {
  test('passes for valid task with no special fields', () => {
    expect(validateTask({ startYear: 2026 }, [], 'x')).toBeNull();
  });

  test('passes when endYear equals startYear', () => {
    expect(validateTask({ startYear: 2026, endYear: 2026 }, [], 'x')).toBeNull();
  });

  test('rejects endYear < startYear', () => {
    const result = validateTask({ startYear: 2028, endYear: 2026 }, [], 'x');
    expect(result).not.toBeNull();
    expect(result).toContain('eindjaar');
  });

  test('rejects negative estimatedCost', () => {
    const result = validateTask({ estimatedCost: -100 }, [], 'x');
    expect(result).not.toBeNull();
    expect(result).toContain('negatief');
  });

  test('allows zero estimatedCost', () => {
    expect(validateTask({ estimatedCost: 0 }, [], 'x')).toBeNull();
  });

  test('allows non-multiples-of-100 estimatedCost', () => {
    expect(validateTask({ estimatedCost: 10 }, [], 'x')).toBeNull();
    expect(validateTask({ estimatedCost: 50 }, [], 'x')).toBeNull();
    expect(validateTask({ estimatedCost: 150 }, [], 'x')).toBeNull();
  });

  test('rejects dependsOn with unknown ID', () => {
    const tasks = [makeTask('known')];
    const result = validateTask({ dependsOn: ['unknown'] }, tasks, 'x');
    expect(result).not.toBeNull();
    expect(result).toContain('bestaat niet');
  });

  test('rejects dependency that creates a cycle', () => {
    const tasks = [makeTask('a', ['b']), makeTask('b')];
    const result = validateTask({ dependsOn: ['a'] }, tasks, 'b');
    expect(result).not.toBeNull();
    expect(result).toContain('kringverwijzing');
  });

  test('passes valid dependsOn with known IDs and no cycle', () => {
    const tasks = [makeTask('a'), makeTask('b')];
    expect(validateTask({ dependsOn: ['a'] }, tasks, 'b')).toBeNull();
  });
});
