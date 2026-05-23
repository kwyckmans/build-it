import type { Task, Settings } from '../../shared/types';
import { getStatusLabel, priorityLabel, executionLabel } from '../utils/i18n';
import { inflatieData, formatEur } from '../utils/inflation';

interface TaskCardProps {
  task: Task;
  year: number;
  effectiveStatus: string;
  allTasks: Task[];
  settings: Settings;
  navigateTo: string;
  draggable: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onPriorityClick: () => void;
}

function depSuffix(status: string): string {
  if (status === 'gedaan') return ' ✓';
  if (status === 'grotendeels-klaar') return ' ≈';
  if (status === 'bezig') return ' …';
  return '';
}

export default function TaskCard({ task, year, effectiveStatus, allTasks, settings, navigateTo, draggable, onDragStart, onDragEnd, onPriorityClick }: TaskCardProps) {
  const isIdea = effectiveStatus === 'idee';
  const isFaded = effectiveStatus === 'gedaan' || effectiveStatus === 'overgeslagen';
  const infl = inflatieData(year, settings);

  const firstDescLine = task.description?.split('\n')[0] ?? '';
  const deps = (task.dependsOn ?? [])
    .map(id => allTasks.find(t => t.id === id))
    .filter((t): t is Task => t !== undefined);

  const accentStyle = task.priority && !isIdea
    ? `--card-accent: var(--priority-${task.priority})`
    : undefined;

  const isMaintenance = task.recurrence.kind === 'terugkerend';

  const cardClass = [
    'task-card',
    isIdea ? 'task-card--idea' : '',
    isFaded ? 'task-card--faded' : '',
    isMaintenance ? 'task-card--maintenance' : '',
  ].filter(Boolean).join(' ');

  return (
    <article
      class={cardClass}
      style={accentStyle}
      data-task-id={task.id}
      draggable={draggable}
      onDragStart={e => { e.dataTransfer?.setData('text/plain', task.id); onDragStart(); }}
      onDragEnd={onDragEnd}
      onClick={() => { window.location.hash = navigateTo; }}
    >
      <div class="task-content">
        <strong class="task-title">{task.title}</strong>
        {firstDescLine && <p class="task-description">{firstDescLine}</p>}
        <div class="task-tags">
          {task.category && <span class="tag">{task.category}</span>}
          {task.estimatedCost !== undefined && (
            <span class="tag">
              {formatEur(infl.gecorrigeerd(task.estimatedCost))}
              {infl.pct > 0 && <span class="inflation-pct"> +{infl.pct}%</span>}
            </span>
          )}
          {task.estimatedDuration && <span class="tag">{'⏱ ' + task.estimatedDuration}</span>}
          {task.execution && <span class="tag">{executionLabel[task.execution]}</span>}
          {task.recurrence.kind === 'terugkerend' && (
            <span class="tag">↻ elke {task.recurrence.intervalJaar}j</span>
          )}
          {task.endYear && task.endYear !== task.startYear && (
            <span class="tag">t/m {task.endYear}</span>
          )}
        </div>
        {deps.length > 0 && (
          <div class="task-deps">
            {deps.map(dep => (
              <span key={dep.id} data-dep-for={dep.id} class={`dep-ref${dep.status === 'gepland' ? ' dep-ref--bold' : ''}`}>
                ↳ na: {dep.title}{depSuffix(dep.status)}
              </span>
            ))}
          </div>
        )}
      </div>
      <div class="task-right">
        {!isIdea && task.priority && (
          <span
            class="priority-dot"
            style={`background: var(--priority-${task.priority})`}
            title={priorityLabel[task.priority]}
            onClick={e => { e.stopPropagation(); onPriorityClick(); }}
          />
        )}
        <span class={`status-badge status-badge--${effectiveStatus}`}>
          {getStatusLabel(effectiveStatus)}
        </span>
      </div>
    </article>
  );
}
