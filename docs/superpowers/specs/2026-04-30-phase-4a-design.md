# Phase 4a Design — Timeline Interactions

**Date:** 2026-04-30
**Scope:** Drag cards between years, new-year drop zone, priority dot cycling.

---

## ID Types (prerequisite)

Add named type aliases to `src/shared/types.ts` before any other changes:

```typescript
export type TaskId = string;
export type HistoryEntryId = string;
export type SubtaskId = string;
export type VirtualId = string; // format: `${TaskId}:${year}`
```

Update all fields in `Task`, `Subtask`, `HistoryEntry`, and `VirtualOccurrence` to use these. This is a mechanical find-replace with no runtime impact.

---

## Architecture

**Option chosen:** Handler-threading via props (Option A). Timeline.tsx owns all drag/priority state and handlers; YearBlock and TaskCard are stateless w.r.t. these interactions.

### New state in Timeline.tsx

```typescript
const [draggingTaskId, setDraggingTaskId] = useState<TaskId | null>(null);
const [dragOverYear, setDragOverYear] = useState<number | null>(null);
const [toast, setToast] = useState<string | null>(null);
```

### New handlers in Timeline.tsx

| Handler | Signature | Responsibility |
|---|---|---|
| `handleDragStart` | `(taskId: TaskId) => void` | Sets `draggingTaskId` |
| `handleDragEnd` | `() => void` | Clears `draggingTaskId` and `dragOverYear` |
| `handleDrop` | `(year: number) => Promise<void>` | Validates deps → PUT → optimistic update or toast |
| `handlePriorityClick` | `(taskId: TaskId) => void` | Cycles priority → optimistic update → PUT |

### New props on YearBlock

```typescript
isDragOver: boolean
onDragOver: () => void
onDragLeave: () => void
onDrop: () => void
onCardDragStart: (taskId: TaskId) => void
onCardDragEnd: () => void
onPriorityClick: (taskId: TaskId) => void
```

### New props on TaskCard

```typescript
draggable: boolean
onDragStart: () => void
onDragEnd: () => void
onPriorityClick: () => void
```

Occurrence cards receive `draggable={false}` per spec.

---

## Drag & Drop

### Data flow

1. `TaskCard` sets `draggable` on its `<article>`. On `dragstart`, writes `task.id` to `dataTransfer` and calls `onDragStart()`.
2. `YearBlock` applies `dragover`/`dragleave`/`drop` to its `.task-list[data-year]` container, forwarding to the Timeline handlers.
3. `handleDrop(year)` validates, updates, and persists.

### Dep validation

```typescript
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
```

**Note:** The spec (§6.5) uses `dependent.endYear ?? dependent.startYear` for the reverse check, but logically the constraint is that the dragged dep must come before the dependent *starts*, so `dep.startYear` is used. Flagged for review.

### Drop outcomes

| Outcome | Effect |
|---|---|
| Same year | No-op, clears drag state |
| Valid year | Optimistic `setTasks` with new `startYear`, then `PUT /api/tasks/:id`; revert on server error |
| Invalid year | Toast with violation message (3s auto-dismiss), brief `year-block--drag-invalid` CSS flash (600ms keyframe) on the target, clear drag state |

### Optimistic revert

On `PUT` failure for a drag: restore original `startYear` in tasks state. For priority click: restore original `priority`.

---

## Priority Dot Cycling

Priority dot renders on all non-idea cards (including those with no priority set).

- No priority → neutral colour (`var(--pico-muted-color)`)
- With priority → existing colour variable

Cycle: `undefined → kritiek → hoog → middel → laag → kritiek`

```typescript
const PRIORITY_CYCLE: Priority[] = ['kritiek', 'hoog', 'middel', 'laag'];

function nextPriority(current: Priority | undefined): Priority {
  if (!current) return 'kritiek';
  return PRIORITY_CYCLE[(PRIORITY_CYCLE.indexOf(current) + 1) % PRIORITY_CYCLE.length]!;
}
```

`handlePriorityClick` in Timeline: optimistic `setTasks` → `PUT /api/tasks/:id` → revert on failure.

In TaskCard: `e.stopPropagation()` on priority dot click to prevent card navigation.

---

## New-Year Drop Zone

A `<div class="new-year-dropzone">` rendered after the `years.map()` in Timeline. Always visible with a subtle dashed border and label "Versleep hier voor nieuw jaar".

- Applies `new-year-dropzone--drag-over` class on `dragover`
- Drop calls `handleDrop(maxYear + 1)` — same validation path as regular year blocks
- No explicit year creation needed: `buildYearItems` and the `maxYear` recalculation handle it automatically

---

## CSS Additions (`public/index.html`)

| Selector | Purpose |
|---|---|
| `.year-block--drag-over` | Green left border + subtle background tint |
| `.year-block--drag-invalid` | Red border flash via `@keyframes`, 600ms one-shot |
| `.new-year-dropzone` | Dashed border, muted label, padding |
| `.new-year-dropzone--drag-over` | Highlighted (green tint, solid border) |
| `.drag-toast` | Fixed bottom-centre pill, dark background, auto-dismissed |
| `.priority-dot` | Add `cursor: pointer`; neutral colour when no priority |

---

## Files Changed

| Action | File | Change |
|---|---|---|
| Modify | `src/shared/types.ts` | Add ID type aliases; update all ID fields |
| Modify | `src/client/views/Timeline.tsx` | Drag state, handlers, new-year drop zone, toast render |
| Modify | `src/client/components/YearBlock.tsx` | DnD props, pass-through to TaskCard, drag highlight class |
| Modify | `src/client/components/TaskCard.tsx` | `draggable`, `onDragStart`, `onDragEnd`, `onPriorityClick`; dot always renders |
| Modify | `public/index.html` | CSS additions |

No new files needed.

---

## Out of Scope (Phase 4b)

- SVG dep lines overlay
- Hover highlighting of dep-ref spans
- ResizeObserver redraw
