# Phase 5 — History and Maintenance Views Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Geschiedenis (history) and Onderhoud (maintenance) views so both are fully functional end-to-end.

**Architecture:** Two new view components (`Geschiedenis.tsx`, `Onderhoud.tsx`) wired into the existing hash router in `app.tsx`. The maintenance grouping logic is extracted into a tested utility (`onderhoud.ts`) since it involves non-trivial date arithmetic. The Geschiedenis view fetches both `/api/history` and `/api/tasks` (needed to resolve task titles and orphan detection). All server-side CRUD for history already exists.

**Tech Stack:** Preact + JSX, plain `fetch`, existing `ConfirmModal`, `formatEur`, `MONTH_ABBR`, `ui` i18n object.

---

## File Map

| Action | Path | Purpose |
|--------|------|---------|
| Create | `src/client/utils/onderhoud.ts` | Maintenance grouping logic (pure function) |
| Create | `src/client/utils/onderhoud.test.ts` | Tests for grouping logic |
| Create | `src/client/views/Geschiedenis.tsx` | History list view |
| Create | `src/client/views/Onderhoud.tsx` | Maintenance schedule view |
| Modify | `src/client/app.tsx` | Wire views into router |
| Modify | `src/client/utils/i18n.ts` | Add missing strings |

---

### Task 1: Maintenance grouping utility + tests

**Files:**
- Create: `src/client/utils/onderhoud.ts`
- Create: `src/client/utils/onderhoud.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
// src/client/utils/onderhoud.test.ts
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
    // startYear 2020, interval 5 → volgendJaar 2020. CY=2026, so 2020 < 2026 → achterstallig
    const task = makeTask({ id: 't1', startYear: 2020, recurrence: { kind: 'terugkerend', intervalJaar: 5 } });
    const result = groupMaintenanceTasks([task], [], CY);
    expect(result.achterstallig).toHaveLength(1);
    expect(result.achterstallig[0]!.volgendJaar).toBe(2020);
    expect(result.achterstallig[0]!.lastEntry).toBeUndefined();
  });

  test('once-done task: volgendJaar = completedAt.jaar + intervalJaar', () => {
    const task = makeTask({ id: 't1', startYear: 2020, recurrence: { kind: 'terugkerend', intervalJaar: 5 } });
    const entry = makeEntry('t1', 2022);
    // volgendJaar = 2022 + 5 = 2027, CY=2026, so 2027 > 2026 → aankomend
    const result = groupMaintenanceTasks([task], [entry], CY);
    expect(result.aankomend).toHaveLength(1);
    expect(result.aankomend[0]!.volgendJaar).toBe(2027);
    expect(result.aankomend[0]!.lastEntry).toEqual(entry);
  });

  test('picks most recent history entry when multiple exist', () => {
    const task = makeTask({ id: 't1', startYear: 2015, recurrence: { kind: 'terugkerend', intervalJaar: 5 } });
    const older = makeEntry('t1', 2015);
    const newer = makeEntry('t1', 2021);
    // most recent = 2021, volgendJaar = 2021 + 5 = 2026 = CY → ditJaar
    const result = groupMaintenanceTasks([task], [older, newer], CY);
    expect(result.ditJaar).toHaveLength(1);
    expect(result.ditJaar[0]!.lastEntry).toEqual(newer);
  });

  test('uses maand as tiebreaker when jaar is equal', () => {
    const task = makeTask({ id: 't1', startYear: 2015, recurrence: { kind: 'terugkerend', intervalJaar: 5 } });
    const earlyMonth = makeEntry('t1', 2020, 3);
    const lateMonth = makeEntry('t1', 2020, 11);
    // most recent = 2020 maand 11, volgendJaar = 2020 + 5 = 2025 < 2026 → achterstallig
    const result = groupMaintenanceTasks([task], [earlyMonth, lateMonth], CY);
    expect(result.achterstallig).toHaveLength(1);
    expect(result.achterstallig[0]!.lastEntry).toEqual(lateMonth);
  });

  test('groups correctly: past → achterstallig, current → ditJaar, future → aankomend', () => {
    const t1 = makeTask({ id: 't1', startYear: 2020, recurrence: { kind: 'terugkerend', intervalJaar: 5 } });
    const t2 = makeTask({ id: 't2', startYear: 2021, recurrence: { kind: 'terugkerend', intervalJaar: 5 } });
    const t3 = makeTask({ id: 't3', startYear: 2022, recurrence: { kind: 'terugkerend', intervalJaar: 5 } });
    // t1: no history → volgendJaar = 2020 → achterstallig
    // t2: done in 2021 → volgendJaar = 2021+5=2026 = CY → ditJaar
    // t3: done in 2022 → volgendJaar = 2022+5=2027 > CY → aankomend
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
    // no entry for t1 → volgendJaar = 2020 → achterstallig
    const result = groupMaintenanceTasks([task], [unrelated], CY);
    expect(result.achterstallig).toHaveLength(1);
    expect(result.achterstallig[0]!.lastEntry).toBeUndefined();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd /home/fristi/Projects/build-it && bun test src/client/utils/onderhoud.test.ts 2>&1 | head -20
```

Expected: error — module not found or tests fail.

- [ ] **Step 3: Implement the utility**

```typescript
// src/client/utils/onderhoud.ts
import type { Task, HistoryEntry } from '../../shared/types';

export interface MaintenanceItem {
  task: Task;
  volgendJaar: number;
  lastEntry: HistoryEntry | undefined;
}

export interface MaintenanceGroups {
  achterstallig: MaintenanceItem[];
  ditJaar: MaintenanceItem[];
  aankomend: MaintenanceItem[];
}

export function groupMaintenanceTasks(
  tasks: Task[],
  history: HistoryEntry[],
  currentYear: number,
): MaintenanceGroups {
  const achterstallig: MaintenanceItem[] = [];
  const ditJaar: MaintenanceItem[] = [];
  const aankomend: MaintenanceItem[] = [];

  for (const task of tasks) {
    if (task.recurrence.kind !== 'terugkerend') continue;
    const { intervalJaar } = task.recurrence;

    const entries = history
      .filter(h => h.taskId === task.id)
      .sort((a, b) => {
        if (b.completedAt.jaar !== a.completedAt.jaar) return b.completedAt.jaar - a.completedAt.jaar;
        return (b.completedAt.maand ?? 0) - (a.completedAt.maand ?? 0);
      });
    const lastEntry = entries[0];

    const volgendJaar = lastEntry
      ? lastEntry.completedAt.jaar + intervalJaar
      : task.startYear;

    const item: MaintenanceItem = { task, volgendJaar, lastEntry };

    if (volgendJaar < currentYear) {
      achterstallig.push(item);
    } else if (volgendJaar === currentYear) {
      ditJaar.push(item);
    } else {
      aankomend.push(item);
    }
  }

  return { achterstallig, ditJaar, aankomend };
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd /home/fristi/Projects/build-it && bun test src/client/utils/onderhoud.test.ts
```

Expected: all 7 tests pass.

- [ ] **Step 5: Run full test suite**

```bash
cd /home/fristi/Projects/build-it && bun test
```

Expected: all tests pass (same count as before plus new ones).

- [ ] **Step 6: Commit**

```bash
cd /home/fristi/Projects/build-it && git add src/client/utils/onderhoud.ts src/client/utils/onderhoud.test.ts && git commit -m "feat: add groupMaintenanceTasks utility with tests"
```

---

### Task 2: i18n strings for new views

**Files:**
- Modify: `src/client/utils/i18n.ts`

- [ ] **Step 1: Add missing strings to the `ui` object**

In `src/client/utils/i18n.ts`, append to the `ui` object (before the closing `} as const`):

```typescript
  // Geschiedenis
  delete_entry: 'Invoer verwijderen',
  confirm_delete_entry: 'Weet je het zeker? Deze geschiedenisregel wordt permanent verwijderd.',
  year_label: 'Jaar',
  month_label: 'Maand (optioneel)',
  actual_cost_label: 'Werkelijke kosten (€)',
  log_unplanned_title: 'Ongepland werk loggen',
  // Onderhoud
  overdue: 'Achterstallig',
  this_year_maintenance: 'Dit jaar',
  upcoming: 'Aankomend',
  no_recurring_tasks: 'Geen terugkerende taken gevonden.',
  last_completed: 'Laatst voltooid',
  no_record: 'Geen record',
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd /home/fristi/Projects/build-it && bun build src/client/main.tsx --outdir /tmp/build-check 2>&1 | tail -5
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
cd /home/fristi/Projects/build-it && git add src/client/utils/i18n.ts && git commit -m "feat: add i18n strings for history and maintenance views"
```

---

### Task 3: Geschiedenis view

**Files:**
- Create: `src/client/views/Geschiedenis.tsx`

- [ ] **Step 1: Create the view**

```tsx
// src/client/views/Geschiedenis.tsx
import { useState, useEffect } from 'preact/hooks';
import type { HistoryEntry, Task, HistoryEntryId } from '../../shared/types';
import { ui, MONTH_ABBR } from '../utils/i18n';
import { formatEur } from '../utils/inflation';
import ConfirmModal from '../components/ConfirmModal';

interface LogForm {
  title: string;
  jaar: number;
  maand: string;      // '' = none, else '1'–'12'
  actualCost: string; // '' = none
  notes: string;
}

function emptyLogForm(): LogForm {
  return { title: '', jaar: new Date().getFullYear(), maand: '', actualCost: '', notes: '' };
}

function formatDate(d: { jaar: number; maand?: number }): string {
  if (d.maand) return `${MONTH_ABBR[d.maand - 1]} ${d.jaar}`;
  return String(d.jaar);
}

function formatCostLine(entry: HistoryEntry): string | null {
  if (entry.actualCost == null) return null;
  const actual = formatEur(entry.actualCost);
  if (entry.estimatedCostAdjusted != null) {
    return `${actual} werkelijk / ${formatEur(entry.estimatedCostAdjusted)} geschat (${entry.completedAt.jaar}-geld)`;
  }
  if (entry.estimatedCostBase != null) {
    return `${actual} werkelijk / ${formatEur(entry.estimatedCostBase)} geschat (oorspronkelijk)`;
  }
  return `${actual} werkelijk`;
}

export default function Geschiedenis() {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HistoryEntryId | null>(null);
  const [showLogForm, setShowLogForm] = useState(false);
  const [logForm, setLogForm] = useState<LogForm>(emptyLogForm);
  const [logError, setLogError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch('/api/history').then(r => r.json() as Promise<HistoryEntry[]>),
      fetch('/api/tasks').then(r => r.json() as Promise<Task[]>),
    ])
      .then(([h, t]) => { setEntries(h); setTasks(t); setLoading(false); })
      .catch(() => { setError(ui.load_error); setLoading(false); });
  }, []);

  const taskMap = new Map(tasks.map(t => [t.id, t]));

  const sorted = [...entries].sort((a, b) => {
    if (b.completedAt.jaar !== a.completedAt.jaar) return b.completedAt.jaar - a.completedAt.jaar;
    return (b.completedAt.maand ?? 0) - (a.completedAt.maand ?? 0);
  });

  // Group by year
  const byYear = new Map<number, HistoryEntry[]>();
  for (const entry of sorted) {
    const yr = entry.completedAt.jaar;
    const group = byYear.get(yr) ?? [];
    group.push(entry);
    byYear.set(yr, group);
  }
  const years = [...byYear.keys()].sort((a, b) => b - a);

  async function deleteEntry(id: HistoryEntryId) {
    await fetch(`/api/history/${id}`, { method: 'DELETE' });
    setEntries(prev => prev.filter(e => e.id !== id));
    setDeleteTarget(null);
  }

  async function submitLog(e: Event) {
    e.preventDefault();
    if (!logForm.title.trim()) { setLogError('Titel is verplicht.'); return; }
    setSubmitting(true);
    setLogError(null);
    const maandNum = logForm.maand ? parseInt(logForm.maand, 10) : undefined;
    const costNum = logForm.actualCost ? parseFloat(logForm.actualCost) : undefined;
    const body = {
      title: logForm.title.trim(),
      completedAt: { jaar: logForm.jaar, ...(maandNum ? { maand: maandNum } : {}) },
      ...(costNum != null ? { actualCost: costNum } : {}),
      ...(logForm.notes.trim() ? { notes: logForm.notes.trim() } : {}),
    };
    try {
      const res = await fetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const created = await res.json() as HistoryEntry;
      setEntries(prev => [created, ...prev]);
      setLogForm(emptyLogForm());
      setShowLogForm(false);
    } catch {
      setLogError(ui.save_error);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <p aria-busy="true">Laden…</p>;
  if (error) return <p class="error">{error}</p>;

  return (
    <div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem">
        <h2>Geschiedenis</h2>
        <button onClick={() => { setShowLogForm(s => !s); setLogError(null); }}>
          {showLogForm ? ui.cancel : ui.log_unplanned}
        </button>
      </div>

      {showLogForm && (
        <article style="margin-bottom:1.5rem">
          <h3>{ui.log_unplanned_title}</h3>
          <form onSubmit={submitLog}>
            <label>
              Titel *
              <input
                type="text"
                required
                value={logForm.title}
                onInput={e => setLogForm(f => ({ ...f, title: (e.target as HTMLInputElement).value }))}
              />
            </label>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem">
              <label>
                {ui.year_label}
                <input
                  type="number"
                  required
                  min={2000}
                  max={2100}
                  value={logForm.jaar}
                  onInput={e => setLogForm(f => ({ ...f, jaar: parseInt((e.target as HTMLInputElement).value, 10) || f.jaar }))}
                />
              </label>
              <label>
                {ui.month_label}
                <select
                  value={logForm.maand}
                  onChange={e => setLogForm(f => ({ ...f, maand: (e.target as HTMLSelectElement).value }))}
                >
                  <option value="">—</option>
                  {MONTH_ABBR.map((m, i) => <option key={i} value={String(i + 1)}>{m}</option>)}
                </select>
              </label>
            </div>
            <label>
              {ui.actual_cost_label}
              <input
                type="number"
                min={0}
                step={1}
                value={logForm.actualCost}
                onInput={e => setLogForm(f => ({ ...f, actualCost: (e.target as HTMLInputElement).value }))}
              />
            </label>
            <label>
              {ui.notes}
              <textarea
                value={logForm.notes}
                onInput={e => setLogForm(f => ({ ...f, notes: (e.target as HTMLTextAreaElement).value }))}
              />
            </label>
            {logError && <p class="error">{logError}</p>}
            <footer>
              <button type="button" class="secondary" onClick={() => { setShowLogForm(false); setLogForm(emptyLogForm()); }}>
                {ui.cancel}
              </button>
              <button type="submit" aria-busy={submitting}>
                {ui.add}
              </button>
            </footer>
          </form>
        </article>
      )}

      {entries.length === 0 ? (
        <p>{ui.no_history}</p>
      ) : (
        years.map(year => (
          <section key={year}>
            <h3 style="position:sticky;top:0;background:var(--pico-background-color);padding:.25rem 0">{year}</h3>
            {(byYear.get(year) ?? []).map(entry => {
              const linkedTask = entry.taskId ? taskMap.get(entry.taskId) : undefined;
              const isOrphan = entry.taskId != null && linkedTask == null;
              const costLine = formatCostLine(entry);
              return (
                <article key={entry.id} style="margin-bottom:.75rem">
                  <header style="display:flex;justify-content:space-between;align-items:flex-start">
                    <div>
                      <small>{formatDate(entry.completedAt)}</small>
                      {!entry.taskId && <mark style="margin-left:.5rem">{ui.unplanned}</mark>}
                    </div>
                    <button
                      class="secondary outline"
                      style="padding:.25rem .5rem;font-size:.8rem"
                      onClick={() => setDeleteTarget(entry.id)}
                      aria-label={ui.delete_entry}
                    >
                      ✕
                    </button>
                  </header>
                  <p style="margin:.25rem 0 0">
                    {linkedTask ? (
                      <a href={`#/project/${linkedTask.id}`}>{entry.title}</a>
                    ) : (
                      <strong>{entry.title}</strong>
                    )}
                    {isOrphan && <small style="margin-left:.5rem;color:var(--pico-muted-color)">(verwijderd project)</small>}
                  </p>
                  {costLine && <p style="margin:.25rem 0 0;font-size:.9rem">{costLine}</p>}
                  {entry.notes && <p style="margin:.25rem 0 0;font-size:.9rem;color:var(--pico-muted-color)">{entry.notes}</p>}
                </article>
              );
            })}
          </section>
        ))
      )}

      {deleteTarget && (
        <ConfirmModal
          message={ui.confirm_delete_entry}
          onConfirm={() => deleteEntry(deleteTarget)}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
cd /home/fristi/Projects/build-it && git add src/client/views/Geschiedenis.tsx && git commit -m "feat: add Geschiedenis view with list, delete, and log-unplanned form"
```

---

### Task 4: Onderhoud view

**Files:**
- Create: `src/client/views/Onderhoud.tsx`

- [ ] **Step 1: Create the view**

```tsx
// src/client/views/Onderhoud.tsx
import { useState, useEffect } from 'preact/hooks';
import type { Task, HistoryEntry } from '../../shared/types';
import { ui } from '../utils/i18n';
import { groupMaintenanceTasks } from '../utils/onderhoud';
import type { MaintenanceItem } from '../utils/onderhoud';

// Safe cast: groupMaintenanceTasks only includes tasks with kind === 'terugkerend'
function getInterval(task: Task): number {
  return (task.recurrence as { kind: 'terugkerend'; intervalJaar: number }).intervalJaar;
}

function Group({
  title,
  items,
  renderSub,
}: {
  title: string;
  items: MaintenanceItem[];
  renderSub: (item: MaintenanceItem) => preact.JSX.Element;
}) {
  if (items.length === 0) return null;
  return (
    <section style="margin-bottom:2rem">
      <h3>{title}</h3>
      {items.map(item => (
        <article key={item.task.id} style="margin-bottom:.75rem">
          <a href={`#/project/${item.task.id}`} style="font-weight:bold;text-decoration:none">
            {item.task.title}
          </a>
          {item.task.category && (
            <small style="margin-left:.5rem;color:var(--pico-muted-color)">{item.task.category}</small>
          )}
          {renderSub(item)}
        </article>
      ))}
    </section>
  );
}

export default function Onderhoud() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch('/api/tasks').then(r => r.json() as Promise<Task[]>),
      fetch('/api/history').then(r => r.json() as Promise<HistoryEntry[]>),
    ])
      .then(([t, h]) => { setTasks(t); setHistory(h); setLoading(false); })
      .catch(() => { setError(ui.load_error); setLoading(false); });
  }, []);

  if (loading) return <p aria-busy="true">Laden…</p>;
  if (error) return <p class="error">{error}</p>;

  const currentYear = new Date().getFullYear();
  const groups = groupMaintenanceTasks(tasks, history, currentYear);
  const hasAny =
    groups.achterstallig.length > 0 || groups.ditJaar.length > 0 || groups.aankomend.length > 0;

  if (!hasAny) return (
    <div>
      <h2>Onderhoud</h2>
      <p>{ui.no_recurring_tasks}</p>
    </div>
  );

  return (
    <div>
      <h2>Onderhoud</h2>

      <Group
        title={ui.overdue}
        items={groups.achterstallig}
        renderSub={({ volgendJaar }) => (
          <p style="margin:.25rem 0 0;color:var(--pico-del-color);font-size:.9rem">
            Achterstallig sinds {volgendJaar}
          </p>
        )}
      />

      <Group
        title={ui.this_year_maintenance}
        items={groups.ditJaar}
        renderSub={({ lastEntry }) => (
          <p style="margin:.25rem 0 0;font-size:.9rem">
            Gepland dit jaar{' — '}
            {ui.last_completed}: {lastEntry ? lastEntry.completedAt.jaar : ui.no_record}
          </p>
        )}
      />

      <Group
        title={ui.upcoming}
        items={groups.aankomend}
        renderSub={({ volgendJaar, task }) => (
          <p style="margin:.25rem 0 0;font-size:.9rem;color:var(--pico-muted-color)">
            Volgende: {volgendJaar} — elke {getInterval(task)} jaar
          </p>
        )}
      />
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
cd /home/fristi/Projects/build-it && git add src/client/views/Onderhoud.tsx && git commit -m "feat: add Onderhoud view with grouped recurring task schedule"
```

---

### Task 5: Wire views into router

**Files:**
- Modify: `src/client/app.tsx`

- [ ] **Step 1: Import and render new views**

In `src/client/app.tsx`, add imports after the existing view imports:

```tsx
import Geschiedenis from './views/Geschiedenis';
import Onderhoud from './views/Onderhoud';
```

Replace the placeholder renders in the JSX:

```tsx
{route.kind === 'history' && <Geschiedenis />}
{route.kind === 'maintenance' && <Onderhoud />}
```

(Remove the `<p>Geschiedenis — wordt aangebracht.</p>` and `<p>Onderhoud — wordt aangebracht.</p>` lines.)

- [ ] **Step 2: Run full test suite**

```bash
cd /home/fristi/Projects/build-it && bun test
```

Expected: all tests pass.

- [ ] **Step 3: Commit**

```bash
cd /home/fristi/Projects/build-it && git add src/client/app.tsx && git commit -m "feat: wire Geschiedenis and Onderhoud views into router"
```

---

## Self-Review

### Spec coverage check

| Requirement | Task |
|---|---|
| Geschiedenis: fetch + sort descending + group by year | Task 3 |
| Geschiedenis: date, title, notes, cost comparison, "Ongepland" badge | Task 3 |
| Geschiedenis: orphan handling (taskId exists, task deleted → plain text) | Task 3 |
| Geschiedenis: click title → navigate to project | Task 3 |
| Geschiedenis: delete with confirmation | Task 3 |
| Geschiedenis: "Log ongepland werk" form + POST | Task 3 |
| Cost display: "€X werkelijk / €Y geschat (Z-geld)" with oorspronkelijk fallback | Task 3 |
| Onderhoud: derived from recurring tasks + history | Task 4 |
| Onderhoud: three groups Achterstallig / Dit jaar / Aankomend | Task 1 + 4 |
| Onderhoud: "Achterstallig sinds {jaar}" | Task 4 |
| Onderhoud: "Gepland dit jaar" + "Laatst voltooid" | Task 4 |
| Onderhoud: "Volgende: {jaar}" + interval | Task 4 |
| Onderhoud: click → navigate to project | Task 4 |
| Router wired up | Task 5 |

### Placeholder scan

No TBD/TODO/placeholder steps present. All steps include complete code.

### Type consistency

- `MaintenanceItem` and `MaintenanceGroups` defined in `onderhoud.ts` Task 1, imported identically in Task 4.
- `HistoryEntryId` used for `deleteTarget` state — matches `id` field on `HistoryEntry`.
- Type assertion on `task.recurrence` in Onderhoud view: TypeScript can't narrow through `groupMaintenanceTasks` since the return type doesn't carry the narrowed union. The assertion is safe because `groupMaintenanceTasks` only includes `terugkerend` tasks. A comment on the assertion would be appropriate per CLAUDE.md.

Type assertion is handled via `getInterval(task)` helper in Task 4, with a comment explaining the invariant. No further action needed.
