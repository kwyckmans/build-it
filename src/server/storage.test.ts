import { describe, test, expect, beforeEach, afterEach } from 'bun:test';
import { rmSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';

const TEST_DIR = `/tmp/huisplanner-test-${process.pid}`;
process.env.DATA_DIR = TEST_DIR;

// Dynamic import so the env var is set before the module initialises
const { readData, writeData, defaultData } = await import('./storage');

describe('storage', () => {
  beforeEach(() => {
    mkdirSync(TEST_DIR, { recursive: true });
  });

  afterEach(() => {
    rmSync(TEST_DIR, { recursive: true, force: true });
  });

  test('readData returns defaultData when no file exists', () => {
    const data = readData();
    expect(data.schemaVersion).toBe(1);
    expect(data.tasks).toEqual([]);
    expect(data.history).toEqual([]);
    expect(data.settings.inflatiePercentage).toBe(3);
    expect(data.settings.tijdlijnHorizon).toBe(5);
  });

  test('writeData → readData round-trips correctly', () => {
    const original = defaultData();
    original.tasks.push({
      id: 'abc123',
      title: 'Test taak',
      startYear: 2026,
      recurrence: { kind: 'eenmalig' },
      currency: 'EUR',
      status: 'gepland',
    });
    writeData(original);

    const loaded = readData();
    expect(loaded.tasks).toHaveLength(1);
    expect(loaded.tasks[0]!.id).toBe('abc123');
    expect(loaded.tasks[0]!.title).toBe('Test taak');
    expect(loaded.settings.inflatiePercentage).toBe(3);
  });

  test('readData throws on schema version mismatch', () => {
    mkdirSync(TEST_DIR, { recursive: true });
    writeFileSync(
      `${TEST_DIR}/app.json`,
      JSON.stringify({ schemaVersion: 99, tasks: [], history: [], settings: {} })
    );
    expect(() => readData()).toThrow('Schema version mismatch');
  });

  test('writeData creates timestamped backup of existing file', () => {
    const data = defaultData();
    writeData(data);

    data.settings.inflatiePercentage = 5;
    writeData(data);

    const backups = readdirSync(TEST_DIR).filter(f => f.includes('.bak.'));
    expect(backups.length).toBe(1);
  });

  test('writeData keeps only 5 most recent backups', async () => {
    const data = defaultData();
    for (let i = 0; i < 7; i++) {
      data.settings.inflatiePercentage = i;
      writeData(data);
      await new Promise(r => setTimeout(r, 1100)); // ensure distinct second-level timestamps
    }

    const backups = readdirSync(TEST_DIR).filter(f => f.includes('.bak.'));
    expect(backups.length).toBe(5);
  });
});
