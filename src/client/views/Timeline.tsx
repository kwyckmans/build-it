import { useState, useEffect, useRef } from 'preact/hooks';
import type { Task, HistoryEntry, Settings, Priority, TaskId } from '../../shared/types';
import type { VirtualOccurrence, TimelineItem } from '../utils/recurrence';
import { expandRecurring } from '../utils/recurrence';
import { ui } from '../utils/i18n';
import YearBlock from '../components/YearBlock';
import DepLines from '../components/DepLines';
import TaskDrawer from '../components/TaskDrawer';

const PRIORITY_ORDER = ['kritiek', 'hoog', 'middel', 'laag'] as const;

function priorityRank(task: Task): number {
  if (!task.priority) return PRIORITY_ORDER.length;
  const idx = PRIORITY_ORDER.indexOf(task.priority);
  return idx === -1 ? PRIORITY_ORDER.length : idx;
}

function nextPriority(current: Priority | undefined): Priority {
  if (!current) return 'kritiek';
  return PRIORITY_ORDER[(PRIORITY_ORDER.indexOf(current) + 1) % PRIORITY_ORDER.length]!;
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

function Legend({ settings }: { settings: Settings }) {
  const priorities: Array<{ key: string; label: string }> = [
    { key: 'kritiek', label: 'Kritiek' },
    { key: 'hoog', label: 'Hoog' },
    { key: 'middel', label: 'Middel' },
    { key: 'laag', label: 'Laag' },
  ];

  return (
    <div class="timeline-legend">
      <div class="legend-priorities">
        {priorities.map(p => (
          <span key={p.key} style="display:inline-flex;align-items:center;gap:0.3rem">
            <span
              style={`display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--priority-${p.key})`}
            />
            {p.label}
          </span>
        ))}
      </div>
      <span class="legend-hint">
        Klik dot voor prioriteit · Sleep voor jaar · Klik kaart voor details
      </span>
      {settings.inflatiePercentage > 0 && (
        <span class="legend-inflation">
          Toekomstige prijzen +{settings.inflatiePercentage}%/jr
        </span>
      )}
    </div>
  );
}

export default function Timeline() {
  const containerRef = useRef<HTMLDivElement>(null);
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
  const [editingTaskId, setEditingTaskId] = useState<TaskId | null>(null);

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

  if (tasks.length === 0) return (
    <div style="text-align:center;padding:4rem 1rem">
      <p>{ui.no_tasks}</p>
      <a href="#/project/nieuw" role="button">{ui.add_task}</a>
    </div>
  );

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
    <>
      <div class="timeline" ref={containerRef}>
        <Legend settings={settings} />
        <DepLines tasks={tasks} containerRef={containerRef} />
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
            onCardClick={(id) => setEditingTaskId(id)}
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
      {editingTaskId && (
        <TaskDrawer
          key={editingTaskId}
          taskId={editingTaskId}
          allTasks={tasks}
          onClose={() => setEditingTaskId(null)}
          onSaved={(updated) => {
            setTasks(prev => prev.map(t => t.id === updated.id ? updated : t));
            setEditingTaskId(null);
          }}
          onDeleted={(id) => {
            setTasks(prev => prev.filter(t => t.id !== id));
            setEditingTaskId(null);
          }}
        />
      )}
    </>
  );
}
