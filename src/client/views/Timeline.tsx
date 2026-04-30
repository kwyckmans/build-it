import { useState, useEffect } from 'preact/hooks';
import type { Task, HistoryEntry, Settings, Priority, TaskId } from '../../shared/types';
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

const PRIORITY_CYCLE: Priority[] = ['kritiek', 'hoog', 'middel', 'laag'];

function nextPriority(current: Priority | undefined): Priority {
  if (!current) return 'kritiek';
  return PRIORITY_CYCLE[(PRIORITY_CYCLE.indexOf(current) + 1) % PRIORITY_CYCLE.length]!;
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
          onPriorityClick={taskId => void handlePriorityClick(taskId)}
        />
      ))}
    </div>
  );
}
