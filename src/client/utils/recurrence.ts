import type { Task, HistoryEntry, Settings, VirtualId } from '../../shared/types';

export type OccurrenceStatus = 'gepland' | 'bezig' | 'gedaan' | 'gemist';

export interface VirtualOccurrence {
  task: Task;
  year: number;
  virtualId: VirtualId;
  status: OccurrenceStatus;
  completedEntry?: HistoryEntry;
}

export function expandRecurring(
  tasks: Task[],
  history: HistoryEntry[],
  settings: Settings,
): VirtualOccurrence[] {
  const currentYear = new Date().getFullYear();
  const occurrences: VirtualOccurrence[] = [];

  for (const task of tasks) {
    if (task.recurrence.kind !== 'terugkerend') continue;
    const interval = task.recurrence.intervalJaar;
    const lastYear = task.endYear ?? (currentYear + settings.tijdlijnHorizon);

    for (let year = task.startYear; year <= lastYear; year += interval) {
      const completedEntry = history.find(
        h => h.taskId !== undefined && h.taskId === task.id && h.completedAt.jaar === year,
      );
      let status: OccurrenceStatus;
      if (completedEntry) {
        status = 'gedaan';
      } else if (year < currentYear) {
        status = 'gemist';
      } else if (year === currentYear) {
        status = task.status === 'bezig' ? 'bezig' : 'gepland';
      } else {
        status = 'gepland';
      }
      occurrences.push({ task, year, virtualId: `${task.id}:${year}`, status, completedEntry });
    }
  }

  return occurrences;
}

export type TimelineItem =
  | { kind: 'task'; task: Task }
  | { kind: 'occurrence'; occurrence: VirtualOccurrence };
