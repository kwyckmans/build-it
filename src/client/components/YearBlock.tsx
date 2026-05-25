import type { Task, Settings, TaskId } from '../../shared/types';
import type { TimelineItem } from '../utils/recurrence';
import { inflatieData, formatEur } from '../utils/inflation';
import { parseDuur, spanWarning, formatSpan } from '../utils/duration';
import { ui } from '../utils/i18n';
import TaskCard from './TaskCard';

interface YearBlockProps {
  year: number;
  items: TimelineItem[];
  allTasks: Task[];
  settings: Settings;
  currentYear: number;
  isDragOver: boolean;
  isInvalid: boolean;
  onDragOver: () => void;
  onDragLeave: () => void;
  onDrop: () => void;
  onCardDragStart: (taskId: TaskId) => void;
  onCardDragEnd: () => void;
  onPriorityClick: (taskId: TaskId) => void;
}

export default function YearBlock({
  year, items, allTasks, settings, currentYear,
  isDragOver, isInvalid,
  onDragOver, onDragLeave, onDrop,
  onCardDragStart, onCardDragEnd, onPriorityClick,
}: YearBlockProps) {
  const infl = inflatieData(year, settings);

  const realItems = items.filter(item => {
    const status = item.kind === 'task' ? item.task.status : item.occurrence.status;
    return status !== 'idee';
  });

  const totalCost = realItems.reduce((sum, item) => {
    const cost = (item.kind === 'task' ? item.task : item.occurrence.task).estimatedCost;
    return cost !== undefined ? sum + infl.gecorrigeerd(cost) : sum;
  }, 0);

  const totalDays = realItems.reduce((sum, item) => {
    const dur = (item.kind === 'task' ? item.task : item.occurrence.task).estimatedDuration;
    return sum + parseDuur(dur);
  }, 0);

  const warning = spanWarning(totalDays);
  const spanLabel = formatSpan(totalDays);

  const sectionClass = ['year-block', isInvalid ? 'year-block--drag-invalid' : ''].filter(Boolean).join(' ');
  const listClass = ['task-list', isDragOver ? 'task-list--drag-over' : ''].filter(Boolean).join(' ');

  return (
    <section class={sectionClass}>
      <header class="year-header">
        <h2>
          {year}
          {year === currentYear && <mark>{ui.this_year}</mark>}
        </h2>
        {(totalCost > 0 || spanLabel) && (
          <div class="year-stats">
            {totalCost > 0 && (
              <span>
                Est. kosten {formatEur(totalCost)}
                {infl.pct > 0 && <span class="inflation-pct"> +{infl.pct}%</span>}
              </span>
            )}
            {totalCost > 0 && spanLabel && <span>·</span>}
            {spanLabel && (
              <span class={warning ? `year-stats--${warning}` : undefined}>
                Est. tijd {spanLabel}
                {warning && ' ⚠'}
              </span>
            )}
          </div>
        )}
      </header>
      <div
        class={listClass}
        data-year={year}
        onDragOver={e => { e.preventDefault(); onDragOver(); }}
        onDragLeave={e => {
          if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) {
            onDragLeave();
          }
        }}
        onDrop={e => { e.preventDefault(); onDrop(); }}
      >
        {items.length === 0 ? (
          <p class="no-tasks">{ui.no_tasks_this_year}</p>
        ) : (
          items.map(item => {
            const taskObj = item.kind === 'task' ? item.task : item.occurrence.task;
            const isOccurrence = item.kind === 'occurrence';
            const navigateTo = item.kind === 'task'
              ? `#/project/${item.task.id}`
              : `#/project/${item.occurrence.task.id}`;
            const key = item.kind === 'task' ? item.task.id : item.occurrence.virtualId;
            return (
              <TaskCard
                key={key}
                task={taskObj}
                year={year}
                effectiveStatus={item.kind === 'task' ? item.task.status : item.occurrence.status}
                allTasks={allTasks}
                settings={settings}
                navigateTo={navigateTo}
                draggable={!isOccurrence}
                onDragStart={() => onCardDragStart(taskObj.id)}
                onDragEnd={onCardDragEnd}
                onPriorityClick={() => onPriorityClick(taskObj.id)}
              />
            );
          })
        )}
      </div>
    </section>
  );
}
