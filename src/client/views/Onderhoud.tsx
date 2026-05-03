// src/client/views/Onderhoud.tsx
import { useState, useEffect } from 'preact/hooks';
import type { Task, HistoryEntry } from '../../shared/types';
import { ui } from '../utils/i18n';
import { groupMaintenanceTasks } from '../utils/onderhoud';
import type { MaintenanceItem } from '../utils/onderhoud';

// Safe cast: groupMaintenanceTasks only includes tasks with kind === 'terugkerend'
function getInterval(task: Task): number {
  return (task.recurrence as { kind: 'terugkerend'; intervalJaar: number }).intervalJaar;
}

function Group({
  title,
  items,
  renderSub,
}: {
  title: string;
  items: MaintenanceItem[];
  renderSub: (item: MaintenanceItem) => preact.JSX.Element;
}) {
  if (items.length === 0) return null;
  return (
    <section style="margin-bottom:2rem">
      <h3>{title}</h3>
      {items.map(item => (
        <article key={item.task.id} style="margin-bottom:.75rem">
          <a href={`#/project/${item.task.id}`} style="font-weight:bold;text-decoration:none">
            {item.task.title}
          </a>
          {item.task.category && (
            <small style="margin-left:.5rem;color:var(--pico-muted-color)">{item.task.category}</small>
          )}
          {renderSub(item)}
        </article>
      ))}
    </section>
  );
}

export default function Onderhoud() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch('/api/tasks').then(r => r.json() as Promise<Task[]>),
      fetch('/api/history').then(r => r.json() as Promise<HistoryEntry[]>),
    ])
      .then(([t, h]) => { setTasks(t); setHistory(h); setLoading(false); })
      .catch(() => { setError(ui.load_error); setLoading(false); });
  }, []);

  if (loading) return <p aria-busy="true">Laden…</p>;
  if (error) return <p class="error">{error}</p>;

  const currentYear = new Date().getFullYear();
  const groups = groupMaintenanceTasks(tasks, history, currentYear);
  const hasAny =
    groups.achterstallig.length > 0 || groups.ditJaar.length > 0 || groups.aankomend.length > 0;

  if (!hasAny) return (
    <div>
      <h2>Onderhoud</h2>
      <p>{ui.no_recurring_tasks}</p>
    </div>
  );

  return (
    <div>
      <h2>Onderhoud</h2>

      <Group
        title={ui.overdue}
        items={groups.achterstallig}
        renderSub={({ volgendJaar }) => (
          <p style="margin:.25rem 0 0;color:var(--pico-del-color);font-size:.9rem">
            Achterstallig sinds {volgendJaar}
          </p>
        )}
      />

      <Group
        title={ui.this_year_maintenance}
        items={groups.ditJaar}
        renderSub={({ lastEntry }) => (
          <p style="margin:.25rem 0 0;font-size:.9rem">
            Gepland dit jaar{' — '}
            {ui.last_completed}: {lastEntry ? lastEntry.completedAt.jaar : ui.no_record}
          </p>
        )}
      />

      <Group
        title={ui.upcoming}
        items={groups.aankomend}
        renderSub={({ volgendJaar, task }) => (
          <p style="margin:.25rem 0 0;font-size:.9rem;color:var(--pico-muted-color)">
            Volgende: {volgendJaar} — elke {getInterval(task)} jaar
          </p>
        )}
      />
    </div>
  );
}
