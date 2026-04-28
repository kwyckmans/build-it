# Phase 1 — Foundation: Scaffold, Types, Storage, API

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Working Bun server that reads/writes JSON, validates tasks with cycle detection, and serves a minimal SPA shell — verified end-to-end with seeded sample data.

**Architecture:** Hand-rolled Bun HTTP server with JSON file storage. Routes are split by resource. Atomic writes with timestamped backups (keep 5). Shared types are the single source of truth for client and server.

**Tech Stack:** Bun, TypeScript strict, Preact (JSX config only — client is Phase 2), `node:fs` (built-in), `node:crypto` (built-in — no nanoid dep needed)

---

## File Map

| File | Role |
|---|---|
| `package.json` | Bun manifest, `dev`/`test` scripts |
| `tsconfig.json` | Strict TS, Preact JSX |
| `bunfig.toml` | Minimal Bun config |
| `src/shared/types.ts` | All shared types — single source of truth |
| `src/server/storage.ts` | Atomic JSON read/write + timestamped backups |
| `src/server/routes/tasks.ts` | Tasks CRUD, validation, cycle detection |
| `src/server/routes/history.ts` | History CRUD |
| `src/server/routes/settings.ts` | Settings GET/PUT with validation |
| `src/server/index.ts` | HTTP server, route wiring, export/import, static serving |
| `public/index.html` | Minimal SPA shell (`<div id="app">`) |
| `data/.gitkeep` | Ensures data dir is git-tracked |
| `.gitignore` | Ignore `data/app.json*`, `public/assets/`, `.tmp` files |
| `scripts/seed.ts` | Generates realistic Dutch sample data |
| `src/server/storage.test.ts` | Round-trip + schema version mismatch tests |
| `src/server/routes/tasks.test.ts` | Cycle detection + validation unit tests |

---

## Task 1: Project scaffolding

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `bunfig.toml`
- Create: `.gitignore`
- Create: `data/.gitkeep`

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "huisplanner",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "bun run src/server/index.ts",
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

- [ ] **Step 2: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ESNext",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "jsx": "react-jsx",
    "jsxImportSource": "preact",
    "lib": ["ESNext", "DOM"],
    "types": ["bun-types"],
    "outDir": "dist",
    "rootDir": "."
  },
  "include": ["src/**/*", "scripts/**/*"]
}
```

- [ ] **Step 3: Create `bunfig.toml`**

```toml
[test]
preload = []
```

- [ ] **Step 4: Create `.gitignore`**

```
data/app.json
data/app.json.*
public/assets/
*.tmp
node_modules/
dist/
```

- [ ] **Step 5: Create `data/.gitkeep`** (empty file — just run `touch data/.gitkeep`)

- [ ] **Step 6: Install dependencies**

```bash
bun install
```

Expected: `bun install` resolves preact + bun-types.

- [ ] **Step 7: Commit**

```bash
git add package.json tsconfig.json bunfig.toml .gitignore data/.gitkeep
git commit -m "chore: project scaffold (package.json, tsconfig, gitignore)"
```

---

## Task 2: Shared types

**Files:**
- Create: `src/shared/types.ts`

- [ ] **Step 1: Create `src/shared/types.ts`**

```typescript
export type Status =
  | "gepland"
  | "bezig"
  | "grotendeels-klaar"
  | "gedaan"
  | "overgeslagen"
  | "idee";

export type Priority = "kritiek" | "hoog" | "middel" | "laag";

export type Execution = "zelf" | "aannemer" | "gemengd";

export type Recurrence =
  | { kind: "eenmalig" }
  | { kind: "terugkerend"; intervalJaar: number };

export interface FuzzyDate {
  jaar: number;
  maand?: number; // 1–12
}

export interface Subtask {
  id: string;
  label: string;
  done: boolean;
}

export interface Task {
  id: string;           // no ":" — see virtualId format in spec §6.3
  title: string;
  description?: string;
  category?: string;

  startYear: number;
  endYear?: number;     // must be >= startYear if set

  recurrence: Recurrence;
  estimatedCost?: number; // in current-year (CURRENT_YEAR) EUR
  currency: string;       // always "EUR" for now

  status: Status;
  priority?: Priority;
  execution?: Execution;
  estimatedDuration?: string;

  dependsOn?: string[];  // task IDs; must not create cycles
  subtasks?: Subtask[];
}

export interface HistoryEntry {
  id: string;
  taskId?: string;
  title: string;
  completedAt: FuzzyDate;
  estimatedCostBase?: number;     // task.estimatedCost at time of completion
  estimatedCostAdjusted?: number; // estimatedCostBase inflated to completedAt.jaar
  actualCost?: number;
  notes?: string;
}

export interface Settings {
  inflatiePercentage: number; // 0–20, default 3
  tijdlijnHorizon: number;    // 1–20 years, default 5
}

export interface AppData {
  schemaVersion: number;
  tasks: Task[];
  history: HistoryEntry[];
  settings: Settings;
}
```

- [ ] **Step 2: Verify TypeScript accepts the file**

```bash
bun build src/shared/types.ts --target bun 2>&1 | head -20
```

Expected: no errors (output may be empty — that's fine).

- [ ] **Step 3: Commit**

```bash
git add src/shared/types.ts
git commit -m "feat: shared types (Task, HistoryEntry, Settings, AppData)"
```

---

## Task 3: Storage layer

**Files:**
- Create: `src/server/storage.ts`

- [ ] **Step 1: Create `src/server/storage.ts`**

```typescript
import {
  readFileSync,
  writeFileSync,
  existsSync,
  renameSync,
  readdirSync,
  statSync,
  unlinkSync,
  mkdirSync,
} from 'node:fs';
import type { AppData } from '../shared/types';

const SCHEMA_VERSION = 1;

function getDataDir(): string {
  return process.env.DATA_DIR ?? 'data';
}

function getDataPath(): string {
  return `${getDataDir()}/app.json`;
}

export function defaultData(): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    tasks: [],
    history: [],
    settings: {
      inflatiePercentage: 3,
      tijdlijnHorizon: 5,
    },
  };
}

export function readData(): AppData {
  const path = getDataPath();
  if (!existsSync(path)) {
    return defaultData();
  }
  const raw = JSON.parse(readFileSync(path, 'utf-8')) as AppData;
  if (raw.schemaVersion !== SCHEMA_VERSION) {
    throw new Error(
      `Schema version mismatch: expected ${SCHEMA_VERSION}, got ${raw.schemaVersion}. ` +
      `Maak een back-up en werk de app bij.`
    );
  }
  return raw;
}

export function writeData(data: AppData): void {
  const dir = getDataDir();
  const path = getDataPath();
  const tmp = `${path}.tmp`;

  mkdirSync(dir, { recursive: true });
  writeFileSync(tmp, JSON.stringify(data, null, 2));

  if (existsSync(path)) {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const ts = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    writeFileSync(`${path}.bak.${ts}`, readFileSync(path));
    pruneBackups(dir);
  }

  renameSync(tmp, path);
}

function pruneBackups(dir: string): void {
  const backups = readdirSync(dir)
    .filter(f => f.startsWith('app.json.bak.'))
    .map(f => ({ name: f, mtime: statSync(`${dir}/${f}`).mtime.getTime() }))
    .sort((a, b) => b.mtime - a.mtime);

  for (const { name } of backups.slice(5)) {
    unlinkSync(`${dir}/${name}`);
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/server/storage.ts
git commit -m "feat: storage layer (atomic write, timestamped backups, schema version check)"
```

---

## Task 4: Storage tests

**Files:**
- Create: `src/server/storage.test.ts`

- [ ] **Step 1: Create `src/server/storage.test.ts`**

```typescript
import { describe, test, expect, beforeEach, afterEach } from 'bun:test';
import { rmSync, writeFileSync, mkdirSync } from 'node:fs';

// Must be set before calling storage functions — getDataDir() is evaluated lazily
const TEST_DIR = `/tmp/huisplanner-test-${process.pid}`;
process.env.DATA_DIR = TEST_DIR;

// Import after setting env var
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
    writeData(data); // creates app.json

    data.settings.inflatiePercentage = 5;
    writeData(data); // should backup the first write

    const { readdirSync } = await import('node:fs');
    const backups = readdirSync(TEST_DIR).filter(f => f.includes('.bak.'));
    expect(backups.length).toBe(1);
  });

  test('writeData keeps only 5 most recent backups', () => {
    const data = defaultData();
    // Write 7 times — first write creates the file, subsequent 6 create backups
    for (let i = 0; i < 7; i++) {
      data.settings.inflatiePercentage = i;
      writeData(data);
      // Small delay to ensure distinct timestamps
      await new Promise(r => setTimeout(r, 10));
    }

    const { readdirSync } = await import('node:fs');
    const backups = readdirSync(TEST_DIR).filter(f => f.includes('.bak.'));
    expect(backups.length).toBe(5);
  });
});
```

- [ ] **Step 2: Run tests**

```bash
bun test src/server/storage.test.ts
```

Expected: all 5 tests pass.

- [ ] **Step 3: Commit**

```bash
git add src/server/storage.test.ts
git commit -m "test: storage round-trip, schema version mismatch, backup pruning"
```

---

## Task 5: Tasks route

**Files:**
- Create: `src/server/routes/tasks.ts`

- [ ] **Step 1: Create `src/server/routes/tasks.ts`**

```typescript
import { readData, writeData } from '../storage';
import type { Task } from '../../shared/types';

function generateId(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// Exported for unit tests
export function hasCycle(
  taskId: string,
  dependsOn: string[],
  allTasks: Task[]
): boolean {
  // Build adjacency map with proposed edges
  const adj = new Map<string, string[]>();
  for (const t of allTasks) {
    adj.set(t.id, t.dependsOn ?? []);
  }
  adj.set(taskId, dependsOn);

  // DFS from proposed dependsOn; if we reach taskId, it's a cycle
  const visited = new Set<string>();
  const stack = [...dependsOn];

  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === taskId) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    for (const dep of adj.get(current) ?? []) {
      stack.push(dep);
    }
  }
  return false;
}

// Exported for unit tests
export function validateTask(
  task: Partial<Task>,
  allTasks: Task[],
  taskId?: string
): string | null {
  if (
    task.endYear !== undefined &&
    task.startYear !== undefined &&
    task.endYear < task.startYear
  ) {
    return 'eindjaar moet groter of gelijk zijn aan startjaar';
  }
  if (task.estimatedCost !== undefined && task.estimatedCost < 0) {
    return 'geschatte kosten mogen niet negatief zijn';
  }
  if (task.dependsOn && task.dependsOn.length > 0) {
    const knownIds = new Set(allTasks.map(t => t.id));
    for (const depId of task.dependsOn) {
      if (!knownIds.has(depId)) {
        return `afhankelijkheid '${depId}' bestaat niet`;
      }
    }
    if (taskId && hasCycle(taskId, task.dependsOn, allTasks)) {
      return 'Kan afhankelijkheid niet toevoegen: dit zou een kringverwijzing veroorzaken.';
    }
  }
  return null;
}

export async function handleTasks(
  req: Request,
  id: string | undefined
): Promise<Response> {
  const data = readData();

  if (!id) {
    if (req.method === 'GET') {
      return json(data.tasks);
    }
    if (req.method === 'POST') {
      const body = (await req.json()) as Omit<Task, 'id'>;
      const newTask: Task = { ...body, id: generateId() };
      const error = validateTask(newTask, data.tasks, newTask.id);
      if (error) return json({ error }, 400);
      data.tasks.push(newTask);
      writeData(data);
      return json(newTask, 201);
    }
    return json({ error: 'Methode niet toegestaan' }, 405);
  }

  const idx = data.tasks.findIndex(t => t.id === id);

  if (req.method === 'GET') {
    if (idx === -1) return json({ error: 'Niet gevonden' }, 404);
    return json(data.tasks[idx]);
  }

  if (req.method === 'PUT') {
    if (idx === -1) return json({ error: 'Niet gevonden' }, 404);
    const body = (await req.json()) as Task;
    // Other tasks excluding the one being updated (so self-dep check works correctly)
    const others = data.tasks.filter(t => t.id !== id);
    const error = validateTask(body, others, id);
    if (error) return json({ error }, 400);
    data.tasks[idx] = { ...body, id };
    writeData(data);
    return json(data.tasks[idx]);
  }

  if (req.method === 'DELETE') {
    if (idx === -1) return json({ error: 'Niet gevonden' }, 404);
    data.tasks = data.tasks.filter(t => t.id !== id);
    // Clean up dangling references in other tasks' dependsOn
    data.tasks = data.tasks.map(t => ({
      ...t,
      dependsOn: t.dependsOn?.filter(depId => depId !== id),
    }));
    writeData(data);
    return json({ ok: true });
  }

  return json({ error: 'Methode niet toegestaan' }, 405);
}
```

- [ ] **Step 2: Commit**

```bash
git add src/server/routes/tasks.ts
git commit -m "feat: tasks route (CRUD, validation, cycle detection)"
```

---

## Task 6: Tasks tests (cycle detection + validation)

**Files:**
- Create: `src/server/routes/tasks.test.ts`

- [ ] **Step 1: Create `src/server/routes/tasks.test.ts`**

```typescript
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

  test('no cycle — linear chain a → b → c, saving a with dep on c', () => {
    const tasks = [makeTask('a'), makeTask('b', ['a']), makeTask('c', ['b'])];
    expect(hasCycle('c', ['b'], tasks)).toBe(false);
  });

  test('direct cycle — a depends on b, b tries to depend on a', () => {
    const tasks = [makeTask('a', ['b']), makeTask('b')];
    // Trying to save b with dependsOn: ['a']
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
  test('passes for valid task', () => {
    expect(validateTask({ startYear: 2026, endYear: 2028 }, [], 'x')).toBeNull();
  });

  test('rejects endYear < startYear', () => {
    const result = validateTask({ startYear: 2028, endYear: 2026 }, [], 'x');
    expect(result).toContain('eindjaar');
  });

  test('rejects negative estimatedCost', () => {
    const result = validateTask({ estimatedCost: -100 }, [], 'x');
    expect(result).toContain('negatief');
  });

  test('rejects dependsOn with unknown ID', () => {
    const tasks = [makeTask('known')];
    const result = validateTask({ dependsOn: ['unknown'] }, tasks, 'x');
    expect(result).toContain("bestaat niet");
  });

  test('rejects dependency that creates a cycle', () => {
    const tasks = [makeTask('a', ['b']), makeTask('b')];
    const result = validateTask({ dependsOn: ['a'] }, tasks, 'b');
    expect(result).toContain('kringverwijzing');
  });
});
```

- [ ] **Step 2: Run tests**

```bash
bun test src/server/routes/tasks.test.ts
```

Expected: all 10 tests pass.

- [ ] **Step 3: Commit**

```bash
git add src/server/routes/tasks.test.ts
git commit -m "test: cycle detection and task validation"
```

---

## Task 7: History route

**Files:**
- Create: `src/server/routes/history.ts`

- [ ] **Step 1: Create `src/server/routes/history.ts`**

```typescript
import { readData, writeData } from '../storage';
import type { HistoryEntry } from '../../shared/types';

function generateId(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function handleHistory(
  req: Request,
  id: string | undefined
): Promise<Response> {
  const data = readData();

  if (!id) {
    if (req.method === 'GET') {
      return json(data.history);
    }
    if (req.method === 'POST') {
      const body = (await req.json()) as Omit<HistoryEntry, 'id'>;
      const entry: HistoryEntry = { ...body, id: generateId() };
      data.history.push(entry);
      writeData(data);
      return json(entry, 201);
    }
    return json({ error: 'Methode niet toegestaan' }, 405);
  }

  if (req.method === 'DELETE') {
    const exists = data.history.some(h => h.id === id);
    if (!exists) return json({ error: 'Niet gevonden' }, 404);
    data.history = data.history.filter(h => h.id !== id);
    writeData(data);
    return json({ ok: true });
  }

  return json({ error: 'Methode niet toegestaan' }, 405);
}
```

- [ ] **Step 2: Commit**

```bash
git add src/server/routes/history.ts
git commit -m "feat: history route (CRUD)"
```

---

## Task 8: Settings route

**Files:**
- Create: `src/server/routes/settings.ts`

- [ ] **Step 1: Create `src/server/routes/settings.ts`**

```typescript
import { readData, writeData } from '../storage';
import type { Settings } from '../../shared/types';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function validateSettings(s: Settings): string | null {
  if (s.inflatiePercentage < 0 || s.inflatiePercentage > 20) {
    return 'inflatiePercentage moet tussen 0 en 20 zijn';
  }
  if (s.tijdlijnHorizon < 1 || s.tijdlijnHorizon > 20) {
    return 'tijdlijnHorizon moet tussen 1 en 20 zijn';
  }
  return null;
}

export async function handleSettings(req: Request): Promise<Response> {
  const data = readData();

  if (req.method === 'GET') {
    return json(data.settings);
  }

  if (req.method === 'PUT') {
    const body = (await req.json()) as Settings;
    const error = validateSettings(body);
    if (error) return json({ error }, 400);
    data.settings = body;
    writeData(data);
    return json(data.settings);
  }

  return json({ error: 'Methode niet toegestaan' }, 405);
}
```

- [ ] **Step 2: Commit**

```bash
git add src/server/routes/settings.ts
git commit -m "feat: settings route (GET/PUT with validation)"
```

---

## Task 9: Main HTTP server

**Files:**
- Create: `src/server/index.ts`

- [ ] **Step 1: Create `src/server/index.ts`**

```typescript
import { handleTasks } from './routes/tasks';
import { handleHistory } from './routes/history';
import { handleSettings } from './routes/settings';
import { readData, writeData } from './storage';

const PORT = Number(process.env.PORT ?? 3000);

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function handleExport(): Promise<Response> {
  const data = readData();
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': 'attachment; filename="app.json"',
    },
  });
}

async function handleImport(req: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Ongeldig JSON' }, 400);
  }
  // writeData backs up existing file before overwriting
  writeData(body as Parameters<typeof writeData>[0]);
  return json({ ok: true });
}

async function serveFile(path: string): Promise<Response> {
  const file = Bun.file(path);
  if (await file.exists()) {
    return new Response(file);
  }
  return new Response('Not found', { status: 404 });
}

Bun.serve({
  port: PORT,
  hostname: '0.0.0.0',
  async fetch(req: Request): Promise<Response> {
    const { pathname } = new URL(req.url);

    // Tasks
    const taskMatch = pathname.match(/^\/api\/tasks(?:\/([^/]+))?$/);
    if (taskMatch) return handleTasks(req, taskMatch[1]);

    // History
    const historyMatch = pathname.match(/^\/api\/history(?:\/([^/]+))?$/);
    if (historyMatch) return handleHistory(req, historyMatch[1]);

    // Settings
    if (pathname === '/api/settings') return handleSettings(req);

    // Export / import
    if (pathname === '/api/export' && req.method === 'GET') return handleExport();
    if (pathname === '/api/import' && req.method === 'POST') return handleImport(req);

    // Static assets (bundled client — Phase 2+)
    if (pathname.startsWith('/assets/')) return serveFile(`public${pathname}`);

    // SPA catch-all
    return serveFile('public/index.html');
  },
});

console.log(`Huisplanner draait op http://0.0.0.0:${PORT}`);
```

- [ ] **Step 2: Commit**

```bash
git add src/server/index.ts
git commit -m "feat: HTTP server — route wiring, export/import, static serving"
```

---

## Task 10: HTML shell

**Files:**
- Create: `public/index.html`

- [ ] **Step 1: Create `public/index.html`**

```html
<!doctype html>
<html lang="nl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Huisplanner</title>
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@picocss/pico@2/css/pico.min.css" />
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/assets/index.js"></script>
  </body>
</html>
```

- [ ] **Step 2: Commit**

```bash
git add public/index.html
git commit -m "feat: SPA shell (public/index.html)"
```

---

## Task 11: Seed script

**Files:**
- Create: `scripts/seed.ts`

- [ ] **Step 1: Create `scripts/seed.ts`**

```typescript
import { writeData, defaultData } from '../src/server/storage';
import type { Task, HistoryEntry } from '../src/shared/types';

function uid(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

const T = {
  tuinhek:         uid(),
  keuken:          uid(),
  zolder:          uid(),
  schilderen:      uid(),
  ketelservice:    uid(),
  rookmelder:      uid(),
  goten:           uid(),
  dak:             uid(),
  terras:          uid(),
  badkamer:        uid(),
  buitenschilderwerk: uid(),
  garage:          uid(),
  zwembad:         uid(),
};

const tasks: Task[] = [
  {
    id: T.tuinhek,
    title: 'Tuinhek vervangen',
    description: 'Oud houten hek verwijderd, nieuw aluminium hek geplaatst.',
    category: 'tuin',
    startYear: 2024,
    recurrence: { kind: 'eenmalig' },
    estimatedCost: 1800,
    currency: 'EUR',
    status: 'gedaan',
    priority: 'middel',
    execution: 'aannemer',
  },
  {
    id: T.keuken,
    title: 'Keuken renovatie',
    description: 'Volledige renovatie inclusief kastjes, werkblad en apparatuur.',
    category: 'interieur',
    startYear: 2024,
    endYear: 2025,
    recurrence: { kind: 'eenmalig' },
    estimatedCost: 12000,
    currency: 'EUR',
    status: 'grotendeels-klaar',
    priority: 'hoog',
    execution: 'gemengd',
    estimatedDuration: '3 maanden',
    subtasks: [
      { id: uid(), label: 'Keukenontwerp opmaken', done: true },
      { id: uid(), label: 'Offerte aanvragen', done: true },
      { id: uid(), label: 'Kastjes plaatsen', done: true },
      { id: uid(), label: 'Werkblad monteren', done: true },
      { id: uid(), label: 'Tegels leggen', done: false },
    ],
  },
  {
    id: T.zolder,
    title: 'Zoldervak isoleren',
    description: 'Dakisolatie verbeteren met HR++ materiaal om warmteverlies te beperken.',
    category: 'constructie',
    startYear: 2026,
    recurrence: { kind: 'eenmalig' },
    estimatedCost: 3500,
    currency: 'EUR',
    status: 'bezig',
    priority: 'hoog',
    execution: 'aannemer',
    estimatedDuration: '2 weken',
  },
  {
    id: T.schilderen,
    title: 'Woonkamer & hal schilderen',
    description: 'Muren en plafond opnieuw schilderen na voltooiing zolderrenovatie.',
    category: 'interieur',
    startYear: 2026,
    recurrence: { kind: 'eenmalig' },
    estimatedCost: 600,
    currency: 'EUR',
    status: 'gepland',
    priority: 'middel',
    execution: 'zelf',
    estimatedDuration: '1 week',
    dependsOn: [T.zolder],
  },
  {
    id: T.ketelservice,
    title: 'Jaarlijkse ketelservice',
    description: 'Cv-ketel laten nakijken en onderhouden door erkend installateur.',
    category: 'cv/klimaat',
    startYear: 2026,
    recurrence: { kind: 'terugkerend', intervalJaar: 1 },
    estimatedCost: 150,
    currency: 'EUR',
    status: 'gepland',
    priority: 'kritiek',
    execution: 'aannemer',
    estimatedDuration: 'half dag',
  },
  {
    id: T.rookmelder,
    title: 'Rookmelder controle',
    description: 'Rookmelders testen en batterijen vervangen indien nodig.',
    category: 'veiligheid',
    startYear: 2026,
    recurrence: { kind: 'terugkerend', intervalJaar: 1 },
    estimatedCost: 30,
    currency: 'EUR',
    status: 'gepland',
    priority: 'kritiek',
    execution: 'zelf',
    estimatedDuration: '1 uur',
  },
  {
    id: T.goten,
    title: 'Goten reinigen',
    description: 'Dakgoten schoonmaken om verstopping en waterschade te voorkomen.',
    category: 'dak',
    startYear: 2026,
    recurrence: { kind: 'terugkerend', intervalJaar: 2 },
    estimatedCost: 200,
    currency: 'EUR',
    status: 'gepland',
    priority: 'hoog',
    execution: 'aannemer',
    estimatedDuration: 'half dag',
  },
  {
    id: T.dak,
    title: 'Dakinspectie & kleine reparaties',
    description: 'Professionele dakinspectie en reparatie van versleten dakpannen.',
    category: 'dak',
    startYear: 2026,
    recurrence: { kind: 'terugkerend', intervalJaar: 5 },
    estimatedCost: 800,
    currency: 'EUR',
    status: 'gepland',
    priority: 'hoog',
    execution: 'aannemer',
    estimatedDuration: '1 dag',
  },
  {
    id: T.terras,
    title: 'Terras renovatie',
    description: 'Bestaande tegels vervangen door composiet vlonderplanken.',
    category: 'exterieur',
    startYear: 2027,
    recurrence: { kind: 'eenmalig' },
    estimatedCost: 4500,
    currency: 'EUR',
    status: 'gepland',
    priority: 'middel',
    execution: 'gemengd',
    estimatedDuration: '2 weken',
  },
  {
    id: T.badkamer,
    title: 'Badkamer renovatie',
    description: 'Volledige renovatie inclusief tegels, douche en sanitair.',
    category: 'interieur',
    startYear: 2027,
    endYear: 2028,
    recurrence: { kind: 'eenmalig' },
    estimatedCost: 15000,
    currency: 'EUR',
    status: 'gepland',
    priority: 'hoog',
    execution: 'aannemer',
    estimatedDuration: '2 maanden',
    dependsOn: [T.keuken],
  },
  {
    id: T.buitenschilderwerk,
    title: 'Buitenschilderwerk',
    description: 'Gevels, kozijnen en luiken schilderen. Houtwerk behandelen.',
    category: 'exterieur',
    startYear: 2028,
    recurrence: { kind: 'eenmalig' },
    estimatedCost: 3200,
    currency: 'EUR',
    status: 'gepland',
    priority: 'middel',
    execution: 'aannemer',
    estimatedDuration: '3 weken',
    dependsOn: [T.dak],
  },
  {
    id: T.garage,
    title: 'Garage uitbouw',
    description: 'Garage uitbreiden met extra bergruimte aan de zijkant.',
    category: 'constructie',
    startYear: 2029,
    recurrence: { kind: 'eenmalig' },
    estimatedCost: 25000,
    currency: 'EUR',
    status: 'idee',
    execution: 'aannemer',
    estimatedDuration: '3 maanden',
  },
  {
    id: T.zwembad,
    title: 'Zwembad aanleggen',
    description: 'Inground zwembad in de achtertuin. Nog in oriëntatiefase.',
    category: 'tuin',
    startYear: 2030,
    recurrence: { kind: 'eenmalig' },
    estimatedCost: 40000,
    currency: 'EUR',
    status: 'idee',
    execution: 'aannemer',
  },
];

// For seed data: all past entries were completed in a year that was CURRENT_YEAR at
// the time, so estimatedCostBase == estimatedCostAdjusted (inflation factor = 1).
const history: HistoryEntry[] = [
  {
    id: uid(),
    taskId: T.tuinhek,
    title: 'Tuinhek vervangen',
    completedAt: { jaar: 2024, maand: 5 },
    estimatedCostBase: 1800,
    estimatedCostAdjusted: 1800,
    actualCost: 1950,
    notes: 'Iets duurder uitgevallen door extra beslag.',
  },
  {
    id: uid(),
    taskId: T.keuken,
    title: 'Keuken renovatie – fase 1 (kastjes + werkblad)',
    completedAt: { jaar: 2024, maand: 9 },
    estimatedCostBase: 12000,
    estimatedCostAdjusted: 12000,
    actualCost: 11400,
    notes: 'Eerste fase afgerond, tegels nog te doen.',
  },
  {
    id: uid(),
    taskId: T.dak,
    title: 'Dakinspectie & kleine reparaties',
    completedAt: { jaar: 2024, maand: 4 },
    estimatedCostBase: 800,
    estimatedCostAdjusted: 800,
    actualCost: 750,
    notes: '3 dakpannen vervangen, verder in goede staat.',
  },
  {
    id: uid(),
    taskId: T.goten,
    title: 'Goten reinigen',
    completedAt: { jaar: 2024, maand: 11 },
    estimatedCostBase: 200,
    estimatedCostAdjusted: 200,
    actualCost: 200,
  },
  {
    id: uid(),
    // Unplanned — no taskId
    title: 'Lekkage badkamerkraan repareren',
    completedAt: { jaar: 2025, maand: 1 },
    actualCost: 280,
    notes: 'Ongeplande reparatie, kraan volledig vervangen.',
  },
  {
    id: uid(),
    taskId: T.ketelservice,
    title: 'Jaarlijkse ketelservice',
    completedAt: { jaar: 2025, maand: 10 },
    estimatedCostBase: 150,
    estimatedCostAdjusted: 150,
    actualCost: 165,
    notes: 'Kleine lekkage gevonden en direct verholpen.',
  },
  {
    id: uid(),
    taskId: T.rookmelder,
    title: 'Rookmelder controle',
    completedAt: { jaar: 2025, maand: 3 },
    estimatedCostBase: 30,
    estimatedCostAdjusted: 30,
    actualCost: 28,
  },
  {
    id: uid(),
    // Unplanned — no taskId
    title: 'CV-pomp vervangen',
    completedAt: { jaar: 2025, maand: 12 },
    actualCost: 420,
    notes: 'Defecte pomp midden in de winter, spoedvervanging.',
  },
];

const data = defaultData();
data.tasks = tasks;
data.history = history;

writeData(data);
console.log(`Seed voltooid: ${tasks.length} taken, ${history.length} historie-items.`);
```

- [ ] **Step 2: Commit**

```bash
git add scripts/seed.ts
git commit -m "feat: seed script with realistic Dutch sample data"
```

---

## Task 12: Integration smoke test

- [ ] **Step 1: Run all unit tests**

```bash
bun test
```

Expected: 15 tests pass, 0 fail.

- [ ] **Step 2: Seed the database**

```bash
bun run scripts/seed.ts
```

Expected output:
```
Seed voltooid: 13 taken, 8 historie-items.
```

- [ ] **Step 3: Start the server**

```bash
bun run src/server/index.ts &
```

Expected output:
```
Huisplanner draait op http://0.0.0.0:3000
```

- [ ] **Step 4: Verify GET /api/tasks returns seeded data**

```bash
curl -s http://localhost:3000/api/tasks | bun -e "const d = await Bun.stdin.json(); console.log('taken:', d.length)"
```

Expected: `taken: 13`

- [ ] **Step 5: Verify GET /api/settings**

```bash
curl -s http://localhost:3000/api/settings
```

Expected: `{"inflatiePercentage":3,"tijdlijnHorizon":5}`

- [ ] **Step 6: Verify POST /api/tasks with cycle detection**

```bash
# First get the ID of 'Zoldervak isoleren' (which depends on nothing)
ZOLDER_ID=$(curl -s http://localhost:3000/api/tasks | bun -e "
  const tasks = await Bun.stdin.json();
  const t = tasks.find(t => t.title === 'Zoldervak isoleren');
  process.stdout.write(t.id);
")

# Get the ID of 'Woonkamer & hal schilderen' (which depends on zolder)
SCHILDER_ID=$(curl -s http://localhost:3000/api/tasks | bun -e "
  const tasks = await Bun.stdin.json();
  const t = tasks.find(t => t.title.includes('schilderen'));
  process.stdout.write(t.id);
")

# Try to make zolder depend on schilderen — this should create a cycle and return 400
curl -s -X PUT http://localhost:3000/api/tasks/$ZOLDER_ID \
  -H 'Content-Type: application/json' \
  -d "{\"id\":\"$ZOLDER_ID\",\"title\":\"Zoldervak isoleren\",\"startYear\":2026,\"recurrence\":{\"kind\":\"eenmalig\"},\"currency\":\"EUR\",\"status\":\"bezig\",\"dependsOn\":[\"$SCHILDER_ID\"]}"
```

Expected: `{"error":"Kan afhankelijkheid niet toevoegen: dit zou een kringverwijzing veroorzaken."}`

- [ ] **Step 7: Kill server and commit**

```bash
kill %1
git add -A
git commit -m "chore: verified Phase 1 integration (seed + API smoke test)"
```

---

## Spec coverage check

| Spec requirement | Task |
|---|---|
| `bun init` with strict tsconfig + Preact JSX | Task 1 |
| `src/shared/types.ts` complete | Task 2 |
| `storage.ts`: readData, writeData, defaultData | Task 3 |
| `storage.ts`: schemaVersion rejection | Task 3, tested Task 4 |
| `storage.ts`: atomic write + timestamped backups, keep 5 | Task 3, tested Task 4 |
| `routes/tasks.ts`: full CRUD | Task 5 |
| Cycle detection (DFS, reject on cycle) | Task 5, tested Task 6 |
| `endYear >= startYear` validation | Task 5, tested Task 6 |
| `dependsOn` IDs exist validation | Task 5, tested Task 6 |
| `estimatedCost >= 0` validation | Task 5, tested Task 6 |
| Delete cascades: clean up `dependsOn` references | Task 5 |
| `routes/history.ts`: full CRUD | Task 7 |
| `routes/settings.ts`: GET + PUT + validation | Task 8 |
| Bind `0.0.0.0:3000` | Task 9 |
| `GET /api/export`, `POST /api/import` | Task 9 |
| SPA catch-all serving `public/index.html` | Task 9 |
| `/assets/*` static serving | Task 9 |
| `public/index.html` minimal shell | Task 10 |
| `scripts/seed.ts`: 13 tasks, 8 history, realistic data | Task 11 |
| writeData → readData round-trip test | Task 4 |
| Cycle detection test | Task 6 |
| schemaVersion mismatch rejection test | Task 4 |
