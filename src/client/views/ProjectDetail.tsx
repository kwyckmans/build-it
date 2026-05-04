import { useState, useEffect, useRef } from 'preact/hooks';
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

function depSuffix(status: Status): string {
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
  const [formDirty, setFormDirty] = useState(false);
  const [navTarget, setNavTarget] = useState<string | null>(null);
  // Stable ref so Escape key effect doesn't need cancelEdit in its deps
  const cancelEditRef = useRef<() => void>(() => {});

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

  // Prevent browser navigation (refresh/back) when editing with unsaved changes
  useEffect(() => {
    if (!editing || !formDirty) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [editing, formDirty]);

  // Intercept nav-link clicks (hashchange) when editing with unsaved changes.
  // history.replaceState silently restores the hash without re-firing hashchange.
  useEffect(() => {
    if (!editing || !formDirty) return;
    const currentHash = isNew ? '#/project/nieuw' : `#/project/${id}`;
    const handleHashChange = () => {
      const target = window.location.hash;
      if (target === currentHash) return;
      window.history.replaceState(null, '', currentHash);
      setNavTarget(target || '#/');
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [editing, formDirty, id, isNew]);

  // Escape key: navigate back (view mode), cancel edit (edit+clean), or guard (edit+dirty)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (document.querySelector('dialog[open]')) return;
      if (editing && formDirty) {
        setNavTarget('cancel-edit');
      } else if (editing) {
        cancelEditRef.current();
      } else {
        window.location.hash = '#/tijdlijn';
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editing, formDirty]);

  if (loading) return <p aria-busy="true">Laden…</p>;
  if (error) return <p>{error}</p>;

  const isRecurring = form.recurrence?.kind === 'terugkerend';
  const otherTasks = allTasks.filter(t => t.id !== id);
  const depIds = form.dependsOn ?? [];
  const hasCycleInForm = id !== null && depIds.length > 0 && clientHasCycle(id, depIds, allTasks);

  function patch(p: Partial<Task>) {
    setForm(prev => ({ ...prev, ...p }));
    setFormDirty(true);
  }

  function cancelEdit() {
    if (isNew) {
      window.location.hash = '#/tijdlijn';
    } else {
      setForm(task!);
      setSaveError(null);
      setEditing(false);
      setFormDirty(false);
    }
  }
  cancelEditRef.current = cancelEdit;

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
        setFormDirty(false);
        window.location.hash = `#/project/${saved.id}`;
      } else {
        setTask(saved);
        setForm(saved);
        setEditing(false);
        setFormDirty(false);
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
      if (!res.ok) {
        setSaveError(ui.save_error);
        setTask(prev => prev ? { ...prev, subtasks: prev.subtasks ? [...prev.subtasks] : undefined } : prev);
        return;
      }
      const saved = await res.json() as Task;
      setTask(saved);
      setForm(saved);
    } catch {
      setSaveError(ui.save_error);
      setTask(prev => prev ? { ...prev, subtasks: prev.subtasks ? [...prev.subtasks] : undefined } : prev);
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

      // Close modal and record history immediately — task status update is best-effort.
      // If the PUT below fails, history is already saved and the modal won't re-submit.
      setHistory(prev => [histEntry, ...prev]);
      setShowMarkDone(false);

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
              {form.recurrence?.kind === 'terugkerend' && depIds.length > 0 && (
                <small class="dep-recurring-note">{ui.dep_recurring_note}</small>
              )}
            </details>
          )}

          <div class="form-actions">
            <button type="submit">{ui.save}</button>
            <button type="button" class="secondary" onClick={() => formDirty ? setNavTarget('cancel-edit') : cancelEdit()}>{ui.cancel}</button>
          </div>
        </form>
        {navTarget && (
          <ConfirmModal
            message={ui.unsaved_changes}
            onConfirm={() => {
              setFormDirty(false);
              if (navTarget === 'cancel-edit') {
                setNavTarget(null);
                cancelEditRef.current();
              } else {
                setNavTarget(null);
                window.location.hash = navTarget;
              }
            }}
            onCancel={() => setNavTarget(null)}
          />
        )}
      </div>
    );
  }

  // ── Read mode ──────────────────────────────────────────────────────────────
  if (!task) return null;
  const t = task;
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

      {((t.dependsOn && t.dependsOn.length > 0) || reverseDeps.length > 0) && (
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
