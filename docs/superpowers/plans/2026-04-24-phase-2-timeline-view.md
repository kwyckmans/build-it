# Phase 2 — Timeline View (Read-Only) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Render the full timeline with all visual features using seeded data; no mutations yet.

**Architecture:** Preact + hash router SPA, built by Bun's bundler into `public/assets/index.js`. Tijdlijn view fetches tasks/history/settings, expands recurring tasks into virtual occurrences, groups by year, and renders TaskCard per item. All Dutch labels come from `i18n.ts`; utility logic is unit-tested before wiring.

**Tech Stack:** Preact 10, Bun bundler, Pico CSS (CDN), plain CSS custom properties, Bun test runner.

---

## File Map

| Action | Path | Responsibility |
|---|---|---|
| Modify | `package.json` | Add bundler to `dev` script |
| Modify | `public/index.html` | Add CSS custom properties + global styles |
| Create | `public/assets/.gitkeep` | Ensure output directory exists |
| Create | `src/client/utils/i18n.ts` | All Dutch label maps + formatting helpers |
| Create | `src/client/utils/datum.ts` | FuzzyDate → string formatting |
| Create | `src/client/utils/inflatie.ts` | Inflation factor calc + EUR formatter |
| Create | `src/client/utils/duur.ts` | Dutch duration string parser + span warning |
| Create | `src/client/utils/herhaling.ts` | Recurring task → VirtualOccurrence expansion |
| Create | `src/client/utils/inflatie.test.ts` | Tests for inflatie |
| Create | `src/client/utils/duur.test.ts` | Tests for duur |
| Create | `src/client/utils/herhaling.test.ts` | Tests for herhaling |
| Create | `src/client/index.tsx` | Preact entry point |
| Create | `src/client/app.tsx` | Hash router + nav shell |
| Create | `src/client/components/TaskCard.tsx` | Task card with all visual features |
| Create | `src/client/components/YearBlock.tsx` | Year section with header + card grid |
| Create | `src/client/views/Tijdlijn.tsx` | Timeline view: fetch, expand, sort, render |

---

## Task 1: Bundler config + CSS setup

**Files:**
- Modify: `package.json`
- Modify: `public/index.html`
- Create: `public/assets/.gitkeep`

- [ ] **Step 1: Update dev script in package.json**

Replace the `dev` script to run bundler in background then start server:

```json
{
  "name": "huisplanner",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "bun build --watch src/client/index.tsx --outdir public/assets --target browser & bun run src/server/index.ts",
    "build": "bun build src/client/index.tsx --outdir public/assets --target browser",
    "test": "bun test"
  },
  "dependencies": {
    "preact": "^10.26.5"
  },
  "devDependencies": {
    "@types/bun": "latest"
  }
}
```

- [ ] **Step 2: Create public/assets directory placeholder**

```bash
touch /home/fristi/Projects/build-it/public/assets/.gitkeep
```

- [ ] **Step 3: Add CSS custom properties and global styles to public/index.html**

Replace `public/index.html` with:

```html
<!doctype html>
<html lang="nl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Huisplanner</title>
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@picocss/pico@2/css/pico.min.css" />
    <style>
      :root {
        --priority-kritiek: #d93a3a;
        --priority-hoog: #e58a00;
        --priority-middel: #2d6cdf;
        --priority-laag: #6b8a6a;
      }

      nav ul { display: flex; gap: 1.5rem; list-style: none; padding: 0; margin: 0; }
      nav ul li { margin: 0; }

      .tijdlijn { padding-top: 1rem; }

      .year-block { margin-bottom: 2.5rem; }

      .year-header {
        display: flex;
        align-items: baseline;
        gap: 1rem;
        margin-bottom: 1rem;
        border-bottom: 1px solid var(--pico-muted-border-color);
        padding-bottom: 0.5rem;
      }
      .year-header h2 { margin: 0; display: flex; align-items: center; gap: 0.5rem; }
      .year-cost { font-size: 0.9em; }
      .span-warning--amber { color: var(--priority-hoog); font-size: 0.85em; }
      .span-warning--red { color: var(--priority-kritiek); font-size: 0.85em; }

      .task-list {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
        gap: 0.75rem;
      }

      .task-card {
        position: relative;
        padding: 0.75rem 0.75rem 0.75rem 1rem;
        border-radius: var(--pico-border-radius);
        border: 1px solid var(--pico-muted-border-color);
        border-left: 3px solid transparent;
        background: var(--pico-card-background-color);
      }
      .task-card[style*="--card-accent"] { border-left-color: var(--card-accent); }
      .task-card--idea {
        opacity: 0.38;
        filter: grayscale(0.5);
        border-style: dashed;
        border-left-style: dashed;
      }
      .task-card--faded { opacity: 0.55; }

      .priority-dot {
        position: absolute;
        top: 0.6rem;
        right: 0.6rem;
        width: 9px;
        height: 9px;
        border-radius: 50%;
        flex-shrink: 0;
      }

      .task-title { display: block; font-weight: bold; margin-bottom: 0.25rem; padding-right: 1.25rem; }

      .task-description {
        font-size: 0.85em;
        margin: 0 0 0.35rem;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        opacity: 0.75;
      }

      .task-tags {
        display: flex;
        flex-wrap: wrap;
        gap: 0.25rem;
        margin-bottom: 0.35rem;
      }
      .tag {
        font-size: 0.75em;
        padding: 0.1em 0.45em;
        background: var(--pico-code-background-color, #f0f0f0);
        border-radius: 3px;
        white-space: nowrap;
      }
      .inflation-pct { color: var(--priority-hoog); font-weight: bold; }

      .task-deps { font-size: 0.8em; margin-bottom: 0.35rem; opacity: 0.8; }
      .dep-ref { display: block; }
      .dep-ref--bold { font-weight: bold; }

      .status-badge {
        display: inline-block;
        font-size: 0.72em;
        padding: 0.15em 0.5em;
        border-radius: 3px;
        background: var(--pico-secondary-background, #e8e8e8);
      }

      .no-tasks { font-size: 0.9em; opacity: 0.6; font-style: italic; }
    </style>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/assets/index.js"></script>
  </body>
</html>
```

- [ ] **Step 4: Verify directory structure**

```bash
ls public/assets/
```

Expected: `.gitkeep` present.

- [ ] **Step 5: Commit**

```bash
git add package.json public/index.html public/assets/.gitkeep
git commit -m "feat: bundler script + CSS custom properties"
```

---

## Task 2: i18n.ts + datum.ts

**Files:**
- Create: `src/client/utils/i18n.ts`
- Create: `src/client/utils/datum.ts`

No tests — pure lookup tables and trivial formatting.

- [ ] **Step 1: Create src/client/utils/i18n.ts**

```typescript
import type { Status, Priority, Execution } from '../../shared/types';

export const statusLabel: Record<Status, string> = {
  gepland: 'Gepland',
  bezig: 'Bezig',
  'grotendeels-klaar': 'Grotendeels klaar',
  gedaan: 'Gedaan',
  overgeslagen: 'Overgeslagen',
  idee: 'Idee',
};

export const priorityLabel: Record<Priority, string> = {
  kritiek: 'Kritiek',
  hoog: 'Hoog',
  middel: 'Middel',
  laag: 'Laag',
};

export const executionLabel: Record<Execution, string> = {
  zelf: 'Zelf',
  aannemer: 'Aannemer',
  gemengd: 'Zelf + aannemer',
};

// Includes OccurrenceStatus values ("gemist") not in the Status type.
const ALL_STATUS_LABELS: Record<string, string> = {
  ...statusLabel,
  gemist: 'Gemist',
};

export function getStatusLabel(status: string): string {
  return ALL_STATUS_LABELS[status] ?? status;
}

export const MONTH_ABBR = ['Jan', 'Feb', 'Mrt', 'Apr', 'Mei', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dec'] as const;

export const CATEGORY_SUGGESTIONS = [
  'constructie', 'interieur', 'exterieur', 'tuin', 'cv/klimaat',
  'veiligheid', 'elektra', 'loodgieterswerk', 'dak', 'riolering',
] as const;

export const ui = {
  add_task: 'Taak toevoegen',
  save: 'Opslaan',
  cancel: 'Annuleren',
  edit: 'Bewerken',
  delete: 'Verwijderen',
  confirm_delete: 'Weet je het zeker? Dit wordt permanent verwijderd.',
  mark_done: 'Markeer als gedaan',
  wont_do: 'Wil niet doen',
  log_unplanned: 'Log ongepland werk',
  back_to_timeline: '← Terug naar tijdlijn',
  this_year: 'dit jaar',
  no_tasks_this_year: 'Geen projecten gepland voor dit jaar.',
  load_error: 'Laden mislukt. Controleer de verbinding met de server.',
  schema_version_error: 'Dataversie komt niet overeen. Maak een back-up en werk de app bij.',
  unplanned: 'Ongepland',
} as const;
```

- [ ] **Step 2: Create src/client/utils/datum.ts**

```typescript
import type { FuzzyDate } from '../../shared/types';
import { MONTH_ABBR } from './i18n';

export function formatFuzzyDate(d: FuzzyDate): string {
  if (d.maand !== undefined) {
    return `${MONTH_ABBR[d.maand - 1]} ${d.jaar}`;
  }
  return `${d.jaar}`;
}
```

- [ ] **Step 3: Commit**

```bash
git add src/client/utils/i18n.ts src/client/utils/datum.ts
git commit -m "feat: i18n label maps and FuzzyDate formatter"
```

---

## Task 3: inflatie.ts (TDD)

**Files:**
- Create: `src/client/utils/inflatie.ts`
- Create: `src/client/utils/inflatie.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/client/utils/inflatie.test.ts`:

```typescript
import { describe, test, expect } from 'bun:test';
import { inflatieData, formatEur } from './inflatie';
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
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
bun test src/client/utils/inflatie.test.ts
```

Expected: `Cannot find module './inflatie'` or similar failure.

- [ ] **Step 3: Implement inflatie.ts**

Create `src/client/utils/inflatie.ts`:

```typescript
import type { Settings } from '../../shared/types';

export interface InflatieData {
  factor: number;
  pct: number;
  gecorrigeerd: (baseCost: number) => number;
}

export function inflatieData(year: number, settings: Settings): InflatieData {
  const jaren = Math.max(0, year - new Date().getFullYear());
  const factor = jaren === 0 ? 1 : Math.pow(1 + settings.inflatiePercentage / 100, jaren);
  return {
    factor,
    pct: Math.round((factor - 1) * 100),
    gecorrigeerd: (baseCost: number) => Math.round(baseCost * factor),
  };
}

export function formatEur(amount: number): string {
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(amount);
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
bun test src/client/utils/inflatie.test.ts
```

Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/client/utils/inflatie.ts src/client/utils/inflatie.test.ts
git commit -m "feat: inflation helpers with tests"
```

---

## Task 4: duur.ts (TDD)

**Files:**
- Create: `src/client/utils/duur.ts`
- Create: `src/client/utils/duur.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/client/utils/duur.test.ts`:

```typescript
import { describe, test, expect } from 'bun:test';
import { parseDuur, spanWarning } from './duur';

describe('parseDuur', () => {
  test('undefined → 0', () => expect(parseDuur(undefined)).toBe(0));
  test('empty string → 0', () => expect(parseDuur('')).toBe(0));
  test('unparseable → 0', () => expect(parseDuur('een tijdje')).toBe(0));

  test('half dag → 0.5', () => expect(parseDuur('half dag')).toBe(0.5));
  test('1 dag → 1', () => expect(parseDuur('1 dag')).toBe(1));
  test('2 dagen → 2', () => expect(parseDuur('2 dagen')).toBe(2));
  test('1 uur → 0.125', () => expect(parseDuur('1 uur')).toBeCloseTo(0.125));
  test('3 uur → 0.375', () => expect(parseDuur('3 uur')).toBeCloseTo(0.375));
  test('1 week → 7', () => expect(parseDuur('1 week')).toBe(7));
  test('2 weken → 14', () => expect(parseDuur('2 weken')).toBe(14));
  test('1 maand → 30', () => expect(parseDuur('1 maand')).toBe(30));
  test('3 maanden → 90', () => expect(parseDuur('3 maanden')).toBe(90));

  test('range with hyphen: 1-2 weken → avg 1.5*7 = 10.5', () => expect(parseDuur('1-2 weken')).toBe(10.5));
  test('range with en-dash: 2–3 weken → avg 2.5*7 = 17.5', () => expect(parseDuur('2–3 weken')).toBe(17.5));
  test('range: 2–4 maanden → avg 3*30 = 90', () => expect(parseDuur('2–4 maanden')).toBe(90));

  test('case insensitive: 3 Maanden → 90', () => expect(parseDuur('3 Maanden')).toBe(90));
});

describe('spanWarning', () => {
  test('0 days → null', () => expect(spanWarning(0)).toBeNull());
  test('80 days (< 3 months) → null', () => expect(spanWarning(80)).toBeNull());
  test('90 days (= 3 months) → amber', () => expect(spanWarning(90)).toBe('amber'));
  test('120 days (4 months) → amber', () => expect(spanWarning(120)).toBe('amber'));
  test('150 days (= 5 months) → red', () => expect(spanWarning(150)).toBe('red'));
  test('180 days (6 months) → red', () => expect(spanWarning(180)).toBe('red'));
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
bun test src/client/utils/duur.test.ts
```

Expected: module not found error.

- [ ] **Step 3: Implement duur.ts**

Create `src/client/utils/duur.ts`:

```typescript
export function parseDuur(s: string | undefined): number {
  if (!s) return 0;
  const lower = s.trim().toLowerCase();

  if (/^half\s+dag$/.test(lower)) return 0.5;

  // range: "2–3 weken", "1-2 maanden"
  const rangeMatch = lower.match(/^(\d+)\s*[–-]\s*(\d+)\s+(dag(?:en)?|weken?|maanden?|uur)$/);
  if (rangeMatch) {
    const avg = (parseInt(rangeMatch[1]!, 10) + parseInt(rangeMatch[2]!, 10)) / 2;
    return avg * unitToDays(rangeMatch[3]!);
  }

  // single: "3 maanden", "1 dag", "2 weken"
  const single = lower.match(/^(\d+)\s+(dag(?:en)?|weken?|maanden?|uur)$/);
  if (single) {
    return parseInt(single[1]!, 10) * unitToDays(single[2]!);
  }

  return 0;
}

function unitToDays(unit: string): number {
  if (unit.startsWith('dag')) return 1;
  if (unit === 'uur') return 1 / 8;
  if (unit.startsWith('week') || unit.startsWith('weken')) return 7;
  if (unit.startsWith('maand')) return 30;
  return 0;
}

export type SpanWarning = 'amber' | 'red' | null;

export function spanWarning(totalDays: number): SpanWarning {
  const months = totalDays / 30;
  if (months >= 5) return 'red';
  if (months >= 3) return 'amber';
  return null;
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
bun test src/client/utils/duur.test.ts
```

Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/client/utils/duur.ts src/client/utils/duur.test.ts
git commit -m "feat: Dutch duration parser with tests"
```

---

## Task 5: herhaling.ts (TDD)

**Files:**
- Create: `src/client/utils/herhaling.ts`
- Create: `src/client/utils/herhaling.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/client/utils/herhaling.test.ts`:

```typescript
import { describe, test, expect } from 'bun:test';
import { expandRecurring } from './herhaling';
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

  test('history match uses jaar only, ignores taskId mismatch', () => {
    const task = makeTask({ id: 'x' });
    // entry has different taskId — should NOT match
    const history: HistoryEntry[] = [{ id: 'h1', taskId: 'y', title: 'Other', completedAt: { jaar: CY } }];
    const occ = expandRecurring([task], history, settings).find(o => o.year === CY)!;
    expect(occ.status).not.toBe('gedaan');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
bun test src/client/utils/herhaling.test.ts
```

Expected: module not found.

- [ ] **Step 3: Implement herhaling.ts**

Create `src/client/utils/herhaling.ts`:

```typescript
import type { Task, HistoryEntry, Settings } from '../../shared/types';

export type OccurrenceStatus = 'gepland' | 'bezig' | 'gedaan' | 'gemist';

export interface VirtualOccurrence {
  task: Task;
  year: number;
  virtualId: string;
  status: OccurrenceStatus;
  completedEntry?: HistoryEntry;
}

export function expandRecurring(
  tasks: Task[],
  history: HistoryEntry[],
  settings: Settings,
): VirtualOccurrence[] {
  const currentYear = new Date().getFullYear();
  const occurrences: VirtualOccurrence[] = [];

  for (const task of tasks) {
    if (task.recurrence.kind !== 'terugkerend') continue;
    const interval = task.recurrence.intervalJaar;
    const lastYear = task.endYear ?? (currentYear + settings.tijdlijnHorizon);

    for (let year = task.startYear; year <= lastYear; year += interval) {
      const completedEntry = history.find(
        h => h.taskId === task.id && h.completedAt.jaar === year,
      );
      let status: OccurrenceStatus;
      if (completedEntry) {
        status = 'gedaan';
      } else if (year < currentYear) {
        status = 'gemist';
      } else if (year === currentYear) {
        status = task.status === 'bezig' ? 'bezig' : 'gepland';
      } else {
        status = 'gepland';
      }
      occurrences.push({ task, year, virtualId: `${task.id}:${year}`, status, completedEntry });
    }
  }

  return occurrences;
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
bun test src/client/utils/herhaling.test.ts
```

Expected: all tests pass.

- [ ] **Step 5: Run all tests to check for regressions**

```bash
bun test
```

Expected: all tests pass (server tests + 3 new client test files).

- [ ] **Step 6: Commit**

```bash
git add src/client/utils/herhaling.ts src/client/utils/herhaling.test.ts
git commit -m "feat: recurring task expansion with tests"
```

---

## Task 6: Client entry point + hash router

**Files:**
- Create: `src/client/index.tsx`
- Create: `src/client/app.tsx`

No unit tests — routing logic is trivial and verified by visual inspection.

- [ ] **Step 1: Create src/client/index.tsx**

```tsx
import { render } from 'preact';
import App from './app';

const root = document.getElementById('app');
if (!root) throw new Error('No #app element found');
render(<App />, root);
```

- [ ] **Step 2: Create src/client/app.tsx**

```tsx
import { useState, useEffect } from 'preact/hooks';
import Tijdlijn from './views/Tijdlijn';

type Route = 'tijdlijn' | 'geschiedenis' | 'onderhoud' | 'instellingen';

function parseRoute(hash: string): Route {
  const path = hash.replace(/^#\/?/, '');
  if (path.startsWith('geschiedenis')) return 'geschiedenis';
  if (path.startsWith('onderhoud')) return 'onderhoud';
  if (path.startsWith('instellingen')) return 'instellingen';
  return 'tijdlijn';
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));

  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return (
    <div>
      <nav class="container">
        <ul>
          <li><a href="#/tijdlijn">Tijdlijn</a></li>
          <li><a href="#/geschiedenis">Geschiedenis</a></li>
          <li><a href="#/onderhoud">Onderhoud</a></li>
          <li><a href="#/instellingen">Instellingen</a></li>
        </ul>
      </nav>
      <main class="container">
        {route === 'tijdlijn' && <Tijdlijn />}
        {route === 'geschiedenis' && <p>Geschiedenis — wordt aangebracht.</p>}
        {route === 'onderhoud' && <p>Onderhoud — wordt aangebracht.</p>}
        {route === 'instellingen' && <p>Instellingen — wordt aangebracht.</p>}
      </main>
    </div>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add src/client/index.tsx src/client/app.tsx
git commit -m "feat: Preact entry point and hash router shell"
```

---

## Task 7: TaskCard.tsx

**Files:**
- Create: `src/client/components/TaskCard.tsx`

No unit tests — visual component, verified by running the dev server.

- [ ] **Step 1: Create src/client/components/TaskCard.tsx**

```tsx
import type { Task, Settings } from '../../shared/types';
import { getStatusLabel, priorityLabel, executionLabel } from '../utils/i18n';
import { inflatieData, formatEur } from '../utils/inflatie';

interface TaskCardProps {
  task: Task;
  year: number;
  effectiveStatus: string;
  allTasks: Task[];
  settings: Settings;
}

function depSuffix(status: string): string {
  if (status === 'gedaan') return ' ✓';
  if (status === 'grotendeels-klaar') return ' ≈';
  if (status === 'bezig') return ' …';
  return '';
}

export default function TaskCard({ task, year, effectiveStatus, allTasks, settings }: TaskCardProps) {
  const isIdea = effectiveStatus === 'idee';
  const isFaded = effectiveStatus === 'gedaan' || effectiveStatus === 'overgeslagen';
  const infl = inflatieData(year, settings);

  const firstDescLine = task.description?.split('\n')[0] ?? '';
  const deps = (task.dependsOn ?? [])
    .map(id => allTasks.find(t => t.id === id))
    .filter((t): t is Task => t !== undefined);

  const accentStyle = task.priority && !isIdea
    ? `--card-accent: var(--priority-${task.priority})`
    : undefined;

  const cardClass = [
    'task-card',
    isIdea ? 'task-card--idea' : '',
    isFaded ? 'task-card--faded' : '',
  ].filter(Boolean).join(' ');

  return (
    <article class={cardClass} style={accentStyle}>
      {task.priority && !isIdea && (
        <span
          class="priority-dot"
          style={`background: var(--priority-${task.priority})`}
          title={priorityLabel[task.priority]}
        />
      )}
      <strong class="task-title">{task.title}</strong>
      {firstDescLine && <p class="task-description">{firstDescLine}</p>}
      <div class="task-tags">
        {task.category && <span class="tag">{task.category}</span>}
        {task.estimatedCost !== undefined && (
          <span class="tag">
            {formatEur(infl.gecorrigeerd(task.estimatedCost))}
            {infl.pct > 0 && <span class="inflation-pct"> +{infl.pct}%</span>}
          </span>
        )}
        {task.estimatedDuration && <span class="tag">{task.estimatedDuration}</span>}
        {task.execution && <span class="tag">{executionLabel[task.execution]}</span>}
        {task.recurrence.kind === 'terugkerend' && (
          <span class="tag">↻ elke {task.recurrence.intervalJaar}j</span>
        )}
        {task.endYear && task.endYear !== task.startYear && (
          <span class="tag">t/m {task.endYear}</span>
        )}
      </div>
      {deps.length > 0 && (
        <div class="task-deps">
          {deps.map(dep => (
            <span key={dep.id} class={`dep-ref${dep.status === 'gepland' ? ' dep-ref--bold' : ''}`}>
              ↳ na: {dep.title}{depSuffix(dep.status)}
            </span>
          ))}
        </div>
      )}
      <span class={`status-badge status-badge--${effectiveStatus}`}>
        {getStatusLabel(effectiveStatus)}
      </span>
    </article>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/client/components/TaskCard.tsx
git commit -m "feat: TaskCard with priority border, tags, dep note, status badge"
```

---

## Task 8: YearBlock.tsx

**Files:**
- Create: `src/client/components/YearBlock.tsx`

- [ ] **Step 1: Create src/client/components/YearBlock.tsx**

```tsx
import type { Task, Settings } from '../../shared/types';
import type { TimelineItem } from '../views/Tijdlijn';
import { inflatieData, formatEur } from '../utils/inflatie';
import { parseDuur, spanWarning } from '../utils/duur';
import { ui } from '../utils/i18n';
import TaskCard from './TaskCard';

interface YearBlockProps {
  year: number;
  items: TimelineItem[];
  allTasks: Task[];
  settings: Settings;
  currentYear: number;
}

export default function YearBlock({ year, items, allTasks, settings, currentYear }: YearBlockProps) {
  const infl = inflatieData(year, settings);

  const realItems = items.filter(item => {
    const status = item.kind === 'task' ? item.task.status : item.occurrence.status;
    return status !== 'idee';
  });

  const totalCost = realItems.reduce((sum, item) => {
    const cost = (item.kind === 'task' ? item.task : item.occurrence.task).estimatedCost;
    return cost !== undefined ? sum + infl.gecorrigeerd(cost) : sum;
  }, 0);

  const totalDays = realItems.reduce((sum, item) => {
    const dur = (item.kind === 'task' ? item.task : item.occurrence.task).estimatedDuration;
    return sum + parseDuur(dur);
  }, 0);

  const warning = spanWarning(totalDays);

  return (
    <section class="year-block">
      <header class="year-header">
        <h2>
          {year}
          {year === currentYear && <mark>{ui.this_year}</mark>}
        </h2>
        {totalCost > 0 && (
          <span class="year-cost">
            {formatEur(totalCost)}
            {infl.pct > 0 && <small> (+{infl.pct}% inflatie)</small>}
          </span>
        )}
        {warning && (
          <span class={`span-warning span-warning--${warning}`}>
            ⚠ drukke planning
          </span>
        )}
      </header>
      {items.length === 0 ? (
        <p class="no-tasks">{ui.no_tasks_this_year}</p>
      ) : (
        <div class="task-list" data-year={year}>
          {items.map(item => {
            if (item.kind === 'task') {
              return (
                <TaskCard
                  key={item.task.id}
                  task={item.task}
                  year={year}
                  effectiveStatus={item.task.status}
                  allTasks={allTasks}
                  settings={settings}
                />
              );
            }
            return (
              <TaskCard
                key={item.occurrence.virtualId}
                task={item.occurrence.task}
                year={year}
                effectiveStatus={item.occurrence.status}
                allTasks={allTasks}
                settings={settings}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/client/components/YearBlock.tsx
git commit -m "feat: YearBlock with cost totals and span warnings"
```

---

## Task 9: Tijdlijn.tsx

**Files:**
- Create: `src/client/views/Tijdlijn.tsx`

- [ ] **Step 1: Create src/client/views/Tijdlijn.tsx**

```tsx
import { useState, useEffect } from 'preact/hooks';
import type { Task, HistoryEntry, Settings } from '../../shared/types';
import type { VirtualOccurrence } from '../utils/herhaling';
import { expandRecurring } from '../utils/herhaling';
import { ui } from '../utils/i18n';
import YearBlock from '../components/YearBlock';

export type TimelineItem =
  | { kind: 'task'; task: Task }
  | { kind: 'occurrence'; occurrence: VirtualOccurrence };

const PRIORITY_ORDER = ['kritiek', 'hoog', 'middel', 'laag'] as const;

function priorityRank(task: Task): number {
  if (!task.priority) return PRIORITY_ORDER.length;
  const idx = PRIORITY_ORDER.indexOf(task.priority);
  return idx === -1 ? PRIORITY_ORDER.length : idx;
}

function sortItems(items: TimelineItem[]): TimelineItem[] {
  return [...items].sort((a, b) => {
    const aIdea = a.kind === 'task' && a.task.status === 'idee';
    const bIdea = b.kind === 'task' && b.task.status === 'idee';
    if (aIdea !== bIdea) return aIdea ? 1 : -1;
    const aTask = a.kind === 'task' ? a.task : a.occurrence.task;
    const bTask = b.kind === 'task' ? b.task : b.occurrence.task;
    return priorityRank(aTask) - priorityRank(bTask);
  });
}

function buildYearItems(
  year: number,
  tasks: Task[],
  occurrences: VirtualOccurrence[],
): TimelineItem[] {
  const items: TimelineItem[] = [];
  for (const task of tasks) {
    if (task.recurrence.kind === 'eenmalig' && task.startYear === year) {
      items.push({ kind: 'task', task });
    }
  }
  for (const occ of occurrences) {
    if (occ.year === year) {
      items.push({ kind: 'occurrence', occurrence: occ });
    }
  }
  return sortItems(items);
}

export default function Tijdlijn() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch('/api/tasks').then(r => r.json() as Promise<Task[]>),
      fetch('/api/history').then(r => r.json() as Promise<HistoryEntry[]>),
      fetch('/api/settings').then(r => r.json() as Promise<Settings>),
    ])
      .then(([t, h, s]) => { setTasks(t); setHistory(h); setSettings(s); })
      .catch(() => setError(ui.load_error))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p aria-busy="true">Laden…</p>;
  if (error) return <p>{error}</p>;
  if (!settings) return null;

  const currentYear = new Date().getFullYear();
  const occurrences = expandRecurring(tasks, history, settings);

  const oneOffYears = tasks
    .filter(t => t.recurrence.kind === 'eenmalig' && t.startYear >= currentYear)
    .map(t => t.startYear);
  const occurrenceYears = occurrences.filter(o => o.year >= currentYear).map(o => o.year);
  const maxYear = Math.max(
    currentYear + settings.tijdlijnHorizon,
    ...oneOffYears,
    ...occurrenceYears,
    currentYear,
  );

  const years: number[] = [];
  for (let y = currentYear; y <= maxYear; y++) years.push(y);

  return (
    <div class="tijdlijn">
      {years.map(year => (
        <YearBlock
          key={year}
          year={year}
          items={buildYearItems(year, tasks, occurrences)}
          allTasks={tasks}
          settings={settings}
          currentYear={currentYear}
        />
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/client/views/Tijdlijn.tsx
git commit -m "feat: Tijdlijn view — fetches data, expands recurring tasks, renders year blocks"
```

---

## Task 10: End-to-end verification

- [ ] **Step 1: Run all tests**

```bash
bun test
```

Expected: all tests pass. Count should be: server tests (18) + inflatie tests (6) + duur tests (14) + herhaling tests (10) = 48 tests.

- [ ] **Step 2: Seed data if not already present**

```bash
bun run scripts/seed.ts
```

Expected: `data/app.json` written with 13 tasks, 8 history entries, default settings.

- [ ] **Step 3: Start the dev server**

```bash
bun dev
```

Expected:
- Bundler outputs `public/assets/index.js`
- Server logs `Huisplanner draait op http://0.0.0.0:3000`

- [ ] **Step 4: Open browser and verify timeline**

Navigate to `http://localhost:3000`.

Check each of the following visually:

- [ ] Nav bar renders with 4 links: Tijdlijn, Geschiedenis, Onderhoud, Instellingen
- [ ] Current year block has "dit jaar" badge
- [ ] Year blocks appear for current year + next 5 years
- [ ] Task cards show: title, description snippet, tags (category, cost, duration, execution, recurrence)
- [ ] Cost tags on future year cards show inflation adjustment (e.g. "+3%")
- [ ] Year headers show total cost with inflation note
- [ ] Recurring tasks (ketelservice, rookmelder, goten reinigen, dakinspectie) appear as multiple cards across years
- [ ] Tasks with `status === "idee"` appear dimmed, dashed border, sorted last
- [ ] Tasks with `status === "gedaan"` or `"overgeslagen"` appear faded (opacity 0.55)
- [ ] Priority tasks show coloured left border and dot
- [ ] Dependency note appears on tasks with `dependsOn`
- [ ] Nav links change the view (other views show placeholder text)
- [ ] No console errors

- [ ] **Step 5: Fix any TypeScript errors**

```bash
bunx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 6: Final commit**

```bash
git add -p  # stage any fixes
git commit -m "fix: address TypeScript errors from Phase 2 client code"
```

(Skip this step if there are no errors.)

---

## Spec Coverage Checklist

| Spec section | Covered by |
|---|---|
| §6.1 Inflation-adjusted costs — display on card | Task 7 (inflation tag), Task 8 (year total) |
| §6.1 `inflatieData` function exact signature | Task 3 |
| §6.2 Duration parser patterns | Task 4 |
| §6.2 Span warnings amber/red | Task 4, Task 8 |
| §6.3 Expansion logic (all status branches) | Task 5 |
| §6.3 `VirtualOccurrence` type | Task 5 |
| §6.3 Virtual ID format `taskId:year` | Task 5 |
| §6.4 Card visual features (border, dot, tags, dep note, badge) | Task 7 |
| §6.4 Idea styling (dimmed, dashed, no accent) | Task 7 |
| §6.4 Faded styling (done/skipped) | Task 7 |
| §6.4 Priority CSS variables | Task 1 |
| §7 Hash routing | Task 6 |
| §7 Timeline structure (year blocks, sort order, ideas last) | Task 9 |
| §8 All Dutch labels in i18n.ts | Task 2 |
| §8 nl-NL currency formatting | Task 3 |
| §10 Phase 2 bundler config | Task 1 |
| §10 Phase 2 tests (herhaling, inflatie, duur) | Tasks 3–5 |
