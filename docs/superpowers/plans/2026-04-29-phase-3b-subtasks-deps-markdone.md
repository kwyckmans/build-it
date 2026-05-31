# Phase 3b — Subtasks, Dependencies, Mark-Done Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the project detail page: subtasks with reordering, dependency selector with cycle detection, mark-done flow, won't-do flow, and related history section.

**Architecture:** Five tasks — i18n additions, two new components (SubtaskList, MarkDoneModal), a full replacement of ProjectDetail.tsx that integrates them all, and CSS additions. ProjectDetail gains four new fetches (allTasks + history on top of existing task + settings), three new handlers (handleSubtaskToggle, handleMarkDone, handleWontDo), and a client-side cycle detection helper. All state stays in ProjectDetail; child components are stateless with a single `onChange` callback.

**Tech Stack:** Preact + hooks, Pico CSS, native `<dialog>`, HTML5 Drag-and-Drop API, plain `fetch`.

---

## File Map

| Action | Path | Responsibility |
|---|---|---|
| Modify | `src/client/utils/i18n.ts` | Add ~15 new Dutch strings |
| Create | `src/client/components/SubtaskList.tsx` | Subtask list: checkbox toggle, add, remove (with ConfirmModal), DnD reorder |
| Create | `src/client/components/MarkDoneModal.tsx` | Mark-done form: date, cost (reactive inflation), notes |
| Replace | `src/client/views/ProjectDetail.tsx` | Integrate all above + dep selector + history section |
| Modify | `public/index.html` | CSS for subtasks, dep selector, history list, modal hints, footer flex |

---

## Task 1: i18n additions

**Files:**
- Modify: `src/client/utils/i18n.ts`

No tests needed — strings are static.

- [ ] **Step 1: Replace the `ui` object in `src/client/utils/i18n.ts`**

The current `ui` object ends just before the `} as const;` closing. Replace the entire `ui` constant with:

```typescript
export const ui = {
  add_task: 'Taak toevoegen',
  add_subtask: 'Subtaak toevoegen',
  add: 'Toevoegen',
  save: 'Opslaan',
  cancel: 'Annuleren',
  edit: 'Bewerken',
  delete: 'Verwijderen',
  confirm_delete: 'Weet je het zeker? Dit wordt permanent verwijderd.',
  mark_done: 'Markeer als gedaan',
  wont_do: 'Wil niet doen',
  wont_do_confirm: "Weet je het zeker? De status wordt op 'overgeslagen' gezet.",
  wont_do_recurring_tooltip: 'Gebruik eindjaar om een terugkerende taak te stoppen.',
  log_unplanned: 'Log ongepland werk',
  log_completion: 'Log voltooiing',
  back_to_timeline: '← Terug naar tijdlijn',
  this_year: 'dit jaar',
  no_tasks_this_year: 'Geen projecten gepland voor dit jaar.',
  load_error: 'Laden mislukt. Controleer de verbinding met de server.',
  save_error: 'Er is iets misgegaan bij het opslaan. Probeer het opnieuw.',
  schema_version_error: 'Dataversie komt niet overeen. Maak een back-up en werk de app bij.',
  cycle_error: 'Kan afhankelijkheid niet toevoegen: dit zou een kringverwijzing veroorzaken.',
  unplanned: 'Ongepland',
  no_description: 'Geen omschrijving toegevoegd.',
  no_history: 'Nog geen geschiedenis.',
  subtasks: 'Subtaken',
  dependencies: 'Afhankelijkheden',
  required_after: 'Vereist na:',
  blocked_by_this: 'Geblokkeerd door dit project:',
  related_history: 'Gerelateerde geschiedenis',
  actual_cost: 'Werkelijke kosten',
  notes: 'Notities',
  completed_on: 'Voltooid op',
  month_optional: 'Maand (optioneel)',
  mark_done_date_warning: 'Aanpassen van datum kan overeenkomst met herhaling verstoren.',
  dep_search_placeholder: 'Zoek taak…',
  dep_recurring_note: 'Afhankelijkheid van een terugkerende taak gebruikt het startjaar.',
} as const;
```

- [ ] **Step 2: Verify TypeScript**

```bash
bunx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 3: Commit**

```bash
git add src/client/utils/i18n.ts
git commit -m "feat: add Phase 3b i18n strings"
```

---

## Task 2: SubtaskList component

**Files:**
- Create: `src/client/components/SubtaskList.tsx`

`SubtaskList` handles checkbox toggle, add, remove (with confirmation), and drag-to-reorder. It keeps a local copy of the subtask array for immediate visual feedback; `onChange` is called after every mutation so the parent can persist.

- [ ] **Step 1: Create `src/client/components/SubtaskList.tsx`**

```tsx
import { useState, useEffect } from 'preact/hooks';
import type { Subtask } from '../../shared/types';
import { ui } from '../utils/i18n';
import ConfirmModal from './ConfirmModal';

interface SubtaskListProps {
  subtasks: Subtask[];
  editing: boolean;
  onChange: (updated: Subtask[]) => void;
}

export default function SubtaskList({ subtasks, editing, onChange }: SubtaskListProps) {
  const [local, setLocal] = useState<Subtask[]>(subtasks);
  const [newLabel, setNewLabel] = useState('');
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  // Sync when parent provides a fresh list (e.g. after server save)
  useEffect(() => { setLocal(subtasks); }, [subtasks]);

  const done = local.filter(s => s.done).length;

  function toggle(id: string) {
    const updated = local.map(s => s.id === id ? { ...s, done: !s.done } : s);
    setLocal(updated);
    onChange(updated);
  }

  function add() {
    if (!newLabel.trim()) return;
    const id = crypto.randomUUID().replace(/-/g, '');
    const updated = [...local, { id, label: newLabel.trim(), done: false }];
    setLocal(updated);
    onChange(updated);
    setNewLabel('');
  }

  function confirmRemove(id: string) {
    const updated = local.filter(s => s.id !== id);
    setLocal(updated);
    onChange(updated);
    setRemovingId(null);
  }

  function onDragStart(idx: number) {
    setDragFromIdx(idx);
  }

  function onDrop(idx: number) {
    const from = dragFromIdx;
    setDragOverIdx(null);
    setDragFromIdx(null);
    if (from === null || from === idx) return;
    const reordered = [...local];
    const [item] = reordered.splice(from, 1);
    reordered.splice(idx, 0, item!);
    setLocal(reordered);
    onChange(reordered);
  }

  return (
    <section class="subtask-list">
      <h3>
        {ui.subtasks}
        {local.length > 0 && (
          <span class="subtask-count"> ({done}/{local.length} voltooid)</span>
        )}
      </h3>
      {local.map((s, idx) => (
        <div
          key={s.id}
          class={`subtask-row${dragOverIdx === idx ? ' subtask-row--drag-over' : ''}`}
          draggable={editing}
          onDragStart={() => onDragStart(idx)}
          onDragOver={e => { e.preventDefault(); setDragOverIdx(idx); }}
          onDrop={() => onDrop(idx)}
          onDragLeave={() => setDragOverIdx(null)}
          onDragEnd={() => { setDragFromIdx(null); setDragOverIdx(null); }}
        >
          {editing && <span class="drag-handle" title="Versleep">⠿</span>}
          <input
            type="checkbox"
            checked={s.done}
            onChange={() => toggle(s.id)}
          />
          <span class={s.done ? 'subtask-label subtask-label--done' : 'subtask-label'}>
            {s.label}
          </span>
          {editing && (
            <button
              type="button"
              class="subtask-remove danger outline"
              onClick={() => setRemovingId(s.id)}
              aria-label="Verwijder subtaak"
            >
              ✕
            </button>
          )}
        </div>
      ))}
      {editing && (
        <div class="subtask-add">
          <input
            type="text"
            placeholder={ui.add_subtask}
            value={newLabel}
            onInput={e => setNewLabel((e.target as HTMLInputElement).value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
          />
          <button type="button" class="outline" onClick={add}>{ui.add}</button>
        </div>
      )}
      {removingId && (
        <ConfirmModal
          message="Subtaak verwijderen?"
          onConfirm={() => confirmRemove(removingId)}
          onCancel={() => setRemovingId(null)}
        />
      )}
    </section>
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
git add src/client/components/SubtaskList.tsx
git commit -m "feat: SubtaskList component with checkbox, add, remove, drag-to-reorder"
```

---

## Task 3: MarkDoneModal component

**Files:**
- Create: `src/client/components/MarkDoneModal.tsx`

The modal shows year + optional month for the completion date, a cost field pre-filled with the inflation-adjusted estimate for the selected year (updates reactively as year changes), and a notes textarea. For recurring tasks, shows a warning if the user changes the year away from `defaultYear`.

- [ ] **Step 1: Create `src/client/components/MarkDoneModal.tsx`**

```tsx
import { useState, useEffect, useRef } from 'preact/hooks';
import type { Task, Settings } from '../../shared/types';
import { inflatieData, formatEur } from '../utils/inflation';
import { MONTH_ABBR, ui } from '../utils/i18n';

export interface MarkDoneData {
  completedAt: { jaar: number; maand?: number };
  actualCost?: number;
  notes?: string;
}

interface MarkDoneModalProps {
  task: Task;
  defaultYear?: number;
  defaultMonth?: number;
  settings: Settings;
  onConfirm: (data: MarkDoneData) => void;
  onCancel: () => void;
}

export default function MarkDoneModal({
  task,
  defaultYear,
  defaultMonth,
  settings,
  onConfirm,
  onCancel,
}: MarkDoneModalProps) {
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;

  const [year, setYear] = useState(defaultYear ?? currentYear);
  const [month, setMonth] = useState<number | undefined>(defaultMonth ?? currentMonth);
  const [actualCost, setActualCost] = useState<number | undefined>(() => {
    if (task.estimatedCost === undefined) return undefined;
    return inflatieData(defaultYear ?? currentYear, settings).gecorrigeerd(task.estimatedCost);
  });
  const [notes, setNotes] = useState('');
  const ref = useRef<HTMLDialogElement>(null);

  // Reactive: update pre-filled cost when year changes
  useEffect(() => {
    if (task.estimatedCost !== undefined) {
      setActualCost(inflatieData(year, settings).gecorrigeerd(task.estimatedCost));
    }
  }, [year]);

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

  const estimateForYear = task.estimatedCost !== undefined
    ? inflatieData(year, settings).gecorrigeerd(task.estimatedCost)
    : undefined;

  const yearChangedFromDefault = defaultYear !== undefined && year !== defaultYear;

  function handleSubmit(e: Event) {
    e.preventDefault();
    onConfirm({
      completedAt: { jaar: year, maand: month },
      actualCost,
      notes: notes.trim() || undefined,
    });
  }

  return (
    <dialog ref={ref}>
      <article>
        <h3>{ui.mark_done} — {task.title}</h3>
        <form onSubmit={handleSubmit}>
          <label>
            {ui.completed_on} *
            <div class="form-row">
              <input
                type="number"
                required
                min="2000"
                max="2050"
                value={year}
                onInput={e => setYear(parseInt((e.target as HTMLInputElement).value, 10) || currentYear)}
              />
              <select
                value={month ?? ''}
                onChange={e => {
                  const v = (e.target as HTMLSelectElement).value;
                  setMonth(v ? parseInt(v, 10) : undefined);
                }}
              >
                <option value="">{ui.month_optional}</option>
                {MONTH_ABBR.map((m, i) => (
                  <option key={i + 1} value={i + 1}>{m}</option>
                ))}
              </select>
            </div>
            {yearChangedFromDefault && (
              <small class="mark-done-date-warning">{ui.mark_done_date_warning}</small>
            )}
          </label>
          <label>
            {ui.actual_cost} (€)
            {task.estimatedCost !== undefined && estimateForYear !== undefined && (
              <small class="cost-hint">
                schatting: {formatEur(task.estimatedCost)}
                {estimateForYear !== task.estimatedCost && ` → ${formatEur(estimateForYear)} in ${year}`}
              </small>
            )}
            <input
              type="number"
              min="0"
              step="100"
              value={actualCost ?? ''}
              onInput={e => {
                const v = (e.target as HTMLInputElement).value;
                setActualCost(v ? parseFloat(v) : undefined);
              }}
            />
          </label>
          <label>
            {ui.notes}
            <textarea
              rows={3}
              value={notes}
              onInput={e => setNotes((e.target as HTMLTextAreaElement).value)}
            />
          </label>
          <footer>
            <button type="button" class="secondary" onClick={onCancel}>{ui.cancel}</button>
            <button type="submit">{ui.save}</button>
          </footer>
        </form>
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
git add src/client/components/MarkDoneModal.tsx
git commit -m "feat: MarkDoneModal with reactive inflation-adjusted cost pre-fill"
```

---

## Task 4: ProjectDetail.tsx — full replacement

**Files:**
- Replace: `src/client/views/ProjectDetail.tsx`

This replaces the entire file. Changes from Phase 3a:
- `loading` initial state is always `true` (was `!isNew`) — we now always fetch settings + allTasks
- New state: `allTasks`, `history`, `showMarkDone`, `showWontDo`, `depFilter`
- New imports: `HistoryEntry`, `Subtask`, `MONTH_ABBR`, `SubtaskList`, `MarkDoneModal`, `MarkDoneData`
- New helper: `clientHasCycle` (same DFS as server-side `hasCycle` in `src/server/routes/tasks.ts`)
- New helper: `depSuffix` for read-mode dep display
- useEffect: two branches (isNew fetches settings+allTasks; existing fetches task+settings+allTasks+history)
- handleSave: adds `dependsOn` + `subtasks` to body; checks `hasCycleInForm`
- New handlers: `handleSubtaskToggle`, `handleMarkDone`, `handleWontDo`
- Edit mode: added SubtaskList (editing=true) and dep selector (`<details>`)
- Read mode: added subtask section, deps section, history section, updated footer with mark-done + wont-do buttons

- [ ] **Step 1: Replace `src/client/views/ProjectDetail.tsx`**

```tsx
import { useState, useEffect } from 'preact/hooks';
import type { Task, Settings, Status, Priority, Execution, HistoryEntry, Subtask } from '../../shared/types';
import {
  statusLabel, priorityLabel, executionLabel, CATEGORY_SUGGESTIONS,
  getStatusLabel, MONTH_ABBR, ui,
} from '../utils/i18n';
import { inflatieData, formatEur } from '../utils/inflation';
import ConfirmModal from '../components/ConfirmModal';
import SubtaskList from '../components/SubtaskList';
import MarkDoneModal from '../components/MarkDoneModal';
import type { MarkDoneData } from '../components/MarkDoneModal';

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

function depSuffix(status: Status | string): string {
  if (status === 'gedaan') return ' ✓';
  if (status === 'grotendeels-klaar') return ' ≈';
  if (status === 'bezig') return ' …';
  return '';
}

// Same DFS as server-side hasCycle in src/server/routes/tasks.ts.
// Returns true if adding `dependsOn` to `taskId` would create a cycle.
function clientHasCycle(taskId: string, dependsOn: string[], allTasks: Task[]): boolean {
  const adj = new Map<string, string[]>();
  for (const t of allTasks) {
    adj.set(t.id, t.dependsOn ?? []);
  }
  adj.set(taskId, dependsOn);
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

export default function ProjectDetail({ id, startYear }: ProjectDetailProps) {
  const isNew = id === null;
  const [task, setTask] = useState<Task | null>(null);
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(isNew);
  const [form, setForm] = useState<Partial<Task>>(() => emptyForm(startYear));
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showMarkDone, setShowMarkDone] = useState(false);
  const [showWontDo, setShowWontDo] = useState(false);
  const [depFilter, setDepFilter] = useState('');

  useEffect(() => {
    if (isNew) {
      Promise.all([
        fetch('/api/settings').then(r =>
          r.ok ? r.json() as Promise<Settings> : Promise.reject(new Error(r.statusText))
        ),
        fetch('/api/tasks').then(r =>
          r.ok ? r.json() as Promise<Task[]> : Promise.reject(new Error(r.statusText))
        ),
      ])
        .then(([s, allT]) => { setSettings(s); setAllTasks(allT); })
        .catch(() => setError(ui.load_error))
        .finally(() => setLoading(false));
      return;
    }
    Promise.all([
      fetch(`/api/tasks/${id}`).then(r =>
        r.ok ? r.json() as Promise<Task> : Promise.reject(new Error(r.statusText))
      ),
      fetch('/api/settings').then(r =>
        r.ok ? r.json() as Promise<Settings> : Promise.reject(new Error(r.statusText))
      ),
      fetch('/api/tasks').then(r =>
        r.ok ? r.json() as Promise<Task[]> : Promise.reject(new Error(r.statusText))
      ),
      fetch('/api/history').then(r =>
        r.ok ? r.json() as Promise<HistoryEntry[]> : Promise.reject(new Error(r.statusText))
      ),
    ])
      .then(([t, s, allT, h]) => {
        setTask(t); setForm(t); setSettings(s); setAllTasks(allT); setHistory(h);
      })
      .catch(() => setError(ui.load_error))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <p aria-busy="true">Laden…</p>;
  if (error) return <p>{error}</p>;

  const isRecurring = form.recurrence?.kind === 'terugkerend';
  const otherTasks = allTasks.filter(t => t.id !== id);
  const depIds = form.dependsOn ?? [];
  const hasCycleInForm = id !== null && depIds.length > 0 && clientHasCycle(id, depIds, allTasks);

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
    if (hasCycleInForm) { setSaveError(ui.cycle_error); return; }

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
      dependsOn: form.dependsOn?.length ? form.dependsOn : undefined,
      subtasks: form.subtasks?.length ? form.subtasks : undefined,
    };

    try {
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
    } catch {
      setSaveError(ui.save_error);
    }
  }

  async function handleDelete() {
    try {
      const res = await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
      if (!res.ok) { setSaveError(ui.save_error); return; }
      window.location.hash = '#/tijdlijn';
    } catch {
      setSaveError(ui.save_error);
    }
  }

  // Immediate-save subtask toggle from read mode (checkbox changes outside edit mode)
  async function handleSubtaskToggle(updated: Subtask[]) {
    if (!task) return;
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...task, subtasks: updated }),
      });
      if (!res.ok) { setSaveError(ui.save_error); return; }
      const saved = await res.json() as Task;
      setTask(saved);
      setForm(saved);
    } catch {
      setSaveError(ui.save_error);
    }
  }

  async function handleMarkDone(data: MarkDoneData) {
    if (!task || !settings) return;
    const infl = inflatieData(data.completedAt.jaar, settings);
    const estimatedCostAdjusted = task.estimatedCost !== undefined
      ? infl.gecorrigeerd(task.estimatedCost)
      : undefined;
    try {
      const histRes = await fetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskId: task.id,
          title: task.title,
          completedAt: data.completedAt,
          estimatedCostBase: task.estimatedCost,
          estimatedCostAdjusted,
          actualCost: data.actualCost,
          notes: data.notes,
        }),
      });
      if (!histRes.ok) { setSaveError(ui.save_error); return; }
      const histEntry = await histRes.json() as HistoryEntry;

      const newStatus: Status = task.recurrence.kind === 'terugkerend' ? 'gepland' : 'gedaan';
      const taskRes = await fetch(`/api/tasks/${task.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...task, status: newStatus }),
      });
      if (!taskRes.ok) { setSaveError(ui.save_error); return; }
      const updatedTask = await taskRes.json() as Task;
      setTask(updatedTask);
      setForm(updatedTask);
      setHistory(prev => [histEntry, ...prev]);
      setShowMarkDone(false);
    } catch {
      setSaveError(ui.save_error);
    }
  }

  async function handleWontDo() {
    if (!task) return;
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...task, status: 'overgeslagen' as Status }),
      });
      if (!res.ok) { setSaveError(ui.save_error); return; }
      const updated = await res.json() as Task;
      setTask(updated);
      setForm(updated);
      setShowWontDo(false);
    } catch {
      setSaveError(ui.save_error);
    }
  }

  // ── Edit / create form ─────────────────────────────────────────────────────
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
                onChange={() => {
                  const updates: Partial<Task> = { recurrence: { kind: 'terugkerend', intervalJaar: 1 } };
                  if (form.status !== undefined && !(RECURRING_STATUSES as Status[]).includes(form.status)) {
                    updates.status = 'gepland';
                  }
                  patch(updates);
                }}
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
                  onInput={e => patch({
                    recurrence: {
                      kind: 'terugkerend',
                      intervalJaar: parseInt((e.target as HTMLInputElement).value, 10) || 1,
                    },
                  })}
                />
              </label>
            )}
          </fieldset>

          <SubtaskList
            subtasks={form.subtasks ?? []}
            editing={true}
            onChange={updated => patch({ subtasks: updated.length ? updated : undefined })}
          />

          {otherTasks.length > 0 && (
            <details class="dep-selector">
              <summary>
                {ui.dependencies}{depIds.length > 0 ? ` (${depIds.length})` : ''}
              </summary>
              <input
                type="text"
                placeholder={ui.dep_search_placeholder}
                value={depFilter}
                onInput={e => setDepFilter((e.target as HTMLInputElement).value)}
              />
              <div class="dep-checklist">
                {otherTasks
                  .filter(t => t.title.toLowerCase().includes(depFilter.toLowerCase()))
                  .map(t => {
                    const checked = depIds.includes(t.id);
                    return (
                      <label key={t.id} class="dep-option">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const updated = checked
                              ? depIds.filter(x => x !== t.id)
                              : [...depIds, t.id];
                            patch({ dependsOn: updated.length ? updated : undefined });
                          }}
                        />
                        {' '}{t.title}
                        <span class="dep-option-status">{depSuffix(t.status)}</span>
                      </label>
                    );
                  })}
              </div>
              {hasCycleInForm && <p class="save-error">{ui.cycle_error}</p>}
              {task?.recurrence.kind === 'terugkerend' && depIds.length > 0 && (
                <small class="dep-recurring-note">{ui.dep_recurring_note}</small>
              )}
            </details>
          )}

          <div class="form-actions">
            <button type="submit">{ui.save}</button>
            <button type="button" class="secondary" onClick={cancelEdit}>{ui.cancel}</button>
          </div>
        </form>
      </div>
    );
  }

  // ── Read mode ──────────────────────────────────────────────────────────────
  const t = task!;
  const displayYear = t.startYear;
  const infl = settings ? inflatieData(displayYear, settings) : null;
  const reverseDeps = allTasks.filter(x => x.dependsOn?.includes(t.id) ?? false);
  const taskHistory = history
    .filter(h => h.taskId === t.id)
    .sort((a, b) =>
      b.completedAt.jaar - a.completedAt.jaar ||
      (b.completedAt.maand ?? 0) - (a.completedAt.maand ?? 0)
    );

  return (
    <div class="project-detail">
      <nav class="detail-nav">
        <a href="#/tijdlijn">{ui.back_to_timeline}</a>
        <button class="outline" onClick={() => { setEditing(true); setSaveError(null); }}>
          {ui.edit}
        </button>
      </nav>
      <header class="detail-header">
        <div class="detail-badges">
          <span class={`status-badge status-badge--${t.status}`}>{getStatusLabel(t.status)}</span>
          {t.priority && (
            <span
              class={`priority-tag priority-tag--${t.priority}`}
              style={`color: var(--priority-${t.priority})`}
            >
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

      {t.subtasks && t.subtasks.length > 0 && (
        <section class="detail-section">
          <SubtaskList
            subtasks={t.subtasks}
            editing={false}
            onChange={updated => void handleSubtaskToggle(updated)}
          />
        </section>
      )}

      {(t.dependsOn && t.dependsOn.length > 0 || reverseDeps.length > 0) && (
        <section class="detail-section">
          <h3>{ui.dependencies}</h3>
          {t.dependsOn && t.dependsOn.length > 0 && (
            <div class="deps-list">
              <span class="deps-label">{ui.required_after}</span>
              {t.dependsOn.map(depId => {
                const depTask = allTasks.find(x => x.id === depId);
                if (!depTask) {
                  return <span key={depId} class="dep-item dep-item--orphan">{depId}</span>;
                }
                return (
                  <a key={depId} href={`#/project/${depId}`} class="dep-item">
                    {depTask.title}{depSuffix(depTask.status)}
                  </a>
                );
              })}
            </div>
          )}
          {reverseDeps.length > 0 && (
            <div class="deps-list">
              <span class="deps-label">{ui.blocked_by_this}</span>
              {reverseDeps.map(dep => (
                <a key={dep.id} href={`#/project/${dep.id}`} class="dep-item">{dep.title}</a>
              ))}
            </div>
          )}
        </section>
      )}

      <section class="detail-section">
        <h3>{ui.related_history}</h3>
        {taskHistory.length === 0 ? (
          <p class="detail-empty">{ui.no_history}</p>
        ) : (
          <ul class="history-list">
            {taskHistory.map(entry => {
              const estimatedDisplay = entry.estimatedCostAdjusted ?? entry.estimatedCostBase;
              const isOriginalOnly = entry.estimatedCostAdjusted === undefined && entry.estimatedCostBase !== undefined;
              const monthLabel = entry.completedAt.maand !== undefined
                ? `${MONTH_ABBR[entry.completedAt.maand - 1] ?? ''} `
                : '';
              return (
                <li key={entry.id} class="history-entry">
                  <span class="history-date">{monthLabel}{entry.completedAt.jaar}</span>
                  <span class="history-title">{entry.title}</span>
                  {(entry.actualCost !== undefined || estimatedDisplay !== undefined) && (
                    <span class="history-cost">
                      {entry.actualCost !== undefined && `${formatEur(entry.actualCost)} werkelijk`}
                      {estimatedDisplay !== undefined && (
                        <>
                          {entry.actualCost !== undefined && ' / '}
                          {formatEur(estimatedDisplay)} geschat ({entry.completedAt.jaar}-geld
                          {isOriginalOnly ? ', oorspronkelijk' : ''})
                        </>
                      )}
                    </span>
                  )}
                  {entry.notes && <p class="history-notes">{entry.notes}</p>}
                </li>
              );
            })}
          </ul>
        )}
        <button type="button" class="outline" onClick={() => setShowMarkDone(true)}>
          + {ui.log_completion}
        </button>
      </section>

      {saveError && <p class="save-error">{saveError}</p>}

      <div class="detail-footer">
        <button onClick={() => setShowMarkDone(true)}>{ui.mark_done}</button>
        <button
          class="secondary"
          disabled={t.recurrence.kind === 'terugkerend'}
          title={t.recurrence.kind === 'terugkerend' ? ui.wont_do_recurring_tooltip : undefined}
          onClick={() => setShowWontDo(true)}
        >
          {ui.wont_do}
        </button>
        <button class="danger outline" onClick={() => setShowDeleteConfirm(true)}>
          {ui.delete}
        </button>
      </div>

      {showDeleteConfirm && (
        <ConfirmModal
          message={ui.confirm_delete}
          onConfirm={() => void handleDelete()}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}
      {showMarkDone && settings && (
        <MarkDoneModal
          task={t}
          defaultYear={new Date().getFullYear()}
          settings={settings}
          onConfirm={data => void handleMarkDone(data)}
          onCancel={() => setShowMarkDone(false)}
        />
      )}
      {showWontDo && (
        <ConfirmModal
          message={ui.wont_do_confirm}
          onConfirm={() => void handleWontDo()}
          onCancel={() => setShowWontDo(false)}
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

- [ ] **Step 3: Run tests**

```bash
bun test
```

Expected: 59/59 pass.

- [ ] **Step 4: Commit**

```bash
git add src/client/views/ProjectDetail.tsx
git commit -m "feat: subtasks, dep selector, mark-done, wont-do, history section in ProjectDetail"
```

---

## Task 5: CSS additions

**Files:**
- Modify: `public/index.html`

Append new rules before `</style>`. Also update the existing `.detail-footer` rule to add flex layout (it currently only has margin/padding/border). Find and replace that one rule.

- [ ] **Step 1: Update `.detail-footer` rule in `public/index.html`**

Find:
```css
      .detail-footer { margin-top: 2rem; padding-top: 1rem; border-top: 1px solid var(--pico-muted-border-color); }
```

Replace with:
```css
      .detail-footer { display: flex; gap: 0.75rem; flex-wrap: wrap; margin-top: 2rem; padding-top: 1rem; border-top: 1px solid var(--pico-muted-border-color); }
```

- [ ] **Step 2: Append new CSS rules before `</style>` in `public/index.html`**

```css
      /* Subtask list */
      .subtask-list { margin-top: 1.5rem; }
      .subtask-list h3 { margin-bottom: 0.5rem; font-size: 1rem; text-transform: uppercase; letter-spacing: 0.05em; opacity: 0.6; }
      .subtask-count { font-weight: normal; opacity: 0.7; }
      .subtask-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.2rem 0;
        border-radius: 3px;
      }
      .subtask-row--drag-over { background: var(--pico-primary-focus); }
      .drag-handle { cursor: grab; opacity: 0.4; user-select: none; font-size: 1.1em; }
      .subtask-label { flex: 1; }
      .subtask-label--done { text-decoration: line-through; opacity: 0.6; }
      .subtask-remove {
        padding: 0.1em 0.4em;
        font-size: 0.75em;
        line-height: 1;
        border-radius: 3px;
      }
      .subtask-add { display: flex; gap: 0.5rem; margin-top: 0.5rem; }
      .subtask-add input { flex: 1; margin: 0; }

      /* Dependency selector (edit mode) */
      .dep-selector {
        margin-top: 1rem;
        border: 1px solid var(--pico-muted-border-color);
        border-radius: var(--pico-border-radius);
        padding: 0.75rem;
      }
      .dep-selector summary { cursor: pointer; font-weight: bold; }
      .dep-selector > input[type="text"] { margin-top: 0.5rem; }
      .dep-checklist { max-height: 200px; overflow-y: auto; margin-top: 0.5rem; }
      .dep-option { display: flex; align-items: center; gap: 0.4rem; padding: 0.15rem 0; }
      .dep-option-status { opacity: 0.7; font-size: 0.9em; }
      .dep-recurring-note { display: block; margin-top: 0.5rem; opacity: 0.6; font-style: italic; }

      /* Dependencies read mode */
      .deps-list { margin-bottom: 0.5rem; }
      .deps-label { font-weight: bold; font-size: 0.85em; display: block; margin-bottom: 0.25rem; opacity: 0.75; }
      .dep-item { display: inline-block; margin-right: 0.75rem; }
      .dep-item--orphan { opacity: 0.5; font-style: italic; }

      /* History section */
      .history-list { list-style: none; padding: 0; margin: 0 0 0.75rem; }
      .history-entry {
        display: grid;
        grid-template-columns: 5.5rem 1fr;
        gap: 0.2rem 0.75rem;
        padding: 0.5rem 0;
        border-bottom: 1px solid var(--pico-muted-border-color);
        font-size: 0.9em;
        align-items: start;
      }
      .history-date { opacity: 0.7; padding-top: 0.1em; }
      .history-title { font-weight: bold; }
      .history-cost { grid-column: 2; opacity: 0.8; font-size: 0.85em; }
      .history-notes { grid-column: 2; opacity: 0.7; font-style: italic; margin: 0.15rem 0 0; }

      /* MarkDoneModal */
      .cost-hint { display: block; opacity: 0.7; font-size: 0.85em; margin-bottom: 0.25rem; }
      .mark-done-date-warning { color: var(--priority-hoog); display: block; margin-top: 0.25rem; font-size: 0.85em; }
```

- [ ] **Step 3: Build and verify TypeScript**

```bash
bunx tsc --noEmit && bun build src/client/index.tsx --outdir public/assets --target browser --jsx-factory h --jsx-import-source preact
```

Expected: zero TS errors, bundle builds.

- [ ] **Step 4: Run tests**

```bash
bun test
```

Expected: 59/59 pass.

- [ ] **Step 5: Commit**

```bash
git add public/index.html
git commit -m "feat: CSS for subtasks, dep selector, history list, detail footer flex"
```

---

## Spec Coverage Checklist

| Spec §10 Phase 3b requirement | Task |
|---|---|
| SubtaskList: checkbox toggle (persisted) | Task 2 + Task 4 (handleSubtaskToggle) |
| SubtaskList: add with nanoid | Task 2 |
| SubtaskList: remove with ConfirmModal | Task 2 |
| SubtaskList: drag-to-reorder (HTML5 DnD) | Task 2 |
| Dep selector: searchable multi-select | Task 4 |
| Dep selector: client-side cycle detection | Task 4 (clientHasCycle) |
| Dep selector: note for recurring task deps | Task 4 |
| Deps read mode: "Vereist na:" with status suffixes | Task 4 |
| Deps read mode: "Geblokkeerd door dit project:" reverse lookup | Task 4 |
| MarkDoneModal: date (year + optional month) | Task 3 |
| MarkDoneModal: werkelijke kosten reactive inflation | Task 3 |
| MarkDoneModal: notities | Task 3 |
| MarkDoneModal: date-change warning for recurring tasks | Task 3 |
| Mark done: POST /api/history with both cost snapshots | Task 4 (handleMarkDone) |
| Mark done: PUT task — 'gedaan' for one-off, 'gepland' for recurring | Task 4 (handleMarkDone) |
| "Markeer als gedaan" button on ProjectDetail | Task 4 |
| "Wil niet doen" button — disabled for recurring | Task 4 |
| "Wil niet doen": ConfirmModal → PUT status 'overgeslagen' | Task 4 (handleWontDo) |
| "Gerelateerde geschiedenis" section with history entries | Task 4 |
| History entry display: actual vs estimated (completion-year money) | Task 4 |
| "+ Log voltooiing" button in history section | Task 4 |
| handleSave includes dependsOn + subtasks | Task 4 |
