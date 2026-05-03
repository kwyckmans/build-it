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
    const res = await fetch(`/api/history/${id}`, { method: 'DELETE' });
    if (!res.ok) { setError(ui.save_error); setDeleteTarget(null); return; }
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
      if (!res.ok) { setLogError(ui.save_error); return; }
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
