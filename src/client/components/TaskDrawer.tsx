import { useState, useEffect } from 'preact/hooks';
import type { Task, Status, Priority, Execution, TaskId } from '../../shared/types';
import { statusLabel, priorityLabel, executionLabel, CATEGORY_SUGGESTIONS, ui } from '../utils/i18n';

interface TaskDrawerProps {
  taskId: TaskId;
  allTasks: Task[];
  onClose: () => void;
  onSaved: (updated: Task) => void;
  onDeleted: (id: TaskId) => void;
}

const RECURRING_STATUSES: Status[] = ['gepland', 'bezig'];
const ALL_STATUSES: Status[] = ['gepland', 'bezig', 'grotendeels-klaar', 'gedaan', 'overgeslagen', 'idee'];

export default function TaskDrawer({ taskId, allTasks, onClose, onSaved, onDeleted }: TaskDrawerProps) {
  const task = allTasks.find(t => t.id === taskId);

  // parent must use key={taskId} to remount when switching tasks
  const [form, setForm] = useState<Partial<Task>>(task ?? {});
  const [formDirty, setFormDirty] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  function patch(p: Partial<Task>) {
    setForm(prev => ({ ...prev, ...p }));
    setFormDirty(true);
  }

  function closeWithGuard() {
    if (formDirty && !window.confirm('Wijzigingen weggooien?')) return;
    onClose();
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (document.querySelector('dialog[open]')) return;
      if (formDirty) {
        if (window.confirm('Wijzigingen weggooien?')) onClose();
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [formDirty, onClose]);

  if (!task) return null;

  // narrowedTask captures the non-null task for use in async closures where TS can't track the guard
  const narrowedTask = task;

  async function handleSave(e: Event) {
    e.preventDefault();
    setSaveError(null);
    if (!form.title?.trim()) { setSaveError('Titel is verplicht.'); return; }
    if (!form.startYear || isNaN(form.startYear)) { setSaveError('Startjaar is verplicht.'); return; }
    if (form.endYear !== undefined && form.endYear < form.startYear) {
      setSaveError('Eindjaar moet groter of gelijk zijn aan startjaar.');
      return;
    }

    const body = {
      id: narrowedTask.id,
      title: form.title.trim(),
      description: form.description || undefined,
      category: form.category || undefined,
      startYear: form.startYear,
      endYear: form.endYear,
      recurrence: form.recurrence ?? { kind: 'eenmalig' },
      estimatedCost: form.estimatedCost,
      currency: 'EUR',
      status: form.status ?? 'gepland',
      priority: form.priority,
      execution: form.execution,
      estimatedDuration: form.estimatedDuration || undefined,
      dependsOn: narrowedTask.dependsOn?.length ? narrowedTask.dependsOn : undefined,
      subtasks: narrowedTask.subtasks?.length ? narrowedTask.subtasks : undefined,
    };

    try {
      const res = await fetch(`/api/tasks/${narrowedTask.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        // fetch returns unknown; runtime shape matches
        const err = await res.json().catch(() => ({})) as { error?: string };
        setSaveError(err.error ?? ui.save_error);
        return;
      }
      // fetch returns unknown; runtime shape matches
      const saved = await res.json() as Task;
      onSaved(saved);
      onClose();
    } catch {
      setSaveError(ui.save_error);
    }
  }

  async function handleDelete() {
    if (!window.confirm('Project verwijderen?')) return;
    try {
      const res = await fetch(`/api/tasks/${narrowedTask.id}`, { method: 'DELETE' });
      if (!res.ok) { setSaveError(ui.save_error); return; }
      onDeleted(narrowedTask.id);
    } catch {
      setSaveError(ui.save_error);
    }
  }

  const isRecurring = form.recurrence?.kind === 'terugkerend';

  return (
    <>
      <div class="task-drawer-backdrop" onClick={closeWithGuard} />
      <div class="task-drawer">
        <div class="drawer-header">
          <button
            type="button"
            aria-label="Sluiten"
            onClick={closeWithGuard}
          >
            ✕
          </button>
          <h2>{task.title}</h2>
          <a href={`#/project/${task.id}`}>Volledig detail →</a>
        </div>
        <form onSubmit={e => { void handleSave(e); }}>
          <label>
            Titel *
            <input
              type="text"
              required
              value={form.title ?? ''}
              onInput={e => patch({ title: e.currentTarget.value })}
            />
          </label>
          <label>
            Omschrijving
            <textarea
              rows={3}
              value={form.description ?? ''}
              onInput={e => patch({ description: e.currentTarget.value || undefined })}
            />
          </label>
          <label>
            Categorie
            <input
              type="text"
              list="category-suggestions-drawer"
              value={form.category ?? ''}
              onInput={e => patch({ category: e.currentTarget.value || undefined })}
            />
            <datalist id="category-suggestions-drawer">
              {CATEGORY_SUGGESTIONS.map(c => <option key={c} value={c} />)}
            </datalist>
          </label>
          <label>
            Status
            <select
              value={form.status ?? 'gepland'}
              onChange={e => patch({ status: e.currentTarget.value as Status })}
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
                const v = e.currentTarget.value;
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
                const v = e.currentTarget.value;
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
              onInput={e => patch({ estimatedDuration: e.currentTarget.value || undefined })}
            />
          </label>
          <label>
            Geschatte kosten (€)
            <input
              type="number"
              min="0"
              step="1"
              value={form.estimatedCost ?? ''}
              onInput={e => {
                const v = e.currentTarget.value;
                patch({ estimatedCost: v ? parseFloat(v) : undefined });
              }}
            />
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
                onInput={e => patch({ startYear: parseInt(e.currentTarget.value, 10) })}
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
                  const v = e.currentTarget.value;
                  patch({ endYear: v ? parseInt(v, 10) : undefined });
                }}
              />
            </label>
          </div>
          <fieldset>
            <legend>Herhaling</legend>
            <label>
              <input
                type="radio"
                name="drawer-recurrence"
                checked={!isRecurring}
                onChange={() => patch({ recurrence: { kind: 'eenmalig' } })}
              />
              {' '}Eenmalig
            </label>
            {' '}
            <label>
              <input
                type="radio"
                name="drawer-recurrence"
                checked={isRecurring}
                onChange={() => {
                  const updates: Partial<Task> = { recurrence: { kind: 'terugkerend', intervalJaar: 1 } };
                  if (form.status !== undefined && !RECURRING_STATUSES.includes(form.status)) {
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
                      intervalJaar: parseInt(e.currentTarget.value, 10) || 1,
                    },
                  })}
                />
              </label>
            )}
          </fieldset>

          {saveError && <p class="save-error">{saveError}</p>}

          <div class="drawer-footer">
            <button type="submit">{ui.save}</button>
            <button type="button" class="secondary" onClick={closeWithGuard}>{ui.cancel}</button>
            <button
              type="button"
              class="danger outline drawer-footer-danger"
              onClick={() => void handleDelete()}
            >
              {ui.delete}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
