import { useState, useEffect, useLayoutEffect } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { Task, TaskId } from '../../shared/types';

interface LineSpec {
  x: number;
  y1: number;
  y2: number;
  fromId: TaskId;
  toId: TaskId;
}

interface DepLinesProps {
  tasks: Task[];
  containerRef: RefObject<HTMLDivElement>;
}

export default function DepLines({ tasks, containerRef }: DepLinesProps) {
  const [lines, setLines] = useState<LineSpec[]>([]);
  const [svgHeight, setSvgHeight] = useState(0);
  const [hoveredPair, setHoveredPair] = useState<{ depId: TaskId; taskId: TaskId } | null>(null);

  function measure() {
    const container = containerRef.current;
    if (!container) return;

    setSvgHeight(container.scrollHeight);
    const containerRect = container.getBoundingClientRect();

    // Collect cross-year dep pairs from one-off tasks only.
    // from = prerequisite (earlier, small dot); to = dependent (later, large dot).
    const pairs: Array<{ from: TaskId; to: TaskId; fromYear: number }> = [];
    for (const task of tasks) {
      if (task.recurrence.kind !== 'eenmalig') continue;
      for (const depId of task.dependsOn ?? []) {
        const depTask = tasks.find(t => t.id === depId);
        if (!depTask) continue;
        if (depTask.startYear === task.startYear) continue;
        pairs.push({ from: depId, to: task.id, fromYear: depTask.startYear });
      }
    }

    // Deterministic stagger: sort by fromYear asc, then fromId asc.
    pairs.sort((a, b) => a.fromYear - b.fromYear || a.from.localeCompare(b.from));

    const computed: LineSpec[] = [];
    pairs.forEach((pair, idx) => {
      const fromEl = container.querySelector(`[data-task-id="${pair.from}"]`);
      const toEl = container.querySelector(`[data-task-id="${pair.to}"]`);
      if (!fromEl || !toEl) return; // card not in visible year range

      const fromRect = fromEl.getBoundingClientRect();
      const toRect = toEl.getBoundingClientRect();
      computed.push({
        x: 8 + idx * 7,
        y1: fromRect.top - containerRect.top + fromRect.height / 2,
        y2: toRect.top - containerRect.top + toRect.height / 2,
        fromId: pair.from,
        toId: pair.to,
      });
    });

    setLines(computed);
  }

  // Re-measure after every task change (tasks closure is fresh each render).
  useLayoutEffect(() => {
    requestAnimationFrame(measure);
  }, [tasks]);

  // Re-subscribe ResizeObserver when tasks changes so measure closure stays fresh.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    });
    ro.observe(container);
    return () => { ro.disconnect(); cancelAnimationFrame(raf); };
  }, [tasks]);

  // Hover: event delegation on container — no TaskCard prop changes needed.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleMouseOver = (e: MouseEvent) => {
      const span = (e.target as Element).closest('[data-dep-for]');
      if (!span) return;
      // attributes are set by DepLines/TaskCard — safe to narrow to branded types
      const depId = span.getAttribute('data-dep-for') as TaskId;
      const taskId = span.closest('[data-task-id]')?.getAttribute('data-task-id') as TaskId | null;
      if (depId && taskId) setHoveredPair({ depId, taskId });
    };

    const handleMouseOut = (e: MouseEvent) => {
      if ((e.target as Element).closest('[data-dep-for]')) setHoveredPair(null);
    };

    container.addEventListener('mouseover', handleMouseOver);
    container.addEventListener('mouseout', handleMouseOut);
    return () => {
      container.removeEventListener('mouseover', handleMouseOver);
      container.removeEventListener('mouseout', handleMouseOut);
    };
  }, []);

  // Imperatively toggle highlight class on the referenced card.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    container.querySelectorAll('.task-card--highlighted')
      .forEach(el => el.classList.remove('task-card--highlighted'));
    if (hoveredPair) {
      container.querySelector(`[data-task-id="${hoveredPair.depId}"]`)
        ?.classList.add('task-card--highlighted');
    }
  }, [hoveredPair]);

  if (lines.length === 0) return null;

  return (
    <svg
      class="dep-lines"
      style={{ height: `${svgHeight}px` }}
      aria-hidden="true"
    >
      {lines.map(line => {
        const active = hoveredPair !== null
          && line.fromId === hoveredPair.depId
          && line.toId === hoveredPair.taskId;
        const opacity = active ? 1 : 0.4;
        const strokeWidth = active ? 2 : 1.5;
        return (
          <g key={`${line.fromId}-${line.toId}`}>
            <line
              x1={line.x} y1={line.y1}
              x2={line.x} y2={line.y2}
              stroke="var(--pico-muted-color)"
              strokeWidth={strokeWidth}
              opacity={opacity}
            />
            <circle cx={line.x} cy={line.y1} r={3}
              fill="var(--pico-muted-color)" opacity={opacity} />
            <circle cx={line.x} cy={line.y2} r={5}
              fill="var(--pico-muted-color)" opacity={opacity} />
          </g>
        );
      })}
    </svg>
  );
}
