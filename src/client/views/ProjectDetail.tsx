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
