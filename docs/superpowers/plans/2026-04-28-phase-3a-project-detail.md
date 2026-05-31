# Phase 3a — Project Detail Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tasks can be viewed, created, edited (core fields), and deleted; card clicks on the timeline navigate to the detail page.

**Architecture:** Extend the hash router in `app.tsx` to handle `/project/:id` and `/project/nieuw` routes. `ProjectDetail` is a single component that handles both read and edit mode. A reusable `ConfirmModal` is introduced for delete confirmation. TaskCard becomes clickable; YearBlock gains a "Taak toevoegen" link per year.

**Tech Stack:** Preact, Bun HTTP server (existing), plain `fetch`, Pico CSS `<dialog>` for modal.

---

## File Map

| Action | Path | Responsibility |
|---|---|---|
| Modify | `src/client/utils/recurrence.ts` | Add exported `TimelineItem` type (move from Timeline.tsx) |
| Modify | `src/client/utils/i18n.ts` | Add `save_error` to `ui` |
| Modify | `src/client/views/Timeline.tsx` | Rename exported fn to `Timeline`; remove `TimelineItem` export; import it from recurrence.ts |
| Modify | `src/client/components/YearBlock.tsx` | Import `TimelineItem` from recurrence.ts; add "Taak toevoegen" link; pass `navigateTo` to TaskCard |
| Modify | `src/client/components/TaskCard.tsx` | Add `navigateTo: string` prop; make card clickable |
| Modify | `src/client/app.tsx` | Replace string Route with structured union; parse project routes; render ProjectDetail |
| Modify | `public/index.html` | Add CSS for detail page, modal, danger button, clickable card, add-task link |
| Create | `src/client/components/ConfirmModal.tsx` | Reusable `<dialog>`-based confirmation modal |
| Create | `src/client/views/ProjectDetail.tsx` | Full detail page: fetch, read mode, edit/create form, delete |

---

## Task 1: Housekeeping — move TimelineItem, rename Timeline fn, add save_error

**Files:**
- Modify: `src/client/utils/recurrence.ts`
- Modify: `src/client/views/Timeline.tsx`
- Modify: `src/client/components/YearBlock.tsx`
- Modify: `src/client/utils/i18n.ts`

No tests — pure refactor, verified by `bunx tsc --noEmit`.

- [ ] **Step 1: Add `TimelineItem` to recurrence.ts**

Append to the end of `src/client/utils/recurrence.ts` (after the `expandRecurring` function):

```typescript
export type TimelineItem =
  | { kind: 'task'; task: Task }
  | { kind: 'occurrence'; occurrence: VirtualOccurrence };
```

- [ ] **Step 2: Update Timeline.tsx — remove `TimelineItem` export, import from recurrence.ts, rename fn**

Replace the full content of `src/client/views/Timeline.tsx`:

```tsx
import { useState, useEffect } from 'preact/hooks';
import type { Task, HistoryEntry, Settings } from '../../shared/types';
import type { VirtualOccurrence, TimelineItem } from '../utils/recurrence';
import { expandRecurring } from '../utils/recurrence';
import { ui } from '../utils/i18n';
import YearBlock from '../components/YearBlock';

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

export default function Timeline() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

- [ ] **Step 3: Update YearBlock.tsx — import TimelineItem from recurrence.ts**

Change line 2 of `src/client/components/YearBlock.tsx`:

```typescript
import type { TimelineItem } from '../utils/recurrence';
```

(Remove the old `import type { TimelineItem } from '../views/Timeline';` line.)

- [ ] **Step 4: Add `save_error` to i18n.ts**

In `src/client/utils/i18n.ts`, add `save_error` to the `ui` object (after `load_error`):

```typescript
  load_error: 'Laden mislukt. Controleer de verbinding met de server.',
  save_error: 'Er is iets misgegaan bij het opslaan. Probeer het opnieuw.',
  schema_version_error: 'Dataversie komt niet overeen. Maak een back-up en werk de app bij.',
```

- [ ] **Step 5: Update app.tsx to import Timeline (renamed from Tijdlijn)**

In `src/client/app.tsx`, change line 2:

```typescript
import Timeline from './views/Timeline';
```

And in the JSX, replace `<Tijdlijn />` with `<Timeline />`.

- [ ] **Step 6: Verify TypeScript clean**

```bash
bunx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 7: Commit**

```bash
git add src/client/utils/recurrence.ts src/client/utils/i18n.ts src/client/views/Timeline.tsx src/client/components/YearBlock.tsx src/client/app.tsx
git commit -m "refactor: move TimelineItem to recurrence.ts; rename Timeline fn; add save_error"
```

---

## Task 2: ConfirmModal.tsx

**Files:**
- Create: `src/client/components/ConfirmModal.tsx`

- [ ] **Step 1: Create src/client/components/ConfirmModal.tsx**

```tsx
import { useEffect, useRef } from 'preact/hooks';
import { ui } from '../utils/i18n';

interface ConfirmModalProps {
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmModal({ message, onConfirm, onCancel }: ConfirmModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.showModal();
    const handleClose = () => onCancel();
    el.addEventListener('close', handleClose);
    return () => {
      el.removeEventListener('close', handleClose);
      if (el.open) el.close();
    };
  }, []);

  return (
    <dialog ref={ref}>
      <article>
        <p>{message}</p>
        <footer>
          <button class="secondary" onClick={onCancel}>{ui.cancel}</button>
          <button class="danger" onClick={onConfirm}>Bevestigen</button>
        </footer>
      </article>
    </dialog>
  );
}
```

- [ ] **Step 2: Verify TypeScript**

```bash
bunx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 3: Commit**

```bash
git add src/client/components/ConfirmModal.tsx
git commit -m "feat: ConfirmModal component using native <dialog>"
```

---

## Task 3: Router upgrade in app.tsx

**Files:**
- Modify: `src/client/app.tsx`

Replace the full content:

- [ ] **Step 1: Replace app.tsx**

```tsx
import { useState, useEffect } from 'preact/hooks';
import Timeline from './views/Timeline';
import ProjectDetail from './views/ProjectDetail';

type Route =
  | { kind: 'timeline' }
  | { kind: 'project'; id: string }
  | { kind: 'new-project'; startYear?: number }
  | { kind: 'history' }
  | { kind: 'maintenance' }
  | { kind: 'settings' };

function parseRoute(hash: string): Route {
  const full = hash.replace(/^#\/?/, '');
  const [path = '', query = ''] = full.split('?') as [string, string];
  const params = new URLSearchParams(query);

  if (path === 'project/nieuw') {
    const sy = params.get('startYear');
    return { kind: 'new-project', startYear: sy ? parseInt(sy, 10) : undefined };
  }

  const projectMatch = path.match(/^project\/([^/]+)/);
  if (projectMatch) {
    return { kind: 'project', id: projectMatch[1]! };
  }

  if (path.startsWith('geschiedenis')) return { kind: 'history' };
  if (path.startsWith('onderhoud')) return { kind: 'maintenance' };
  if (path.startsWith('instellingen')) return { kind: 'settings' };
  return { kind: 'timeline' };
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
        {route.kind === 'timeline' && <Timeline />}
        {route.kind === 'project' && <ProjectDetail id={route.id} />}
        {route.kind === 'new-project' && <ProjectDetail id={null} startYear={route.startYear} />}
        {route.kind === 'history' && <p>Geschiedenis — wordt aangebracht.</p>}
        {route.kind === 'maintenance' && <p>Onderhoud — wordt aangebracht.</p>}
        {route.kind === 'settings' && <p>Instellingen — wordt aangebracht.</p>}
      </main>
    </div>
  );
}
```

Note: `ProjectDetail` will not exist yet, so `bunx tsc --noEmit` will report a "cannot find module" error for it — that is expected.

- [ ] **Step 2: Verify only the expected error**

```bash
bunx tsc --noEmit 2>&1 | grep error
```

Expected: only `Cannot find module './views/ProjectDetail'`. No other errors.

- [ ] **Step 3: Commit**

```bash
git add src/client/app.tsx
git commit -m "feat: router handles project/:id and project/nieuw routes"
```

---

## Task 4: ProjectDetail.tsx

**Files:**
- Create: `src/client/views/ProjectDetail.tsx`

This is the largest component. Read mode shows the task header + description + delete button. Edit mode shows the full form. New-task mode starts in edit mode and POSTs on save.

- [ ] **Step 1: Create src/client/views/ProjectDetail.tsx**

```tsx
import { useState, useEffect } from 'preact/hooks';
import type { Task, Settings, Status, Priority, Execution } from '../../shared/types';
import { statusLabel, priorityLabel, executionLabel, CATEGORY_SUGGESTIONS, getStatusLabel, ui } from '../utils/i18n';
import { inflatieData, formatEur } from '../utils/inflation';
import ConfirmModal from '../components/ConfirmModal';

interface ProjectDetailProps {
  id: string | null;   // null = new task
  startYear?: number;  // pre-fill startYear for new task
}

const RECURRING_STATUSES: Status[] = ['gepland', 'bezig'];
const ALL_STATUSES: Status[] = ['gepland', 'bezig', 'grotendeels-klaar', 'gedaan', 'overgeslagen', 'idee'];

function emptyForm(startYear?: number): Partial<Task> {
  return {
    title: '',
    startYear: startYear ?? new Date().getFullYear(),
    recurrence: { kind: 'eenmalig' },
    currency: 'EUR',
    status: 'gepland',
  };
}

export default function ProjectDetail({ id, startYear }: ProjectDetailProps) {
  const isNew = id === null;
  const [task, setTask] = useState<Task | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(!isNew);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(isNew);
  const [form, setForm] = useState<Partial<Task>>(() => emptyForm(startYear));
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  useEffect(() => {
    if (isNew) return;
    Promise.all([
      fetch(`/api/tasks/${id}`).then(r =>
        r.ok ? r.json() as Promise<Task> : Promise.reject(new Error(r.statusText))
      ),
      fetch('/api/settings').then(r =>
        r.ok ? r.json() as Promise<Settings> : Promise.reject(new Error(r.statusText))
      ),
    ])
      .then(([t, s]) => { setTask(t); setForm(t); setSettings(s); })
      .catch(() => setError(ui.load_error))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <p aria-busy="true">Laden…</p>;
  if (error) return <p>{error}</p>;

  const isRecurring = form.recurrence?.kind === 'terugkerend';

  function patch(p: Partial<Task>) {
    setForm(prev => ({ ...prev, ...p }));
  }

  function cancelEdit() {
    if (isNew) {
      window.location.hash = '#/tijdlijn';
    } else {
      setForm(task!);
      setSaveError(null);
      setEditing(false);
    }
  }

  async function handleSave() {
    setSaveError(null);
    if (!form.title?.trim()) { setSaveError('Titel is verplicht.'); return; }
    if (form.endYear !== undefined && form.startYear !== undefined && form.endYear < form.startYear) {
      setSaveError('Eindjaar moet groter of gelijk zijn aan startjaar.');
      return;
    }

    const body = {
      ...(isNew ? {} : { id }),
      title: form.title.trim(),
      description: form.description || undefined,
      category: form.category || undefined,
      startYear: form.startYear ?? new Date().getFullYear(),
      endYear: form.endYear,
      recurrence: form.recurrence ?? { kind: 'eenmalig' },
      estimatedCost: form.estimatedCost,
      currency: 'EUR',
      status: form.status ?? 'gepland',
      priority: form.priority,
      execution: form.execution,
      estimatedDuration: form.estimatedDuration || undefined,
    };

    const res = await fetch(isNew ? '/api/tasks' : `/api/tasks/${id}`, {
      method: isNew ? 'POST' : 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({})) as { error?: string };
      setSaveError(err.error ?? ui.save_error);
      return;
    }

    const saved = await res.json() as Task;
    if (isNew) {
      window.location.hash = `#/project/${saved.id}`;
    } else {
      setTask(saved);
      setEditing(false);
    }
  }

  async function handleDelete() {
    const res = await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
    if (!res.ok) { setSaveError(ui.save_error); return; }
    window.location.hash = '#/tijdlijn';
  }

  // Edit / create form
  if (editing) {
    return (
      <div class="project-detail">
        <nav class="detail-nav">
          <a href="#/tijdlijn">{ui.back_to_timeline}</a>
          <strong>{isNew ? 'Nieuw project' : task?.title}</strong>
        </nav>
        {saveError && <p class="save-error">{saveError}</p>}
        <form onSubmit={e => { e.preventDefault(); void handleSave(); }}>
          <label>
            Titel *
            <input
              type="text"
              required
              value={form.title ?? ''}
              onInput={e => patch({ title: (e.target as HTMLInputElement).value })}
            />
          </label>
          <label>
            Omschrijving
            <textarea
              rows={4}
              value={form.description ?? ''}
              onInput={e => patch({ description: (e.target as HTMLTextAreaElement).value || undefined })}
            />
          </label>
          <label>
            Categorie
            <input
              type="text"
              list="category-suggestions"
              value={form.category ?? ''}
              onInput={e => patch({ category: (e.target as HTMLInputElement).value || undefined })}
            />
            <datalist id="category-suggestions">
              {CATEGORY_SUGGESTIONS.map(c => <option key={c} value={c} />)}
            </datalist>
          </label>
          <div class="form-row">
            <label>
              Startjaar *
              <input
                type="number"
                required
                min="2020"
                max="2050"
                value={form.startYear ?? new Date().getFullYear()}
                onInput={e => patch({ startYear: parseInt((e.target as HTMLInputElement).value, 10) || undefined })}
              />
            </label>
            <label>
              Eindjaar
              <input
                type="number"
                min={form.startYear ?? 2020}
                max="2050"
                value={form.endYear ?? ''}
                onInput={e => {
                  const v = (e.target as HTMLInputElement).value;
                  patch({ endYear: v ? parseInt(v, 10) : undefined });
                }}
              />
            </label>
          </div>
          <label>
            Status
            <select
              value={form.status ?? 'gepland'}
              onChange={e => patch({ status: (e.target as HTMLSelectElement).value as Status })}
            >
              {(isRecurring ? RECURRING_STATUSES : ALL_STATUSES).map(s => (
                <option key={s} value={s}>{statusLabel[s]}</option>
              ))}
            </select>
          </label>
          <label>
            Prioriteit
            <select
              value={form.priority ?? ''}
              onChange={e => {
                const v = (e.target as HTMLSelectElement).value;
                patch({ priority: v ? v as Priority : undefined });
              }}
            >
              <option value="">— geen —</option>
              {(['kritiek', 'hoog', 'middel', 'laag'] as Priority[]).map(p => (
                <option key={p} value={p}>{priorityLabel[p]}</option>
              ))}
            </select>
          </label>
          <label>
            Uitvoering
            <select
              value={form.execution ?? ''}
              onChange={e => {
                const v = (e.target as HTMLSelectElement).value;
                patch({ execution: v ? v as Execution : undefined });
              }}
            >
              <option value="">— geen —</option>
              {(['zelf', 'aannemer', 'gemengd'] as Execution[]).map(x => (
                <option key={x} value={x}>{executionLabel[x]}</option>
              ))}
            </select>
          </label>
          <label>
            Geschatte duur
            <input
              type="text"
              placeholder="bijv. 2–3 weken, 1 maand"
              value={form.estimatedDuration ?? ''}
              onInput={e => patch({ estimatedDuration: (e.target as HTMLInputElement).value || undefined })}
            />
          </label>
          <label>
            Geschatte kosten (€)
            <input
              type="number"
              min="0"
              step="100"
              value={form.estimatedCost ?? ''}
              onInput={e => {
                const v = (e.target as HTMLInputElement).value;
                patch({ estimatedCost: v ? parseFloat(v) : undefined });
              }}
            />
          </label>
          <fieldset>
            <legend>Herhaling</legend>
            <label>
              <input
                type="radio"
                name="recurrence"
                checked={!isRecurring}
                onChange={() => patch({ recurrence: { kind: 'eenmalig' } })}
              />
              {' '}Eenmalig
            </label>
            {' '}
            <label>
              <input
                type="radio"
                name="recurrence"
                checked={isRecurring}
                onChange={() => patch({ recurrence: { kind: 'terugkerend', intervalJaar: 1 } })}
              />
              {' '}Terugkerend
            </label>
            {isRecurring && (
              <label class="recurrence-interval">
                Interval (jaren):
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={form.recurrence?.kind === 'terugkerend' ? form.recurrence.intervalJaar : 1}
                  onInput={e => patch({ recurrence: { kind: 'terugkerend', intervalJaar: parseInt((e.target as HTMLInputElement).value, 10) || 1 } })}
                />
              </label>
            )}
          </fieldset>
          <div class="form-actions">
            <button type="submit">{ui.save}</button>
            <button type="button" class="secondary" onClick={cancelEdit}>{ui.cancel}</button>
          </div>
        </form>
      </div>
    );
  }

  // Read mode (existing task only — isNew always starts in edit mode)
  const t = task!;
  const displayYear = t.startYear;
  const infl = settings ? inflatieData(displayYear, settings) : null;

  return (
    <div class="project-detail">
      <nav class="detail-nav">
        <a href="#/tijdlijn">{ui.back_to_timeline}</a>
        <button class="outline" onClick={() => { setEditing(true); setSaveError(null); }}>{ui.edit}</button>
      </nav>
      <header class="detail-header">
        <div class="detail-badges">
          <span class={`status-badge status-badge--${t.status}`}>{getStatusLabel(t.status)}</span>
          {t.priority && (
            <span class={`priority-tag priority-tag--${t.priority}`} style={`color: var(--priority-${t.priority})`}>
              {priorityLabel[t.priority]}
            </span>
          )}
          {t.execution && <span class="execution-tag">{executionLabel[t.execution]}</span>}
        </div>
        <h1 class="detail-title">{t.title}</h1>
        <p class="detail-meta">
          <span>{t.startYear}{t.endYear && t.endYear !== t.startYear ? ` – ${t.endYear}` : ''}</span>
          {t.estimatedCost !== undefined && infl && (
            <span>
              {' · Geschat: '}
              {infl.pct > 0
                ? `${formatEur(infl.gecorrigeerd(t.estimatedCost))} (+${infl.pct}% inflatie)`
                : formatEur(t.estimatedCost)}
            </span>
          )}
          {t.estimatedDuration && <span>{` · ${t.estimatedDuration}`}</span>}
        </p>
      </header>
      {t.description ? (
        <section class="detail-section">
          <h3>Omschrijving</h3>
          <p class="detail-description">{t.description}</p>
        </section>
      ) : (
        <p class="detail-empty">{ui.no_description}</p>
      )}
      {saveError && <p class="save-error">{saveError}</p>}
      <div class="detail-footer">
        <button class="danger outline" onClick={() => setShowDeleteConfirm(true)}>{ui.delete}</button>
      </div>
      {showDeleteConfirm && (
        <ConfirmModal
          message={ui.confirm_delete}
          onConfirm={() => void handleDelete()}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript — zero errors**

```bash
bunx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 3: Commit**

```bash
git add src/client/views/ProjectDetail.tsx
git commit -m "feat: ProjectDetail — read mode, edit form, create, delete"
```

---

## Task 5: Navigation wiring — TaskCard click + YearBlock button

**Files:**
- Modify: `src/client/components/TaskCard.tsx`
- Modify: `src/client/components/YearBlock.tsx`

TaskCard gains a `navigateTo: string` prop; the article becomes clickable. YearBlock computes the correct href for each item and adds a "Taak toevoegen" link.

- [ ] **Step 1: Update TaskCard.tsx**

Replace the full content of `src/client/components/TaskCard.tsx`:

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
}

function depSuffix(status: string): string {
  if (status === 'gedaan') return ' ✓';
  if (status === 'grotendeels-klaar') return ' ≈';
  if (status === 'bezig') return ' …';
  return '';
}

export default function TaskCard({ task, year, effectiveStatus, allTasks, settings, navigateTo }: TaskCardProps) {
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

- [ ] **Step 2: Update YearBlock.tsx — pass navigateTo, add "Taak toevoegen" link**

Replace the full content of `src/client/components/YearBlock.tsx`:

```tsx
import type { Task, Settings } from '../../shared/types';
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
            const navigateTo = item.kind === 'task'
              ? `#/project/${item.task.id}`
              : `#/project/${item.occurrence.task.id}`;
            const key = item.kind === 'task' ? item.task.id : item.occurrence.virtualId;
            return (
              <TaskCard
                key={key}
                task={item.kind === 'task' ? item.task : item.occurrence.task}
                year={year}
                effectiveStatus={item.kind === 'task' ? item.task.status : item.occurrence.status}
                allTasks={allTasks}
                settings={settings}
                navigateTo={navigateTo}
              />
            );
          })}
        </div>
      )}
      <a href={`#/project/nieuw?startYear=${year}`} class="add-task-link">+ {ui.add_task}</a>
    </section>
  );
}
```

- [ ] **Step 3: Verify TypeScript — zero errors**

```bash
bunx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 4: Run tests**

```bash
bun test
```

Expected: 59/59 pass.

- [ ] **Step 5: Commit**

```bash
git add src/client/components/TaskCard.tsx src/client/components/YearBlock.tsx
git commit -m "feat: card click navigation and add-task link per year"
```

---

## Task 6: CSS additions

**Files:**
- Modify: `public/index.html`

Add styles for the detail page, modal, danger button, clickable card cursor, and add-task link. These go inside the existing `<style>` block in `public/index.html`. Append them before the closing `</style>` tag.

- [ ] **Step 1: Append CSS to the existing style block in public/index.html**

Add these rules before `</style>`:

```css
      /* Clickable cards */
      .task-card { cursor: pointer; }
      .task-card:hover { border-color: var(--pico-primary); }

      /* Add-task link per year */
      .add-task-link {
        display: inline-block;
        margin-top: 0.5rem;
        font-size: 0.85em;
        opacity: 0.6;
        text-decoration: none;
      }
      .add-task-link:hover { opacity: 1; }

      /* Danger button */
      button.danger, [type="submit"].danger {
        background: var(--priority-kritiek);
        border-color: var(--priority-kritiek);
        color: #fff;
      }
      button.danger.outline {
        background: transparent;
        color: var(--priority-kritiek);
      }

      /* Project detail page */
      .project-detail { max-width: 720px; }

      .detail-nav {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 1.5rem;
      }

      .detail-header { margin-bottom: 1.5rem; }

      .detail-badges {
        display: flex;
        gap: 0.5rem;
        margin-bottom: 0.5rem;
        flex-wrap: wrap;
      }

      .priority-tag {
        font-size: 0.8em;
        font-weight: bold;
        padding: 0.15em 0.5em;
        border-radius: 3px;
        background: transparent;
      }

      .execution-tag {
        font-size: 0.8em;
        padding: 0.15em 0.5em;
        border-radius: 3px;
        background: var(--pico-code-background-color, #f0f0f0);
      }

      .detail-title { margin: 0 0 0.35rem; font-size: 1.75rem; }

      .detail-meta {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        font-size: 0.9em;
        opacity: 0.8;
        margin: 0;
      }

      .detail-section { margin-top: 1.5rem; }
      .detail-section h3 { margin-bottom: 0.5rem; font-size: 1rem; text-transform: uppercase; letter-spacing: 0.05em; opacity: 0.6; }

      .detail-description { white-space: pre-wrap; margin: 0; }

      .detail-empty { opacity: 0.5; font-style: italic; margin-top: 1.5rem; }

      .detail-footer { margin-top: 2rem; padding-top: 1rem; border-top: 1px solid var(--pico-muted-border-color); }

      .save-error { color: var(--priority-kritiek); font-size: 0.9em; }

      /* Edit form */
      .form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
      .form-actions { display: flex; gap: 0.5rem; margin-top: 1rem; }
      .recurrence-interval { display: inline-flex; align-items: center; gap: 0.5rem; margin-left: 1.5rem; }
      .recurrence-interval input { width: 5rem; }
```

- [ ] **Step 2: Build the bundle and do a quick visual check**

```bash
bun build src/client/index.tsx --outdir public/assets --target browser
```

Then start the server and verify:
```bash
bun run src/server/index.ts &
```

Open `http://localhost:3000` in a browser. Check:
- [ ] Cards are clickable (cursor changes on hover, clicking navigates to `/#/project/:id`)
- [ ] `/#/project/nieuw` shows the empty edit form
- [ ] `/#/project/nieuw?startYear=2027` pre-fills startYear as 2027
- [ ] Each year block shows a `+ Taak toevoegen` link
- [ ] A task card click loads the detail page with the task's title + metadata
- [ ] Edit mode toggles on "Bewerken" click
- [ ] Saving a title change works (PUT /api/tasks/:id, page shows updated title)
- [ ] Creating a new task works (POST /api/tasks, redirects to new task detail)
- [ ] Delete with confirmation works (navigates back to timeline)
- [ ] `← Terug naar tijdlijn` navigates back

Kill the server: `kill %1` or Ctrl+C.

- [ ] **Step 3: Run tests (must still be 59/59)**

```bash
bun test
```

- [ ] **Step 4: Commit**

```bash
git add public/index.html
git commit -m "feat: detail page CSS, danger button, clickable card hover"
```

---

## Spec Coverage Checklist

| Spec §10 Phase 3a requirement | Task |
|---|---|
| ConfirmModal reusable dialog | Task 2 |
| ProjectDetail — fetch single task | Task 4 |
| ProjectDetail — read mode layout (minus subtasks/deps/history) | Task 4 |
| ProjectDetail — edit mode toggle | Task 4 |
| Edit form: title, description, category, startYear, endYear | Task 4 |
| Edit form: status, priority, execution, estimatedDuration, estimatedCost | Task 4 |
| Edit form: recurrence radio + interval | Task 4 |
| Recurring tasks: status limited to gepland/bezig | Task 4 |
| Client-side endYear >= startYear validation | Task 4 |
| Save: PUT /api/tasks/:id | Task 4 |
| New task: `/#/project/nieuw` — POST on save | Task 4 |
| New task: honours `?startYear=YYYY` | Task 4 (emptyForm) + Task 3 (router) |
| Delete: ConfirmModal → DELETE → navigate back | Task 4 |
| Card click → `/#/project/:id` | Task 5 |
| "Taak toevoegen" per year → `/#/project/nieuw?startYear=YYYY` | Task 5 |
| `← Terug naar tijdlijn` link | Task 4 |
| TimelineItem moved to recurrence.ts | Task 1 |
