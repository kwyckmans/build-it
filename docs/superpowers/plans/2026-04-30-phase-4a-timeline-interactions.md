# Phase 4a — Timeline Interactions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the timeline interactive — drag one-off task cards between year blocks with dep validation, cycle priority via dot click, and provide a new-year drop zone below the last block.

**Architecture:** Handler-threading via props (Option A). Timeline.tsx owns all drag/priority state and handlers. YearBlock and TaskCard are stateless w.r.t. these interactions — they receive callbacks and render accordingly. `checkDepConstraint` and `nextPriority` live as module-level functions in Timeline.tsx.

**Tech Stack:** Preact + hooks, HTML5 Drag and Drop API, plain `fetch`, Pico CSS.

---

## File Map

| Action | File | Change |
|---|---|---|
| Modify | `src/shared/types.ts` | Add `TaskId`, `HistoryEntryId`, `SubtaskId`, `VirtualId` type aliases; update all ID fields |
| Modify | `src/client/utils/recurrence.ts` | Import and use `VirtualId` for `VirtualOccurrence.virtualId` |
| Replace | `src/client/components/TaskCard.tsx` | Add `draggable`, `onDragStart`, `onDragEnd`, `onPriorityClick` props; always render priority dot for non-idea cards |
| Replace | `src/client/components/YearBlock.tsx` | Add drag drop target props; always render `.task-list` div; pass new props to TaskCard |
| Replace | `src/client/views/Timeline.tsx` | Drag state, `checkDepConstraint`, `nextPriority`, all handlers, new-year zone, toast |
| Modify | `public/index.html` | CSS for drag states, toast, priority dot cursor, new-year zone |

---

## Task 1: ID type aliases

**Files:**
- Modify: `src/shared/types.ts`
- Modify: `src/client/utils/recurrence.ts`

- [ ] **Step 1: Add type aliases to `src/shared/types.ts`**

Insert these four lines immediately before `export type Status =`:

```typescript
export type TaskId = string;
export type HistoryEntryId = string;
export type SubtaskId = string;
export type VirtualId = string; // format: `${TaskId}:${year}`
```

Then update the field declarations in the same file:

In `Subtask`:
```typescript
  id: SubtaskId;
```

In `Task`:
```typescript
  id: TaskId;
  dependsOn?: TaskId[];
```

In `HistoryEntry`:
```typescript
  id: HistoryEntryId;
  taskId?: TaskId;
```

- [ ] **Step 2: Update `src/client/utils/recurrence.ts`**

Update the import line:
```typescript
import type { Task, HistoryEntry, Settings, VirtualId } from '../../shared/types';
```

Update the field in `VirtualOccurrence`:
```typescript
  virtualId: VirtualId;
```

- [ ] **Step 3: Verify TypeScript**

```bash
bunx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 4: Commit**

```bash
git add src/shared/types.ts src/client/utils/recurrence.ts
git commit -m "feat: named ID type aliases (TaskId, HistoryEntryId, SubtaskId, VirtualId)"
```

---

## Task 2: Priority dot cycling

**Files:**
- Replace: `src/client/components/TaskCard.tsx`
- Replace: `src/client/components/YearBlock.tsx`
- Modify: `src/client/views/Timeline.tsx`

Priority dot now always renders on non-idea cards (neutral grey when no priority is set). Clicking the dot cycles `undefined → kritiek → hoog → middel → laag → kritiek` with an optimistic PUT. `e.stopPropagation()` prevents the card navigation click from firing.

- [ ] **Step 1: Replace `src/client/components/TaskCard.tsx`**

```tsx
import type { Task, Settings } from '../../shared/types';
import { getStatusLabel, priorityLabel, executionLabel } from '../utils/i18n';
import { inflatieData, formatEur } from '../utils/inflation';

interface TaskCardProps {
  task: Task;
  year: number;
  effectiveStatus: string;
  allTasks: Task[];
  settings: Settings;
  navigateTo: string;
  onPriorityClick: () => void;
}

function depSuffix(status: string): string {
  if (status === 'gedaan') return ' ✓';
  if (status === 'grotendeels-klaar') return ' ≈';
  if (status === 'bezig') return ' …';
  return '';
}

export default function TaskCard({ task, year, effectiveStatus, allTasks, settings, navigateTo, onPriorityClick }: TaskCardProps) {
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
    <article
      class={cardClass}
      style={accentStyle}
      onClick={() => { window.location.hash = navigateTo; }}
    >
      {!isIdea && (
        <span
          class="priority-dot"
          style={task.priority ? `background: var(--priority-${task.priority})` : 'background: var(--pico-muted-color)'}
          title={task.priority ? priorityLabel[task.priority] : 'Geen prioriteit'}
          onClick={e => { e.stopPropagation(); onPriorityClick(); }}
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

- [ ] **Step 2: Replace `src/client/components/YearBlock.tsx`**

```tsx
import type { Task, Settings, TaskId } from '../../shared/types';
import type { TimelineItem } from '../utils/recurrence';
import { inflatieData, formatEur } from '../utils/inflation';
import { parseDuur, spanWarning } from '../utils/duration';
import { ui } from '../utils/i18n';
import TaskCard from './TaskCard';

interface YearBlockProps {
  year: number;
  items: TimelineItem[];
  allTasks: Task[];
  settings: Settings;
  currentYear: number;
  onPriorityClick: (taskId: TaskId) => void;
}

export default function YearBlock({ year, items, allTasks, settings, currentYear, onPriorityClick }: YearBlockProps) {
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
      <div class="task-list" data-year={year}>
        {items.length === 0 ? (
          <p class="no-tasks">{ui.no_tasks_this_year}</p>
        ) : (
          items.map(item => {
            const taskObj = item.kind === 'task' ? item.task : item.occurrence.task;
            const navigateTo = item.kind === 'task'
              ? `#/project/${item.task.id}`
              : `#/project/${item.occurrence.task.id}`;
            const key = item.kind === 'task' ? item.task.id : item.occurrence.virtualId;
            return (
              <TaskCard
                key={key}
                task={taskObj}
                year={year}
                effectiveStatus={item.kind === 'task' ? item.task.status : item.occurrence.status}
                allTasks={allTasks}
                settings={settings}
                navigateTo={navigateTo}
                onPriorityClick={() => onPriorityClick(taskObj.id)}
              />
            );
          })
        )}
      </div>
      <a href={`#/project/nieuw?startYear=${year}`} class="add-task-link">+ {ui.add_task}</a>
    </section>
  );
}
```

- [ ] **Step 3: Update `src/client/views/Timeline.tsx`**

Update the types import to include `Priority` and `TaskId`:

```typescript
import type { Task, HistoryEntry, Settings, Priority, TaskId } from '../../shared/types';
```

Add these two constants and one function after the existing `priorityRank` function (before `sortItems`):

```typescript
const PRIORITY_CYCLE: Priority[] = ['kritiek', 'hoog', 'middel', 'laag'];

function nextPriority(current: Priority | undefined): Priority {
  if (!current) return 'kritiek';
  return PRIORITY_CYCLE[(PRIORITY_CYCLE.indexOf(current) + 1) % PRIORITY_CYCLE.length]!;
}
```

Inside the `Timeline` component function, add `handlePriorityClick` before the `return` statement:

```typescript
  async function handlePriorityClick(taskId: TaskId) {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    const newPriority = nextPriority(task.priority);
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, priority: newPriority } : t));
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...task, priority: newPriority }),
      });
      if (!res.ok) {
        setTasks(prev => prev.map(t => t.id === taskId ? { ...t, priority: task.priority } : t));
      }
    } catch {
      setTasks(prev => prev.map(t => t.id === taskId ? { ...t, priority: task.priority } : t));
    }
  }
```

In the JSX, update each `<YearBlock>` to pass `onPriorityClick`:

```tsx
        <YearBlock
          key={year}
          year={year}
          items={buildYearItems(year, tasks, occurrences)}
          allTasks={tasks}
          settings={settings}
          currentYear={currentYear}
          onPriorityClick={taskId => void handlePriorityClick(taskId)}
        />
```

- [ ] **Step 4: Verify TypeScript**

```bash
bunx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 5: Run tests**

```bash
bun test
```

Expected: 59/59 pass.

- [ ] **Step 6: Commit**

```bash
git add src/client/components/TaskCard.tsx src/client/components/YearBlock.tsx src/client/views/Timeline.tsx
git commit -m "feat: priority dot always visible, click to cycle priority"
```

---

## Task 3: HTML5 Drag & Drop + new-year drop zone

**Files:**
- Replace: `src/client/components/TaskCard.tsx`
- Replace: `src/client/components/YearBlock.tsx`
- Replace: `src/client/views/Timeline.tsx`

One-off task cards become draggable. Virtual occurrence cards (`item.kind === 'occurrence'`) receive `draggable={false}`. Dropping on a year block runs dep validation: forward deps require `targetYear >= dep.endYear ?? dep.startYear`; reverse deps require `targetYear <= dependent.startYear`. Valid drops optimistically update `startYear` then PUT. Invalid drops flash the target block red and show a toast for 3s. The new-year zone below the last block targets `maxYear + 1`.

The `dragleave` handler uses `e.relatedTarget instanceof Node` (not a type assertion — narrowing via `instanceof`) to avoid spurious leave events when the cursor moves over child elements.

- [ ] **Step 1: Replace `src/client/components/TaskCard.tsx`**

```tsx
import type { Task, Settings } from '../../shared/types';
import { getStatusLabel, priorityLabel, executionLabel } from '../utils/i18n';
import { inflatieData, formatEur } from '../utils/inflation';

interface TaskCardProps {
  task: Task;
  year: number;
  effectiveStatus: string;
  allTasks: Task[];
  settings: Settings;
  navigateTo: string;
  draggable: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onPriorityClick: () => void;
}

function depSuffix(status: string): string {
  if (status === 'gedaan') return ' ✓';
  if (status === 'grotendeels-klaar') return ' ≈';
  if (status === 'bezig') return ' …';
  return '';
}

export default function TaskCard({ task, year, effectiveStatus, allTasks, settings, navigateTo, draggable, onDragStart, onDragEnd, onPriorityClick }: TaskCardProps) {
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
    <article
      class={cardClass}
      style={accentStyle}
      draggable={draggable}
      onDragStart={e => { e.dataTransfer?.setData('text/plain', task.id); onDragStart(); }}
      onDragEnd={onDragEnd}
      onClick={() => { window.location.hash = navigateTo; }}
    >
      {!isIdea && (
        <span
          class="priority-dot"
          style={task.priority ? `background: var(--priority-${task.priority})` : 'background: var(--pico-muted-color)'}
          title={task.priority ? priorityLabel[task.priority] : 'Geen prioriteit'}
          onClick={e => { e.stopPropagation(); onPriorityClick(); }}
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

- [ ] **Step 2: Replace `src/client/components/YearBlock.tsx`**

```tsx
import type { Task, Settings, TaskId } from '../../shared/types';
import type { TimelineItem } from '../utils/recurrence';
import { inflatieData, formatEur } from '../utils/inflation';
import { parseDuur, spanWarning } from '../utils/duration';
import { ui } from '../utils/i18n';
import TaskCard from './TaskCard';

interface YearBlockProps {
  year: number;
  items: TimelineItem[];
  allTasks: Task[];
  settings: Settings;
  currentYear: number;
  isDragOver: boolean;
  isInvalid: boolean;
  onDragOver: () => void;
  onDragLeave: () => void;
  onDrop: () => void;
  onCardDragStart: (taskId: TaskId) => void;
  onCardDragEnd: () => void;
  onPriorityClick: (taskId: TaskId) => void;
}

export default function YearBlock({
  year, items, allTasks, settings, currentYear,
  isDragOver, isInvalid,
  onDragOver, onDragLeave, onDrop,
  onCardDragStart, onCardDragEnd, onPriorityClick,
}: YearBlockProps) {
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

  const sectionClass = ['year-block', isInvalid ? 'year-block--drag-invalid' : ''].filter(Boolean).join(' ');
  const listClass = ['task-list', isDragOver ? 'task-list--drag-over' : ''].filter(Boolean).join(' ');

  return (
    <section class={sectionClass}>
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
      <div
        class={listClass}
        data-year={year}
        onDragOver={e => { e.preventDefault(); onDragOver(); }}
        onDragLeave={e => {
          if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) {
            onDragLeave();
          }
        }}
        onDrop={e => { e.preventDefault(); onDrop(); }}
      >
        {items.length === 0 ? (
          <p class="no-tasks">{ui.no_tasks_this_year}</p>
        ) : (
          items.map(item => {
            const taskObj = item.kind === 'task' ? item.task : item.occurrence.task;
            const isOccurrence = item.kind === 'occurrence';
            const navigateTo = item.kind === 'task'
              ? `#/project/${item.task.id}`
              : `#/project/${item.occurrence.task.id}`;
            const key = item.kind === 'task' ? item.task.id : item.occurrence.virtualId;
            return (
              <TaskCard
                key={key}
                task={taskObj}
                year={year}
                effectiveStatus={item.kind === 'task' ? item.task.status : item.occurrence.status}
                allTasks={allTasks}
                settings={settings}
                navigateTo={navigateTo}
                draggable={!isOccurrence}
                onDragStart={() => onCardDragStart(taskObj.id)}
                onDragEnd={onCardDragEnd}
                onPriorityClick={() => onPriorityClick(taskObj.id)}
              />
            );
          })
        )}
      </div>
      <a href={`#/project/nieuw?startYear=${year}`} class="add-task-link">+ {ui.add_task}</a>
    </section>
  );
}
```

- [ ] **Step 3: Replace `src/client/views/Timeline.tsx`**

```tsx
import { useState, useEffect } from 'preact/hooks';
import type { Task, HistoryEntry, Settings, Priority, TaskId } from '../../shared/types';
import type { VirtualOccurrence, TimelineItem } from '../utils/recurrence';
import { expandRecurring } from '../utils/recurrence';
import { ui } from '../utils/i18n';
import YearBlock from '../components/YearBlock';

const PRIORITY_ORDER = ['kritiek', 'hoog', 'middel', 'laag'] as const;
const PRIORITY_CYCLE: Priority[] = ['kritiek', 'hoog', 'middel', 'laag'];

function priorityRank(task: Task): number {
  if (!task.priority) return PRIORITY_ORDER.length;
  const idx = PRIORITY_ORDER.indexOf(task.priority);
  return idx === -1 ? PRIORITY_ORDER.length : idx;
}

function nextPriority(current: Priority | undefined): Priority {
  if (!current) return 'kritiek';
  return PRIORITY_CYCLE[(PRIORITY_CYCLE.indexOf(current) + 1) % PRIORITY_CYCLE.length]!;
}

// Returns a Dutch violation message if moving task to targetYear breaks a dep constraint, null otherwise.
// Forward check: targetYear must be >= dep.endYear ?? dep.startYear (dep must finish first).
// Reverse check: targetYear must be <= dependent.startYear (dependent starts after this task).
// Note: spec §6.5 uses dependent.endYear ?? dependent.startYear for the reverse bound, but
// logically the constraint is that the dep finishes before the dependent *starts*, so startYear is used.
function checkDepConstraint(task: Task, targetYear: number, allTasks: Task[]): string | null {
  for (const depId of task.dependsOn ?? []) {
    const dep = allTasks.find(t => t.id === depId);
    if (!dep) continue;
    const depEnd = dep.endYear ?? dep.startYear;
    if (targetYear < depEnd) {
      return `'${task.title}' moet na '${dep.title}' komen (klaar in ${depEnd}).`;
    }
  }
  for (const dep of allTasks) {
    if (dep.dependsOn?.includes(task.id)) {
      if (targetYear > dep.startYear) {
        return `'${dep.title}' hangt af van dit project en start in ${dep.startYear}.`;
      }
    }
  }
  return null;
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

function buildYearItems(year: number, tasks: Task[], occurrences: VirtualOccurrence[]): TimelineItem[] {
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

export default function Timeline() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draggingTaskId, setDraggingTaskId] = useState<TaskId | null>(null);
  const [dragOverYear, setDragOverYear] = useState<number | null>(null);
  const [dragInvalidYear, setDragInvalidYear] = useState<number | null>(null);
  const [newYearDragOver, setNewYearDragOver] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch('/api/tasks').then(r => r.ok ? r.json() as Promise<Task[]> : Promise.reject(new Error(r.statusText))),
      fetch('/api/history').then(r => r.ok ? r.json() as Promise<HistoryEntry[]> : Promise.reject(new Error(r.statusText))),
      fetch('/api/settings').then(r => r.ok ? r.json() as Promise<Settings> : Promise.reject(new Error(r.statusText))),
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
  const maxYear = Math.max(currentYear + settings.tijdlijnHorizon, ...oneOffYears, ...occurrenceYears, currentYear);

  const years: number[] = [];
  for (let y = currentYear; y <= maxYear; y++) years.push(y);

  function handleDragStart(taskId: TaskId) {
    setDraggingTaskId(taskId);
  }

  function handleDragEnd() {
    setDraggingTaskId(null);
    setDragOverYear(null);
  }

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => setToast(null), 3000);
  }

  async function handleDrop(year: number) {
    if (!draggingTaskId) return;
    const taskId = draggingTaskId; // capture before handleDragEnd clears it
    const task = tasks.find(t => t.id === taskId);
    if (!task) { handleDragEnd(); return; }
    if (year === task.startYear) { handleDragEnd(); return; }

    const violation = checkDepConstraint(task, year, tasks);
    if (violation) {
      setDragInvalidYear(year);
      setTimeout(() => setDragInvalidYear(null), 700);
      showToast(violation);
      handleDragEnd();
      return;
    }

    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, startYear: year } : t));
    handleDragEnd();

    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...task, startYear: year }),
      });
      if (!res.ok) {
        setTasks(prev => prev.map(t => t.id === taskId ? { ...t, startYear: task.startYear } : t));
        showToast(ui.save_error);
      }
    } catch {
      setTasks(prev => prev.map(t => t.id === taskId ? { ...t, startYear: task.startYear } : t));
      showToast(ui.save_error);
    }
  }

  async function handlePriorityClick(taskId: TaskId) {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    const newPriority = nextPriority(task.priority);
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, priority: newPriority } : t));
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...task, priority: newPriority }),
      });
      if (!res.ok) {
        setTasks(prev => prev.map(t => t.id === taskId ? { ...t, priority: task.priority } : t));
      }
    } catch {
      setTasks(prev => prev.map(t => t.id === taskId ? { ...t, priority: task.priority } : t));
    }
  }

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
          isDragOver={dragOverYear === year}
          isInvalid={dragInvalidYear === year}
          onDragOver={() => setDragOverYear(year)}
          onDragLeave={() => setDragOverYear(null)}
          onDrop={() => void handleDrop(year)}
          onCardDragStart={handleDragStart}
          onCardDragEnd={handleDragEnd}
          onPriorityClick={taskId => void handlePriorityClick(taskId)}
        />
      ))}
      <div
        class={`new-year-dropzone${newYearDragOver ? ' new-year-dropzone--drag-over' : ''}`}
        onDragOver={e => { e.preventDefault(); setNewYearDragOver(true); }}
        onDragLeave={e => {
          if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) {
            setNewYearDragOver(false);
          }
        }}
        onDrop={e => { e.preventDefault(); setNewYearDragOver(false); void handleDrop(maxYear + 1); }}
      >
        Versleep hier voor {maxYear + 1}
      </div>
      {toast && <div class="drag-toast" role="alert">{toast}</div>}
    </div>
  );
}
```

- [ ] **Step 4: Verify TypeScript**

```bash
bunx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 5: Run tests**

```bash
bun test
```

Expected: 59/59 pass.

- [ ] **Step 6: Commit**

```bash
git add src/client/components/TaskCard.tsx src/client/components/YearBlock.tsx src/client/views/Timeline.tsx
git commit -m "feat: drag cards between years, dep validation, new-year drop zone"
```

---

## Task 4: CSS additions

**Files:**
- Modify: `public/index.html`

- [ ] **Step 1: Append new CSS rules before `</style>` in `public/index.html`**

Insert immediately before the closing `</style>` tag:

```css
      /* Priority dot — pointer cursor on all non-idea cards */
      .priority-dot { cursor: pointer; }

      /* Drag & drop — valid drop target */
      .task-list--drag-over {
        outline: 2px solid var(--pico-primary);
        background: color-mix(in srgb, var(--pico-primary) 8%, transparent);
        border-radius: var(--pico-border-radius);
        min-height: 4rem;
      }

      /* Drag & drop — invalid drop target flash */
      @keyframes drag-invalid {
        0%   { outline: 2px solid var(--priority-kritiek); }
        100% { outline: none; }
      }
      .year-block--drag-invalid { animation: drag-invalid 0.6s ease-out forwards; }

      /* New-year drop zone */
      .new-year-dropzone {
        margin-top: 1rem;
        padding: 1.25rem;
        border: 2px dashed var(--pico-muted-border-color);
        border-radius: var(--pico-border-radius);
        text-align: center;
        color: var(--pico-muted-color);
        font-size: 0.9em;
        transition: border-color 0.15s, background 0.15s, color 0.15s;
      }
      .new-year-dropzone--drag-over {
        border-color: var(--pico-primary);
        background: color-mix(in srgb, var(--pico-primary) 8%, transparent);
        color: var(--pico-primary);
      }

      /* Drag toast */
      .drag-toast {
        position: fixed;
        bottom: 1.5rem;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(0, 0, 0, 0.85);
        color: #fff;
        padding: 0.6rem 1.25rem;
        border-radius: 2rem;
        font-size: 0.9em;
        z-index: 100;
        pointer-events: none;
        max-width: 90vw;
        text-align: center;
      }
```

- [ ] **Step 2: Verify TypeScript**

```bash
bunx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 3: Run tests**

```bash
bun test
```

Expected: 59/59 pass.

- [ ] **Step 4: Commit**

```bash
git add public/index.html
git commit -m "feat: CSS for drag drop targets, priority dot cursor, new-year zone, toast"
```

---

## Spec Coverage Checklist

| Spec §10 Phase 4a requirement | Task |
|---|---|
| Named ID type aliases | Task 1 |
| `dragstart` stores `taskId` in `dataTransfer` | Task 3 (TaskCard) |
| `dragover` / `dragleave` / `drop` on `.task-list[data-year]` | Task 3 (YearBlock) |
| Dep constraint validation per §6.5 (`checkDepConstraint`) | Task 3 (Timeline) |
| PUT `/api/tasks/:id` with new `startYear` on valid drop | Task 3 (`handleDrop`) |
| Optimistic update + server-error revert | Task 3 (`handleDrop`) |
| Virtual occurrence cards — `draggable={false}` | Task 3 (YearBlock) |
| Valid drop target: green highlight | Task 4 (`.task-list--drag-over`) |
| Invalid drop: red flash on target block | Task 3 (`dragInvalidYear` state) + Task 4 (`@keyframes drag-invalid`) |
| Invalid drop: toast with offending dep name and year | Task 3 (`checkDepConstraint` message + `showToast`) |
| New-year drop zone always visible below last block | Task 3 (Timeline JSX) |
| Drop to new-year zone moves task to `maxYear + 1` | Task 3 (`handleDrop(maxYear + 1)`) |
| Priority dot renders for all non-idea cards | Task 2 (TaskCard) |
| Priority cycles `undefined → kritiek → hoog → middel → laag → kritiek` | Task 2 (`nextPriority`) |
| Priority PUT on each click, optimistic update + revert | Task 2 (`handlePriorityClick`) |
