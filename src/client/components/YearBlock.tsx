import type { Task, Settings } from '../../shared/types';
import type { TimelineItem } from '../utils/recurrence';
import { inflatieData, formatEur } from '../utils/inflation';
import { parseDuur, spanWarning } from '../utils/duration';
import { ui } from '../utils/i18n';
import TaskCard from './TaskCard';

interface YearBlockProps {
  year: number;
  items: TimelineItem[];
  allTasks: Task[];
  settings: Settings;
  currentYear: number;
}

export default function YearBlock({ year, items, allTasks, settings, currentYear }: YearBlockProps) {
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

  return (
    <section class="year-block">
      <header class="year-header">
        <h2>
          {year}
          {year === currentYear && <mark>{ui.this_year}</mark>}
        </h2>
        {totalCost > 0 && (
          <span class="year-cost">
            {formatEur(totalCost)}
            {infl.pct > 0 && <small> (+{infl.pct}% inflatie)</small>}
          </span>
        )}
        {warning && (
          <span class={`span-warning span-warning--${warning}`}>
            ⚠ drukke planning
          </span>
        )}
      </header>
      {items.length === 0 ? (
        <p class="no-tasks">{ui.no_tasks_this_year}</p>
      ) : (
        <div class="task-list" data-year={year}>
          {items.map(item => {
            if (item.kind === 'task') {
              return (
                <TaskCard
                  key={item.task.id}
                  task={item.task}
                  year={year}
                  effectiveStatus={item.task.status}
                  allTasks={allTasks}
                  settings={settings}
                />
              );
            }
            return (
              <TaskCard
                key={item.occurrence.virtualId}
                task={item.occurrence.task}
                year={year}
                effectiveStatus={item.occurrence.status}
                allTasks={allTasks}
                settings={settings}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
