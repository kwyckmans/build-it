# Huisplanner — Project Specification

> **Handoff document for Claude Code.** Self-contained. Read fully before starting any phase.
> Last updated: April 2026.

---

## 1. Project Overview

A personal home project planner for two people, hosted on a home server. Not distributed, no auth needed — the home network is the trust boundary.

**Goals:**
- Plan and track house projects and maintenance over a multi-year horizon
- Keep a historical log of completed work (planned and unplanned)
- Visualise recurring maintenance schedules and flag overdue items
- Support dependency relationships between projects
- Estimate future costs with inflation adjustment

**Non-goals (explicitly out of scope):**
- Multi-user auth
- Real-time sync / concurrent edits
- Mobile-optimised layout (desktop-first is fine)
- Gantt charts

**UI language:** Dutch throughout. Data values (status strings, categories, etc.) are Dutch. TypeScript property names stay English (idiomatic).

---

## 2. Tech Stack & Conventions

| Layer | Choice |
|---|---|
| Runtime | Bun |
| Language | TypeScript (strict, no `any`) |
| Frontend | Preact + JSX + hooks |
| Styling | Pico CSS baseline, plain CSS custom properties |
| Backend | Minimal hand-rolled Bun HTTP server (no framework) |
| Data | JSON file on disk (`data/app.json`) |
| Bundler | Bun's built-in bundler |

### Code conventions (enforce throughout)

- **No premature abstractions.** Solve the problem at hand. Abstract when a pattern appears three or more times.
- **No `any`, no type assertions** unless genuinely unavoidable — comment why if used.
- **Shared types** live in `src/shared/types.ts` only. Client and server both import from there. Never redefine.
- **Comments explain *why*, not *what*.** Self-documenting names preferred.
- **Pico CSS is classless by default.** Use semantic HTML. Add classes only when Pico's defaults aren't sufficient. Custom CSS uses custom properties, never hardcoded colours.
- **No additional dependencies** without a clear reason. Flag and justify if you think one is needed.
- **Tests:** only for non-trivial logic — recurrence expansion, inflation calculation, FuzzyDate comparison, duration parsing, cycle detection. Use Bun's built-in test runner.

---

## 3. Data Model

### `src/shared/types.ts` — complete definition

```typescript
// All status/priority/execution values are Dutch strings so they read naturally
// in the JSON and in UI code. TypeScript property names stay English.

export type Status =
  | "gepland"           // planned
  | "bezig"             // in-progress
  | "grotendeels-klaar" // mostly-done
  | "gedaan"            // done
  | "overgeslagen"      // skipped / won't do
  | "idee";             // idea — shown dimmed on timeline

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
  id: string;      // nanoid, generated on create
  label: string;
  done: boolean;
}

export interface Task {
  id: string;      // nanoid; must not contain ":" — see §6.3
  title: string;
  description?: string;   // markdown-free plain text, newlines allowed
  category?: string;      // free text with Dutch suggestions (see §8)

  startYear: number;
  endYear?: number;       // for multi-year projects; must be >= startYear

  recurrence: Recurrence;
  estimatedCost?: number; // in current-year (CURRENT_YEAR) money, EUR
  currency: string;       // always "EUR" for now, stored for future-proofing

  status: Status;
  priority?: Priority;
  execution?: Execution;
  estimatedDuration?: string; // free text, Dutch — e.g. "3 maanden", "2–3 weken"

  dependsOn?: string[];   // task IDs; must not create cycles
  subtasks?: Subtask[];
}

export interface HistoryEntry {
  id: string;
  taskId?: string;            // absent for unplanned/ad-hoc work
  title: string;              // denormalised — stable if task is renamed
  completedAt: FuzzyDate;
  estimatedCostBase?: number; // task.estimatedCost at time of completion (CURRENT_YEAR money)
  estimatedCostAdjusted?: number; // same value inflated to completedAt.jaar — compare against actualCost
  actualCost?: number;        // in completedAt.jaar money (what was actually spent)
  notes?: string;
}

export interface Settings {
  inflatiePercentage: number; // default 3 (= 3% per year)
  tijdlijnHorizon: number;    // how many years ahead to show recurring tasks; default 5
}

export interface AppData {
  schemaVersion: number;      // increment on breaking schema changes; load bails loudly on mismatch
  tasks: Task[];
  history: HistoryEntry[];
  settings: Settings;
}
```

### Key design decisions

- `estimatedCost` on `Task` is always in **current-year money** (whatever `CURRENT_YEAR` is at the moment of display). The UI applies inflation for display; the stored value never changes.
- `HistoryEntry` stores **both** a base snapshot and an inflation-adjusted snapshot taken at completion time. `estimatedCostBase` is the task's `estimatedCost` in whatever `CURRENT_YEAR` was at the moment of completion. `estimatedCostAdjusted` is that value projected forward to `completedAt.jaar` using the inflation rate in settings at time of completion. The latter is what you compare to `actualCost`, because actual spend is in completion-year money. Keeping both means you can still reason about the estimate in "today's money" later, and re-running inflation projections never silently changes historical records.
- Recurring tasks are stored as a **single Task** with `recurrence: { kind: "terugkerend", intervalJaar: N }`. The timeline view **expands** them into virtual occurrences (see §6.3). Each occurrence's completion is tracked via a `HistoryEntry`.
- `endYear` on a recurring task is unusual but allowed (e.g. "do this every year from 2026 to 2030"). Validate on save.
- Subtask `id` is generated on creation. Never use array index as identifier — order changes on reorder.
- `schemaVersion` starts at `1`. Increment only on breaking changes. On load, mismatched versions should return a loud error — don't try to auto-migrate silently.
- Orphan history policy: when a task is deleted, any `HistoryEntry.taskId` referring to it is **left intact** (dangling reference). The history view handles this: `if (entry.taskId && tasks.find(...))` controls whether the title is clickable. Rationale: deleting a task shouldn't erase historical record.

---

## 4. File Structure

```
/
├── src/
│   ├── shared/
│   │   └── types.ts
│   ├── server/
│   │   ├── index.ts          # Bun HTTP server, routes wiring
│   │   ├── storage.ts        # atomic JSON read/write, backup
│   │   └── routes/
│   │       ├── tasks.ts      # /api/tasks CRUD
│   │       ├── history.ts    # /api/history CRUD
│   │       └── settings.ts   # /api/settings GET/PUT
│   └── client/
│       ├── index.tsx         # Preact entry, mounts <App />
│       ├── app.tsx           # router + shell (nav + views)
│       ├── components/
│       │   ├── TaskCard.tsx
│       │   ├── YearBlock.tsx
│       │   ├── DepLines.tsx        # SVG overlay component
│       │   ├── MarkDoneModal.tsx
│       │   ├── ConfirmModal.tsx
│       │   └── SubtaskList.tsx
│       ├── views/
│       │   ├── Tijdlijn.tsx
│       │   ├── ProjectDetail.tsx   # full-page view, read + edit mode
│       │   ├── Geschiedenis.tsx
│       │   ├── Onderhoud.tsx
│       │   └── Instellingen.tsx
│       └── utils/
│           ├── inflatie.ts         # inflation calc + formatting
│           ├── duur.ts             # Dutch duration string parser
│           ├── datum.ts            # FuzzyDate helpers
│           ├── herhaling.ts        # recurring task expansion
│           └── i18n.ts             # all Dutch label maps
├── data/
│   └── app.json
├── public/
│   └── index.html          # shell; Bun serves this for all non-API routes
├── scripts/
│   └── seed.ts             # generates sample Dutch data (run once)
├── bunfig.toml
├── tsconfig.json
└── package.json
```

---

## 5. API Design

### Server (`src/server/index.ts`)

Hand-rolled router in Bun. Pattern: check `req.method` and `new URL(req.url).pathname`. Return `Response` objects directly.

All API responses are JSON. Errors return `{ error: string }` with appropriate status codes.

**Bind address:** the server binds to `0.0.0.0` on a configurable port (default `3000`) so both laptops on the home LAN can reach it. Do not default to `127.0.0.1`.

**Atomic writes:** `storage.ts` must write to a `.tmp` file then `rename()` — never write directly to `app.json`. Backups use timestamped filenames (`app.json.bak.YYYYMMDD-HHMMSS`); on each successful write, keep the 5 most recent and delete older ones. Timestamped names are more forensically useful than rotated numeric suffixes and the delete-oldest logic is simpler.

### Endpoints

```
GET    /api/tasks                 → Task[]
POST   /api/tasks                 → Task (body: Omit<Task, 'id'>)
GET    /api/tasks/:id             → Task
PUT    /api/tasks/:id             → Task (body: Task)
DELETE /api/tasks/:id             → { ok: true }

GET    /api/history               → HistoryEntry[]
POST   /api/history               → HistoryEntry (body: Omit<HistoryEntry, 'id'>)
DELETE /api/history/:id           → { ok: true }

GET    /api/settings              → Settings
PUT    /api/settings              → Settings (body: Settings)

GET    /api/export                → app.json download (Content-Disposition: attachment)
POST   /api/import                → replace entire app.json (destructive; backup first)

GET    /*                         → serve public/index.html (SPA catch-all)
GET    /assets/*                  → serve bundled JS/CSS
```

### Validation rules (enforce server-side)

- `task.endYear`, if set, must be `>= task.startYear`
- `task.dependsOn` IDs must all exist in `tasks`
- Dependency cycles must be rejected. **Algorithm:** given a proposed set of edges (task → its `dependsOn` entries), run DFS starting from the task being saved. If the traversal ever reaches the task's own ID, reject with a cycle error. Runs on every create/update of a task.
- `task.estimatedCost` must be `>= 0` if set
- `settings.inflatiePercentage` must be between 0 and 20
- `settings.tijdlijnHorizon` must be between 1 and 20

---

## 6. Feature Specifications

### 6.1 Inflation-adjusted costs

**Location:** `src/client/utils/inflatie.ts`

```typescript
// Task.estimatedCost is in CURRENT_YEAR money.
// CURRENT_YEAR is derived from new Date().getFullYear() — never hardcoded.

export function inflatieData(year: number, settings: Settings) {
  const jaren = Math.max(0, year - new Date().getFullYear());
  const factor = Math.pow(1 + settings.inflatiePercentage / 100, jaren);
  return {
    factor,
    pct: Math.round((factor - 1) * 100), // e.g. 6 for "+6%"
    gecorrigeerd: (baseCost: number) => Math.round(baseCost * factor),
  };
}
```

**Display rules:**
- Current year: show base cost, no indicator
- Future year: show inflation-adjusted cost + `+X%` in amber on the cost tag
- Year heading total: sum of inflation-adjusted costs for real tasks (not ideas)
- Year heading: show `+X% inflatie` note next to total if `pct > 0`
- Project detail panel (for future tasks): show a callout box with base cost, adjusted cost, and the delta amount — e.g. "Basisschatting €4.500 (2026) → verwacht €4.781 in 2028 bij 3%/jr (+€281)"

### 6.2 Duration string parser (Dutch)

**Location:** `src/client/utils/duur.ts`

Parse free-form Dutch duration strings into days for timeline span calculation. Return 0 if unparseable (don't crash).

Supported patterns (case-insensitive):
- `1 dag`, `2 dagen`
- `half dag`
- `1 uur`, `3 uur`
- `2 weken`, `1 week`
- `2–3 weken`, `1-2 weken` (en-dash or hyphen, average of range)
- `3 maanden`, `1 maand`
- `2–4 maanden`

Semantics: these are **calendar/mental spans**, not effort hours. A kitchen renovation that occupied 3 calendar months is `3 maanden` even if only 14 working days were actually spent.

**Year span warnings** (configurable in future; hardcoded for now):
- `>= 3 maanden` in a single year → amber warning
- `>= 5 maanden` in a single year → red warning
- Ideas are excluded from span calculation

### 6.3 Recurring task expansion

**Location:** `src/client/utils/herhaling.ts`

The core algorithm. Recurring tasks (`recurrence.kind === "terugkerend"`) appear as multiple independent virtual cards on the timeline — one per year they are due, up to `settings.tijdlijnHorizon` years in the future.

```typescript
export interface VirtualOccurrence {
  task: Task;                  // original task
  year: number;                // the year of this occurrence
  virtualId: string;           // `${task.id}:${year}` — stable identifier
  status: OccurrenceStatus;    // derived (see below)
  completedEntry?: HistoryEntry; // the matching history entry if done
}

export type OccurrenceStatus = "gepland" | "bezig" | "gedaan" | "gemist";
// "gemist" = overdue occurrence (year < currentYear, no history entry)
```

**Virtual ID format:** `${taskId}:${year}`. Task IDs are generated via `nanoid` (URL-safe alphabet, no colons), so `split(":")` round-trips safely. If the ID generation strategy ever changes, preserve the no-colon invariant or switch to a different separator throughout.

**Expansion logic:**

```
for each recurring task T:
  firstYear = T.startYear
  lastYear = T.endYear ?? (currentYear + settings.tijdlijnHorizon)
  for year = firstYear to lastYear, step T.recurrence.intervalJaar:
    H = findMatchingHistory(T, year)
    status:
      - if H exists → "gedaan"
      - if year < currentYear and no H → "gemist"
      - if year === currentYear and no H → (T.status === "bezig" ? "bezig" : "gepland")
      - if year > currentYear → "gepland"
    emit VirtualOccurrence { task: T, year, virtualId, status, completedEntry: H }
```

**Recurring task `status` field — lifecycle rule:**

`Task.status` on a recurring task represents the state of the **current-year occurrence only**. Rules:

- Non-current occurrences (past or future) derive status purely from history and year — they ignore `T.status` entirely.
- The current-year occurrence uses `T.status` if it's `bezig` (so you can flag "I've started the annual boiler service but haven't finished"); otherwise it shows `gepland`.
- When a recurring task occurrence is marked done (via MarkDoneModal), the server creates the history entry **and** resets `T.status` back to `gepland` so next year's occurrence starts clean. This is the one case where mark-done *does* write `T.status`, contrary to the generic rule for one-off tasks.
- Statuses `gedaan`, `overgeslagen`, `grotendeels-klaar`, and `idee` are not meaningful on recurring tasks and should be disallowed in the edit form (UI constraint, not a server-side validation — recurring + one of those states just wouldn't make sense to the user).

**Matching history entries to occurrences:** A history entry matches an occurrence for year `Y` if `entry.completedAt.jaar === Y`. The completion year is recorded explicitly in the MarkDoneModal (see §6.6) and must equal the occurrence's year — the modal defaults to the occurrence year, so the user rarely needs to change it. This is stricter than a windowed match but avoids the "unplanned 2028 roof inspection falsely closes the 2026 occurrence" trap. If you genuinely need to backfill an older occurrence, set the datum to that year explicitly.

**Timeline display:** Virtual occurrences from recurring tasks are merged with regular tasks in `buildTimelineYear()`. They appear in the year block for their `occurrence.year`. Dragging a virtual occurrence is disabled — the underlying task's `startYear` would need to change, which is an edit operation.

**Marking a virtual occurrence done:** Opens the `MarkDoneModal` with `taskId` and `year` pre-set. On confirm, creates a `HistoryEntry` and resets `T.status` to `gepland` as described above. The next occurrence auto-appears on re-render.

### 6.4 Task card (timeline)

Each card shows:
- Priority left border (3px coloured, matches dot)
- Task name (bold)
- Description: first line only, truncated with `text-overflow: ellipsis`
- Tags row: category, inflation-adjusted cost (+% indicator), estimated duration, execution, recurrence interval (`↻ elke Xj`), endYear span (`t/m 2028`)
- Dependency note: `↳ na: [Task naam ✓]` — status suffix: ✓ gedaan, ≈ grotendeels klaar, … bezig, (bold no suffix) = gepland/bezig
- Priority dot (top-right): click to cycle `kritiek → hoog → middel → laag → kritiek`
- Status badge (bottom-right)

**Priority colours** (define as CSS custom properties in the base stylesheet):
- `kritiek` — red (`#d93a3a`)
- `hoog` — amber (`#e58a00`)
- `middel` — blue (`#2d6cdf`)
- `laag` — grey-green (`#6b8a6a`)
- No priority — no accent border, neutral dot

These are starting values; tweak in CSS variables, not in component code.

**Idea tasks** (`status === "idee"`): `opacity: 0.38`, `filter: grayscale(0.5)`, `border-style: dashed`. No priority accent. Sorted last in each year group. Excluded from cost and span totals.

**Faded tasks** (`status === "gedaan" || "overgeslagen"`): `opacity: 0.55`.

**Clicking a card** navigates to `/#/project/:id` (or `/#/project/:taskId/:year` for a virtual occurrence). Not a panel — a full page.

### 6.5 Dependency system

**Data:** `task.dependsOn: string[]` — list of task IDs this task must come after.

**Validation:**
- Cycles rejected on save (server-side DFS check — see §5)
- Drag validation: cannot drag a task to a year earlier than `(dep.endYear ?? dep.startYear)` of any of its dependencies; cannot drag a dependency to a year after `(dependent.endYear ?? dependent.startYear)` of any of its dependents. Using `endYear ?? startYear` correctly models multi-year projects (the dependent can't start until the dep *finishes*).
- Depending on a recurring task is allowed; the constraint uses the recurring task's `startYear` (when the first occurrence is due). This is a rare case and worth a note in the dep selector UI ("afhankelijkheid van een terugkerende taak gebruikt het startjaar").

**Visual (dep lines):**
- SVG overlay injected into the timeline container (`position: absolute; top: 0; left: 0; pointer-events: none`)
- Rendered after layout via `requestAnimationFrame`
- Each dependency pair gets its own vertical rail (staggered 7px apart, left-to-right, starting at x=8)
- Lines only drawn when both tasks are visible on the current timeline (i.e. both `startYear >= currentYear`)
- Small dot at source (dependency), larger dot at destination (dependent)
- Hover on a `↳ na:` dep-ref span → highlight the referenced card (orange border + glow)
- Lines should redraw on window resize (use `ResizeObserver`)

**Managing dependencies in edit form:** multi-select or searchable combobox of existing tasks. Show cycle detection inline (don't allow saving if cycle detected).

### 6.6 Mark done flow

Triggered by: "Markeer als gedaan" button on both the task card (context menu or button) and the project detail page.

**Modal: `MarkDoneModal`**

Props: `{ taskId: string; defaultYear?: number; defaultMonth?: number }`. For a virtual occurrence, the caller passes `defaultYear = occurrence.year`. For a regular task, `defaultYear` defaults to the current year.

Fields:
- **Datum** (required): year input + optional month dropdown. Default: `defaultYear` / `defaultMonth ?? current month`. For recurring tasks, this **must** equal the occurrence year being closed (see §6.3 matching rule). The form warns if the user changes it away from the default.
- **Werkelijke kosten**: number field. Pre-filled with the inflation-adjusted `estimatedCost` for the datum's year (reactive — updates if the user changes the year). Label shows base estimate for reference: `(schatting: €4.500 in 2026 → €4.781 in 2028)`.
- **Notities**: textarea, optional.

On confirm:
1. Compute `estimatedCostAdjusted = task.estimatedCost * inflationFactor(completedAt.jaar)` using current settings.
2. `POST /api/history` with `{ taskId, title: task.title, completedAt, estimatedCostBase: task.estimatedCost, estimatedCostAdjusted, actualCost, notes }`
3. For one-off tasks: `PUT /api/tasks/:id` updating `status` to `"gedaan"`.
4. For recurring tasks: `PUT /api/tasks/:id` updating `status` to `"gepland"` (reset for next occurrence, per §6.3).

**Won't do:** Sets `status` to `"overgeslagen"`. Simple confirmation dialog — no form needed. Not applicable to recurring tasks (if you want to stop a recurring task permanently, edit it and set `endYear`).

### 6.7 Project detail page (`/#/project/:id`)

This is a full-page view, not a panel. Richer real estate, better editing experience.

**Read mode layout:**

```
[← Terug naar tijdlijn]                    [Bewerken]  [⋮]
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
[Status badge]  [Priority tag]  [Execution tag]
TAAK TITEL
2026  ·  Geschat: €1.200 (+6% inflatie in 2028)  ·  2–3 weken
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

OMSCHRIJVING
Full description text, multi-line, pre-wrap.

SUBTAKEN  (2/5 voltooid)
☑  Taak 1
☐  Taak 2
...

AFHANKELIJKHEDEN
Vereist na: [Dakcontrole ✓]
Geblokkeerd door dit project: [Verven exterieur]

GERELATEERDE GESCHIEDENIS
Nov 2025  Fase 1 (kasten + vloer)  €11.400 werkelijk / €12.000 geschat (2025-geld)
[+ Log voltooiing]

[Markeer als gedaan]  [Wil niet doen]  [Verwijderen]
```

**History row display:** "€X werkelijk / €Y geschat (Z-geld)" where X = `actualCost`, Y = `estimatedCostAdjusted`, Z = `completedAt.jaar`. This makes it obvious both numbers are in the same year's money. If `estimatedCostAdjusted` is absent (old record), fall back to `estimatedCostBase` with a "(oorspronkelijk)" suffix.

**Edit mode:**

Toggle via "Bewerken" button. All fields become editable inline. Subtasks gain drag handles (drag to reorder) and a trash icon per row, plus an "Subtaak toevoegen" input at the bottom. Save/Annuleren buttons at top and bottom.

Form fields (all in Dutch labels):
- Titel (text input, required)
- Omschrijving (textarea)
- Categorie (text input with datalist suggestions)
- Startjaar / Eindjaar (number inputs; eindjaar optional, must be ≥ startjaar)
- Status (select) — for recurring tasks, limited to `gepland` / `bezig` (see §6.3)
- Prioriteit (select)
- Uitvoering (select)
- Geschatte duur (text input)
- Geschatte kosten (number input)
- Herhaling: radio "eenmalig" / "terugkerend", if terugkerend: interval in jaren
- Afhankelijkheden: searchable multi-select of task titles

**Subtask reordering:** drag-and-drop with drag handles. On drop, reorder array and save.

**New task:** `/#/project/nieuw` — same page in edit mode with all fields empty. `startYear` defaults to current year.

**Delete:** confirmation dialog "Weet je het zeker? Dit project wordt permanent verwijderd." Navigates back to timeline on confirm. Also deletes the task's ID from any other task's `dependsOn`. History entries referencing the deleted task are **not** removed (orphan policy — see §3).

### 6.8 History view (`/#/geschiedenis`)

- Sorted by `completedAt` descending (most recent first)
- Grouped by year with a sticky year header
- Each entry: date (month + year), title, optional notes, actual cost, estimate comparison (using `estimatedCostAdjusted` in completion-year money), "Ongepland" badge if no `taskId`
- If `taskId` exists and task still exists: clicking the title navigates to `/#/project/:id`. If task is deleted (orphan), show title as plain text, no link.
- "Log ongepland werk" button: opens a form (title, datum, werkelijke kosten, notities) → `POST /api/history` with no `taskId`, and no estimate fields.
- Delete icon per entry (with confirmation)
- No editing of history entries (delete and re-log if wrong)

### 6.9 Maintenance view (`/#/onderhoud`)

Derived entirely from recurring tasks + history. No stored state.

Groups: **Achterstallig** (overdue), **Dit jaar**, **Aankomend**.

For each recurring task:
- Find most recent `HistoryEntry` with matching `taskId`
- `volgendJaar = lastEntry ? lastEntry.completedAt.jaar + intervalJaar : task.startYear`
- Display differs by group:
  - **Achterstallig**: "Achterstallig sinds {volgendJaar}" (e.g. "Achterstallig sinds 2026" when viewed in 2028). Reads more naturally than "next due 2026" for work that's overdue.
  - **Dit jaar**: "Gepland dit jaar" + "Laatst voltooid: {jaar}" (or "Geen record")
  - **Aankomend**: "Volgende: {volgendJaar}" + interval
- Click → `/#/project/:id`

### 6.10 Settings view (`/#/instellingen`)

Simple form:
- Inflatie per jaar (number, 0–20, default 3) — affects all future cost displays
- Tijdlijn horizon (number, 1–20 jaar, default 5) — how far ahead recurring tasks expand
- [Export data] → GET /api/export (triggers download)
- [Importeer data] → file input + POST /api/import (with "dit overschrijft alle data" warning)

---

## 7. Client Architecture

### Routing

**Hash-based routing.** This is the committed choice — it works reliably with Bun's static file serving and sidesteps the catch-all ambiguity that path-based routing would require. All routes are hash fragments:

```
/#/                       → Tijdlijn (default)
/#/tijdlijn               → Tijdlijn
/#/project/nieuw          → ProjectDetail (create mode)
/#/project/:id            → ProjectDetail (read/edit mode)
/#/project/:id/:year      → ProjectDetail (virtual occurrence context)
/#/geschiedenis           → Geschiedenis
/#/onderhoud              → Onderhoud
/#/instellingen           → Instellingen
```

Parse `window.location.hash` on load and on `hashchange` events. Navigation is plain `window.location.hash = '/#/...'` or `<a href="#/...">`.

### State management

Preact `useState` / `useReducer` only. No external store library. Data fetching: plain `fetch`. Pattern:

```typescript
// Each view fetches its own data on mount
const [tasks, setTasks] = useState<Task[]>([]);
const [loading, setLoading] = useState(true);
const [error, setError] = useState<string | null>(null);

useEffect(() => {
  fetch('/api/tasks')
    .then(r => r.json())
    .then(setTasks)
    .catch(() => setError('Laden mislukt'))
    .finally(() => setLoading(false));
}, []);
```

Mutations: optimistic updates are optional. A full re-fetch after each mutation is acceptable for this scale.

**Concurrency note:** two people editing simultaneously = silent last-write-wins. For a 2-person household this is acceptable for now and is a known limitation, not a bug. If it becomes painful, revisit with per-task `updatedAt` timestamps and reject stale PUTs.

### Bundling / dev loop

Use `bun build --watch src/client/index.tsx --outdir public/assets --target browser` for development. The server serves whatever is in `public/assets/` at `/assets/*`. For production (home-server deploy), a single `bun build` runs once and the output is committed-or-staged into `public/assets/`. No on-request builds.

### Timeline view structure

```
<Tijdlijn>
  <Legend />
  <DepLines tasks={visibleTasks} />   {/* SVG overlay */}
  {years.map(year =>
    <YearBlock year={year} tasks={tasksForYear} />
  )}
  <NewYearDropZone nextYear={maxYear + 1} />
</Tijdlijn>
```

`tasksForYear` includes both regular tasks and expanded recurring occurrences for that year.

Sort order within a year: by priority (`kritiek → hoog → middel → laag → undefined`), then ideas last.

---

## 8. Dutch Localisation

All UI text is Dutch. Keep a central map in `src/client/utils/i18n.ts`.

### Status labels

| Code | Display |
|---|---|
| `gepland` | Gepland |
| `bezig` | Bezig |
| `grotendeels-klaar` | Grotendeels klaar |
| `gedaan` | Gedaan |
| `overgeslagen` | Overgeslagen |
| `idee` | Idee |

### Priority labels

| Code | Display |
|---|---|
| `kritiek` | Kritiek |
| `hoog` | Hoog |
| `middel` | Middel |
| `laag` | Laag |

### Execution labels

| Code | Display |
|---|---|
| `zelf` | Zelf |
| `aannemer` | Aannemer |
| `gemengd` | Zelf + aannemer |

### Category suggestions (free text, these are datalist hints)

`constructie`, `interieur`, `exterieur`, `tuin`, `cv/klimaat`, `veiligheid`, `elektra`, `loodgieterswerk`, `dak`, `riolering`

### Month abbreviations

`Jan Feb Mrt Apr Mei Jun Jul Aug Sep Okt Nov Dec`

### Navigation

`Tijdlijn`, `Geschiedenis`, `Onderhoud`, `Instellingen`

### Common UI strings (non-exhaustive — extend as needed)

| Key | Text |
|---|---|
| add_task | Taak toevoegen |
| save | Opslaan |
| cancel | Annuleren |
| edit | Bewerken |
| delete | Verwijderen |
| confirm_delete | Weet je het zeker? Dit wordt permanent verwijderd. |
| mark_done | Markeer als gedaan |
| wont_do | Wil niet doen |
| log_work | Log werk |
| log_unplanned | Log ongepland werk |
| back_to_timeline | ← Terug naar tijdlijn |
| this_year | dit jaar |
| estimated_cost | Geschatte kosten |
| actual_cost | Werkelijke kosten |
| estimated_duration | Geschatte duur |
| dependencies | Afhankelijkheden |
| subtasks | Subtaken |
| description | Omschrijving |
| notes | Notities |
| completed_on | Voltooid op |
| recurrence | Herhaling |
| every_n_years | Elke {n} jaar |
| once | Eenmalig |
| no_description | Geen omschrijving toegevoegd. |
| no_history | Nog geen geschiedenis. |
| no_tasks_this_year | Geen projecten gepland voor dit jaar. |
| inflation_note | Basisschatting {base} ({baseYear}) → verwacht {adjusted} in {year} bij {pct}%/jr (+{delta}) |
| overdue_since | Achterstallig sinds {jaar} |
| save_error | Er is iets misgegaan bij het opslaan. Probeer het opnieuw. |
| cycle_error | Kan afhankelijkheid niet toevoegen: dit zou een kringverwijzing veroorzaken. |
| load_error | Laden mislukt. Controleer de verbinding met de server. |
| schema_version_error | Dataversie komt niet overeen. Maak een back-up en werk de app bij. |
| unplanned | Ongepland |

### Number and currency formatting

Use the `nl-NL` locale throughout:

```typescript
new Intl.NumberFormat('nl-NL', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
}).format(amount)
// → "€ 4.500"
```

---

## 9. Sample Data (`scripts/seed.ts`)

Run once to populate `data/app.json` with realistic Dutch sample data. This gives new sessions meaningful content to work with. Include:

- 10–12 tasks spanning 2024–2030
- Mix of statuses, priorities, executions
- 2–3 recurring tasks (ketelservice, rookmeldercontrole, goten reinigen)
- 2–3 dependency relationships
- 1–2 idea tasks
- 8–10 history entries (including one unplanned, with both `estimatedCostBase` and `estimatedCostAdjusted` filled where applicable)

Example tasks (Dutch titles):
- Tuinhek vervangen (gedaan, 2023)
- Keuken renovatie (grotendeels-klaar, 2024–2025)
- Zoldervak isoleren (bezig, 2026)
- Woonkamer & hal schilderen (gepland, 2026, afhankelijk van zolder)
- Jaarlijkse ketelservice (terugkerend, elke 1 jaar, 2026)
- Rookmelder controle (terugkerend, elke 1 jaar, 2026)
- Goten reinigen (terugkerend, elke 2 jaar, 2026)
- Dakinspectie & kleine reparaties (terugkerend, elke 5 jaar, 2026)
- Terras renovatie (gepland, 2027)
- Badkamer renovatie (gepland, 2027–2028, afhankelijk van keuken)
- Buitenschilderwerk (gepland, 2028, afhankelijk van dak)
- Garage uitbouw (idee, 2029)
- Zwembad aanleggen (idee, 2030)

---

## 10. Phased Implementation Plan

Each phase is scoped to fit a single Claude Code session. Start each session by reading this spec fully. The phases are ordered by dependency — complete them in sequence.

Phases 3 and 4 are split into sub-phases (3a/3b, 4a/4b) because they each bundle too much work for a single session.

---

### Phase 1 — Foundation: scaffold, types, storage, API

**Goal:** A working server that reads/writes JSON and serves a bare HTML shell.

Tasks:
1. `bun init` with correct `tsconfig.json` (strict, JSX preact, paths)
2. `src/shared/types.ts` — full type definitions from §3 (including `schemaVersion` and the split `estimatedCostBase` / `estimatedCostAdjusted` fields on `HistoryEntry`)
3. `src/server/storage.ts`:
   - `readData(): AppData` — reject on `schemaVersion` mismatch
   - `writeData(data: AppData): void` — atomic write + timestamped backups (keep last 5 by mtime)
   - `defaultData(): AppData` — sensible empty state with `schemaVersion: 1` and default settings
4. `src/server/routes/tasks.ts` — all CRUD handlers with cycle detection (DFS, §5)
5. `src/server/routes/history.ts` — all CRUD handlers
6. `src/server/routes/settings.ts` — GET + PUT
7. `src/server/index.ts` — wire routes, bind `0.0.0.0:3000`, serve `public/index.html` catch-all
8. `scripts/seed.ts` — run to generate sample data with correct history cost fields
9. `public/index.html` — minimal shell (just mounts `<div id="app">`)
10. Tests: `writeData` → `readData` round-trip; dependency cycle detection; schemaVersion mismatch rejection

**Deliverable:** `bun run src/server/index.ts` starts server on `0.0.0.0:3000`; `curl /api/tasks` returns seeded data.

---

### Phase 2 — Timeline view (read-only)

**Goal:** The timeline renders correctly with all visual features; no mutations yet.

Tasks:
1. Bun bundler config — `bun build --watch src/client/index.tsx --outdir public/assets --target browser`
2. `src/client/utils/i18n.ts` — all label maps
3. `src/client/utils/inflatie.ts` — inflation helpers
4. `src/client/utils/duur.ts` — Dutch duration parser
5. `src/client/utils/datum.ts` — FuzzyDate formatting helpers
6. `src/client/utils/herhaling.ts` — recurring task expansion (§6.3), including the current-year `T.status` handling
7. `src/client/app.tsx` — hash router + nav tabs (parse `window.location.hash`, listen for `hashchange`)
8. `src/client/views/Tijdlijn.tsx`:
   - Fetch tasks + history + settings on mount
   - Build year blocks (current year + future; past years hidden)
   - Expand recurring tasks into virtual occurrences
   - Sort tasks per year: priority order, ideas last
   - Year heading: label, "dit jaar" badge, cost total (inflation-adjusted), span total, warnings
9. `src/client/components/TaskCard.tsx`:
   - All visual features: priority border, name, description snippet, tags, dep note, prio dot, status badge
   - Idea styling (dimmed, dashed)
   - Faded styling for done/skipped
   - Priority colour CSS variables (§6.4)
10. Tests: herhaling expansion (all status branches); inflation calc; duur parser

**Deliverable:** Timeline renders full sample data with correct styling. No clicks work yet.

---

### Phase 3a — Project detail foundation

**Goal:** Read/edit/create a task with core fields. No subtasks, no deps, no mark-done yet.

Tasks:
1. `src/client/components/ConfirmModal.tsx` — reusable generic confirmation dialog (used by this phase and later)
2. `src/client/views/ProjectDetail.tsx`:
   - Fetch single task on mount (by ID from route)
   - Read mode layout per §6.7 (minus subtasks section, minus deps section, minus history section — leave placeholder headings or omit)
   - Edit mode toggle
   - Edit form for core fields: title, description, category, startYear, endYear, status, priority, execution, estimatedDuration, estimatedCost, recurrence (eenmalig/terugkerend + interval)
   - For recurring tasks: status select limited to `gepland` / `bezig` (per §6.3)
   - Validation: endYear ≥ startYear (client-side warning + server-side enforcement)
   - Save button: PUT /api/tasks/:id
   - New-task route `/#/project/nieuw` — same component, empty initial state, POST on save, honours `?startYear=YYYY` query param
   - Delete: ConfirmModal → DELETE /api/tasks/:id → navigate back
3. Navigation wiring: card click on timeline → `/#/project/:id`
4. "Taak toevoegen" button per year on timeline → `/#/project/nieuw?startYear=YYYY`
5. "← Terug naar tijdlijn" link

**Deliverable:** Tasks can be created, viewed, edited (core fields), and deleted. Navigation between timeline and detail works.

---

### Phase 3b — Subtasks, dependencies, mark-done

**Goal:** Complete the detail page: subtasks with reordering, dependency selector, mark-done flow, won't-do flow.

Tasks:
1. `src/client/components/SubtaskList.tsx`:
   - Render list of subtasks with checkboxes
   - Check/uncheck (persisted via PUT /api/tasks/:id)
   - Add subtask (input at bottom, generates nanoid for id)
   - Remove subtask (trash icon, inline confirm via ConfirmModal)
   - Reorder via drag-and-drop (HTML5 Drag and Drop API with drag handles)
2. Dependency selector in ProjectDetail edit mode:
   - Searchable multi-select of existing tasks (titles shown, IDs stored)
   - Client-side cycle detection feedback (run the same DFS used server-side; block save with `cycle_error` label if detected)
   - Note in UI about depending on recurring tasks (§6.5)
3. Dependency read-mode display:
   - "Vereist na:" row listing each dep task with status suffix (✓ / ≈ / … / bold)
   - "Geblokkeerd door dit project:" row listing reverse deps (tasks that depend on this one)
4. `src/client/components/MarkDoneModal.tsx` per §6.6:
   - Props `{ taskId, defaultYear?, defaultMonth? }`
   - Datum input (year + optional month), default from props
   - Werkelijke kosten input, pre-filled reactively with inflation-adjusted estimate for the selected year
   - Notities textarea
   - On confirm: compute `estimatedCostAdjusted`, POST /api/history, PUT task status (`"gedaan"` for one-off, `"gepland"` for recurring)
5. "Markeer als gedaan" button on ProjectDetail → opens MarkDoneModal
6. "Wil niet doen" button on ProjectDetail → ConfirmModal → PUT status `"overgeslagen"`. Disabled for recurring tasks (tooltip: "gebruik eindjaar om een terugkerende taak te stoppen")
7. "Gerelateerde geschiedenis" section on ProjectDetail: client-side filter of all history by taskId, sorted desc. Display format per §6.7.

**Deliverable:** Full task CRUD + subtasks + deps + mark-done working end-to-end. History entries created correctly with both cost snapshots.

---

### Phase 4a — Timeline interactions (drag, priority, drop zone)

**Goal:** Make the timeline interactive — drag tasks between years, create new years, cycle priority.

Tasks:
1. Drag cards between year blocks (HTML5 Drag and Drop):
   - `dragstart` stores `taskId` in `dataTransfer`
   - `dragover` / `dragleave` / `drop` on `.task-list[data-year]`
   - On drop: validate dep constraints per §6.5 (using `endYear ?? startYear`), then PUT /api/tasks/:id with new `startYear`
   - Virtual occurrence cards (recurring tasks) are **not** draggable — `draggable={false}` and visual hint
2. Drag validation feedback:
   - Valid drop target: highlight green during hover
   - Invalid (dep violation): flash red outline + toast explaining the offending dep
3. New-year drop zone — renders below last year block; drop creates the new year by moving the dragged task there
4. Priority dot click — cycles `kritiek → hoog → middel → laag → kritiek`, PUT on each click (optimistic update OK here since it's low-stakes)

**Deliverable:** All timeline mutations work. Drag respects dependency constraints with clear feedback.

---

### Phase 4b — Dependency visualisation

**Goal:** Render the SVG overlay showing dependency relationships across years.

Tasks:
1. `src/client/components/DepLines.tsx`:
   - SVG overlay positioned absolutely over the timeline container
   - Compute line coordinates from the rendered card positions (use `getBoundingClientRect` relative to container)
   - Staggered vertical rails per dep pair (7px apart, starting x=8, left-to-right)
   - Only draw when both source and target cards are in the visible year range
   - Small dot at source, larger dot at destination
2. Render timing:
   - Initial draw via `requestAnimationFrame` after layout
   - Redraw on `ResizeObserver` of the timeline container
   - Redraw after any task mutation (state update triggers re-render; `useLayoutEffect` for coord recalc)
3. Hover interactions:
   - Hover a `↳ na:` dep-ref span in a card → highlight the referenced card (orange border + glow) and emphasise the corresponding line
   - Hover out → restore
4. Performance sanity check: with ~15 tasks and ~5 deps, redraws should be imperceptible. If not, memoise coord calc.

**Deliverable:** Dependency lines render correctly, track card movement on drag, and redraw on resize. Hover highlighting works.

---

### Phase 5 — History and Maintenance views

**Goal:** History and maintenance fully functional.

Tasks:
1. `src/client/views/Geschiedenis.tsx`:
   - Fetch all history on mount
   - Sort descending by date; group by year with sticky header
   - Each entry renders date, title, notes, cost comparison (actual vs `estimatedCostAdjusted`, with "(oorspronkelijk)" fallback if only `estimatedCostBase` exists), "Ongepland" badge
   - Click title (if taskId + task exists) → navigate to project; otherwise plain text
   - Delete entry (ConfirmModal)
   - "Log ongepland werk" form (inline or modal): title, datum, werkelijke kosten, notities → POST /api/history (no taskId, no estimate fields)
2. `src/client/views/Onderhoud.tsx`:
   - Derive maintenance schedule from recurring tasks + history
   - Groups: Achterstallig / Dit jaar / Aankomend
   - Use "Achterstallig sinds {jaar}" label for overdue items (§6.9)
   - Click → navigate to project
3. Recurring task "mark done" flow tested end-to-end on the timeline:
   - Virtual occurrence → click → MarkDoneModal with year pre-filled
   - Confirm → history entry created, task status reset to `gepland`
   - Next occurrence auto-appears on re-render

**Deliverable:** History and maintenance views complete. Recurring task workflow verified.

---

### Phase 6 — Settings, error handling, polish

**Goal:** Production-ready quality. All edge cases handled.

Tasks:
1. `src/client/views/Instellingen.tsx`:
   - Inflatie percentage input + save
   - Tijdlijn horizon input + save
   - Export data button (GET /api/export)
   - Import data (file input + POST /api/import with ConfirmModal warning)
2. Error states throughout:
   - Load error: "Laden mislukt. Controleer de verbinding met de server."
   - Save error: "Opslaan mislukt. Probeer het opnieuw." (show on form)
   - Network offline: detect and show banner
   - Schema version mismatch: dedicated message (`schema_version_error`)
3. Empty states:
   - Timeline with no tasks: "Nog geen projecten. Voeg een project toe om te beginnen."
   - History empty: "Nog geen voltooide projecten of werk gelogd."
   - Maintenance with no recurring tasks: "Geen terugkerende taken gevonden."
4. Loading states: skeleton cards or spinner while fetching
5. Keyboard shortcuts:
   - `Escape` closes any open modal
   - `Escape` on project detail navigates back (if no unsaved changes)
6. Confirm unsaved changes: if edit mode has unsaved changes, warn before navigating away (native `beforeunload` + in-app ConfirmModal on route change)
7. Visual polish pass: verify Pico CSS base + custom overrides are consistent across views. Pin Pico version in `package.json`.
8. README with: how to run, how to seed data, how to back up, known limitations (last-write-wins on concurrent edits)

**Deliverable:** App is production-ready for home server deployment.

---

## 11. Notes for Each Session

At the start of every Claude Code session:

1. Re-read this spec (or the relevant phase section)
2. Check what files already exist — don't duplicate or restructure unnecessarily
3. Stay within phase scope. If you notice something outside scope that needs attention, leave a `// TODO:` comment and a note, don't fix it silently.
4. If a decision is ambiguous and getting it wrong means substantial rework, ask before implementing.

**Conventions that matter across sessions:**
- Never duplicate types — only `src/shared/types.ts`
- All Dutch strings via `i18n.ts` — no hardcoded Dutch text in components
- `CURRENT_YEAR` is always `new Date().getFullYear()` — never hardcoded
- Inflation-adjusted cost for display; raw `estimatedCost` on `Task` for storage; **both** base and adjusted snapshots on `HistoryEntry`
- Virtual occurrence IDs: `${taskId}:${year}` — task IDs must never contain `:`
- Hash-based routing only; all links use `#/...`
- Atomic writes in storage.ts — never skip this
- Recurring task status lifecycle: `T.status` represents only the current-year occurrence; reset to `gepland` on mark-done (§6.3)
