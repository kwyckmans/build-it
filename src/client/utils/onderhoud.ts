import type { Task, HistoryEntry } from '../../shared/types';

export interface MaintenanceItem {
  task: Task;
  volgendJaar: number;
  lastEntry: HistoryEntry | undefined;
}

export interface MaintenanceGroups {
  achterstallig: MaintenanceItem[];
  ditJaar: MaintenanceItem[];
  aankomend: MaintenanceItem[];
}

export function groupMaintenanceTasks(
  tasks: Task[],
  history: HistoryEntry[],
  currentYear: number,
): MaintenanceGroups {
  const achterstallig: MaintenanceItem[] = [];
  const ditJaar: MaintenanceItem[] = [];
  const aankomend: MaintenanceItem[] = [];

  for (const task of tasks) {
    if (task.recurrence.kind !== 'terugkerend') continue;
    const { intervalJaar } = task.recurrence;

    const entries = history
      .filter(h => h.taskId === task.id)
      .sort((a, b) => {
        if (b.completedAt.jaar !== a.completedAt.jaar) return b.completedAt.jaar - a.completedAt.jaar;
        return (b.completedAt.maand ?? 0) - (a.completedAt.maand ?? 0);
      });
    const lastEntry = entries[0];

    const volgendJaar = lastEntry
      ? lastEntry.completedAt.jaar + intervalJaar
      : task.startYear;

    const item: MaintenanceItem = { task, volgendJaar, lastEntry };

    if (volgendJaar < currentYear) {
      achterstallig.push(item);
    } else if (volgendJaar === currentYear) {
      ditJaar.push(item);
    } else {
      aankomend.push(item);
    }
  }

  return { achterstallig, ditJaar, aankomend };
}
