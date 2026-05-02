# Phase 4b — Dependency Lines Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Render an SVG overlay on the timeline showing dependency relationships as staggered vertical rails with hover highlighting.

**Architecture:** A new `DepLines.tsx` component owns all dep-viz logic — it queries the DOM for `[data-task-id]` cards, measures positions with `getBoundingClientRect`, renders an absolutely-positioned `<svg>`, and handles hover via event delegation. No prop changes to YearBlock. TaskCard gains two `data-*` attributes. Timeline.tsx provides a `containerRef` and renders `<DepLines>` as the first child of the container div.

**Tech Stack:** Preact + hooks (`useLayoutEffect`, `useEffect`, `useRef`), HTML5 DOM APIs (`ResizeObserver`, `getBoundingClientRect`, `requestAnimationFrame`), SVG, Pico CSS.

---

## File Map

| Action | Path | Responsibility |
|---|---|---|
| Modify | `public/index.html` | CSS: rename `.tijdlijn`→`.timeline`, add gutter, `.dep-lines`, `.task-card--highlighted` |
| Modify | `src/client/components/TaskCard.tsx` | Add `data-task-id` + `data-dep-for` attributes |
| Create | `src/client/components/DepLines.tsx` | SVG overlay, DOM measurement, hover delegation |
| Modify | `src/client/views/Timeline.tsx` | Add `containerRef`, render `<DepLines>`, rename class |

---

## Task 1: CSS — rename, gutter, new rules

**Files:**
- Modify: `public/index.html`

No tests needed for CSS.

- [ ] **Step 1: Rename `.tijdlijn` rule and add gutter + positioning**

Find this line in `public/index.html`:
```css
      .tijdlijn { padding-top: 1rem; }
```

Replace with:
```css
      .timeline { padding-top: 1rem; position: relative; padding-left: 2.5rem; }
```

- [ ] **Step 2: Append dep-lines and highlight rules before `</style>`**

Find the current last CSS line:
```css
      .mark-done-date-warning { color: var(--priority-hoog); display: block; margin-top: 0.25rem; font-size: 0.85em; }
```

Replace with:
```css
      .mark-done-date-warning { color: var(--priority-hoog); display: block; margin-top: 0.25rem; font-size: 0.85em; }

      /* Dependency lines overlay */
      .dep-lines { position: absolute; top: 0; left: 0; width: 100%; pointer-events: none; }
      .task-card--highlighted {
        border-color: var(--priority-hoog) !important;
        box-shadow: 0 0 0 3px color-mix(in srgb, var(--priority-hoog) 25%, transparent);
      }
```

- [ ] **Step 3: Run tests**

```bash
bun test
```

Expected: 59 pass, 0 fail.

- [ ] **Step 4: Commit**

```bash
git add public/index.html
git commit -m "feat: rename .tijdlijn to .timeline, add dep-lines gutter and highlight CSS"
```

---

## Task 2: TaskCard — data attributes

**Files:**
- Modify: `src/client/components/TaskCard.tsx`

No tests needed — these are pure DOM attribute additions with no logic.

- [ ] **Step 1: Add `data-task-id` to the article element**

Find:
```tsx
    <article
      class={cardClass}
      style={accentStyle}
      draggable={draggable}
```

Replace with:
```tsx
    <article
      class={cardClass}
      style={accentStyle}
      data-task-id={task.id}
      draggable={draggable}
```

- [ ] **Step 2: Add `data-dep-for` to each dep-ref span**

Find:
```tsx
          {deps.map(dep => (
            <span key={dep.id} class={`dep-ref${dep.status === 'gepland' ? ' dep-ref--bold' : ''}`}>
              ↳ na: {dep.title}{depSuffix(dep.status)}
            </span>
          ))}
```

Replace with:
```tsx
          {deps.map(dep => (
            <span key={dep.id} data-dep-for={dep.id} class={`dep-ref${dep.status === 'gepland' ? ' dep-ref--bold' : ''}`}>
              ↳ na: {dep.title}{depSuffix(dep.status)}
            </span>
          ))}
```

- [ ] **Step 3: Verify TypeScript**

```bash
bunx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 4: Run tests**

```bash
bun test
```

Expected: 59 pass, 0 fail.

- [ ] **Step 5: Commit**

```bash
git add src/client/components/TaskCard.tsx
git commit -m "feat: add data-task-id and data-dep-for attributes to TaskCard"
```

---

## Task 3: DepLines component

**Files:**
- Create: `src/client/components/DepLines.tsx`

No unit tests — this component is pure DOM measurement + SVG rendering, which requires a browser environment.

- [ ] **Step 1: Create `src/client/components/DepLines.tsx`**

```tsx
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
    const ro = new ResizeObserver(() => requestAnimationFrame(measure));
    ro.observe(container);
    return () => ro.disconnect();
  }, [tasks]);

  // Hover: event delegation on container — no TaskCard prop changes needed.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleMouseOver = (e: MouseEvent) => {
      const span = (e.target as Element).closest('[data-dep-for]');
      if (!span) return;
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
              stroke-width={strokeWidth}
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
```

- [ ] **Step 2: Verify TypeScript**

```bash
bunx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 3: Commit**

```bash
git add src/client/components/DepLines.tsx
git commit -m "feat: DepLines SVG overlay with staggered rails and hover highlighting"
```

---

## Task 4: Timeline.tsx — integration

**Files:**
- Modify: `src/client/views/Timeline.tsx`

- [ ] **Step 1: Add `useRef` to hooks import and add `DepLines` import**

Find:
```typescript
import { useState, useEffect } from 'preact/hooks';
```

Replace with:
```typescript
import { useState, useEffect, useRef } from 'preact/hooks';
```

Then after the existing `import YearBlock from '../components/YearBlock';` line, add:
```typescript
import DepLines from '../components/DepLines';
```

- [ ] **Step 2: Add `containerRef` state inside the Timeline component**

Find (inside the `export default function Timeline()` body, just after the existing `useState` declarations):
```typescript
  const [draggingTaskId, setDraggingTaskId] = useState<TaskId | null>(null);
```

Insert `const containerRef` before that line:
```typescript
  const containerRef = useRef<HTMLDivElement>(null);
  const [draggingTaskId, setDraggingTaskId] = useState<TaskId | null>(null);
```

- [ ] **Step 3: Rename class and add ref + DepLines to JSX**

Find:
```tsx
  return (
    <div class="tijdlijn">
      {years.map(year => (
```

Replace with:
```tsx
  return (
    <div class="timeline" ref={containerRef}>
      <DepLines tasks={tasks} containerRef={containerRef} />
      {years.map(year => (
```

- [ ] **Step 4: Verify TypeScript**

```bash
bunx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 5: Run tests**

```bash
bun test
```

Expected: 59 pass, 0 fail.

- [ ] **Step 6: Commit**

```bash
git add src/client/views/Timeline.tsx
git commit -m "feat: integrate DepLines into Timeline, rename tijdlijn→timeline"
```

---

## Spec Coverage Checklist

| Spec requirement | Task |
|---|---|
| `.tijdlijn` → `.timeline` CSS rename | Task 1 |
| 40px left gutter (`padding-left: 2.5rem`) | Task 1 |
| `.dep-lines` absolute overlay CSS | Task 1 |
| `.task-card--highlighted` orange border + glow | Task 1 |
| `data-task-id` on TaskCard article | Task 2 |
| `data-dep-for` on dep-ref spans | Task 2 |
| Collect dep pairs from one-off tasks only | Task 3 (`measure`) |
| Skip same-year pairs | Task 3 (`measure`) |
| Skip pairs where card absent from DOM | Task 3 (`measure`) |
| Deterministic stagger by `(fromYear, fromId)` | Task 3 (`measure`) |
| Rail x = `8 + index * 7` | Task 3 (`measure`) |
| y-coords from `getBoundingClientRect` midpoints | Task 3 (`measure`) |
| Small dot (r=3) at source, large dot (r=5) at dest | Task 3 (SVG render) |
| Lines muted at rest (40% opacity, 1.5px) | Task 3 (SVG render) |
| Lines emphasised on hover (full opacity, 2px) | Task 3 (SVG render) |
| `useLayoutEffect` + `requestAnimationFrame` draw | Task 3 |
| `ResizeObserver` redraw | Task 3 |
| Hover via event delegation (no YearBlock prop changes) | Task 3 |
| Highlight referenced card with `.task-card--highlighted` | Task 3 |
| `containerRef` in Timeline | Task 4 |
| `<DepLines>` rendered in Timeline | Task 4 |
| `class="tijdlijn"` → `class="timeline"` in JSX | Task 4 |
