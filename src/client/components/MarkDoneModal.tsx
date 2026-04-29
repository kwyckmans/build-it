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
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const [year, setYear] = useState(defaultYear ?? currentYear);
  const [month, setMonth] = useState<number | undefined>(defaultMonth ?? currentMonth);
  const [actualCost, setActualCost] = useState<number | undefined>(() => {
    if (task.estimatedCost === undefined) return undefined;
    return inflatieData(defaultYear ?? currentYear, settings).gecorrigeerd(task.estimatedCost);
  });
  const [notes, setNotes] = useState('');
  const ref = useRef<HTMLDialogElement>(null);

  // Reactively update pre-filled cost when year changes
  useEffect(() => {
    if (task.estimatedCost !== undefined) {
      setActualCost(inflatieData(year, settings).gecorrigeerd(task.estimatedCost));
    }
  }, [year, task.estimatedCost, settings]);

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
