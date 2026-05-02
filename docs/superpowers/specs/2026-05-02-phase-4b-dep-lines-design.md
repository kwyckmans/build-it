# Phase 4b — Dependency Lines Design

**Date:** 2026-05-02  
**Status:** Approved

## Goal

Render an SVG overlay on the timeline showing dependency relationships as staggered vertical rails. Hovering a `↳ na:` span highlights the referenced card and emphasises the corresponding rail.

## Decisions made

- **Line style:** Staggered left rails (not bezier curves). Each dep pair gets its own vertical rail with 7px horizontal stagger, starting at x=8. Cleaner with multiple deps converging on one card.
- **Visibility:** Lines always visible (muted at rest), emphasised on hover.
- **Virtual occurrences:** No dep lines for recurring task occurrences — only one-off tasks participate.
- **Same-year deps:** No SVG line drawn; the `↳ na:` text is sufficient.
- **CSS class rename:** `.tijdlijn` → `.timeline` included in this phase (Dutch identifier).

## Architecture

`DepLines.tsx` owns all dep-viz logic: DOM measurement, SVG rendering, hover event delegation, and card highlighting. No prop changes to YearBlock. Timeline.tsx provides a `containerRef` and renders `<DepLines>` as the first child of the container div.

## Files

| Action | File | Purpose |
|---|---|---|
| New | `src/client/components/DepLines.tsx` | SVG overlay, measurement, hover |
| Modify | `src/client/views/Timeline.tsx` | Add `containerRef`, render `<DepLines>`, rename class |
| Modify | `src/client/components/TaskCard.tsx` | Add `data-task-id` on `<article>`, `data-dep-for={dep.id}` on `↳` spans |
| Modify | `public/index.html` | CSS: `.timeline` rename, gutter, dep-lines, highlight |

## Layout

`.timeline` (renamed from `.tijdlijn`) gets `position: relative; padding-left: 2.5rem`. This creates a 40px left gutter where rails run without overlapping cards. The SVG is `position: absolute; top: 0; left: 0; width: 100%` with height set in JS to `container.scrollHeight` to cover the full scrollable timeline, not just the viewport.

## Line geometry

**Pair collection:** `tasks.flatMap(t => (t.dependsOn ?? []).map(depId => ({ from: depId, to: t.id })))`.  
- `from` = prerequisite task (earlier year, higher on page) — small dot (r=3)  
- `to` = dependent task (later year, lower on page) — large dot (r=5)

**Filtering:**
- Skip if either task's card is absent from the DOM (outside visible year range)
- Skip if `fromTask.startYear === toTask.startYear` (same-year — text suffices)

**Stagger:** Sort pairs by `(fromTask.startYear asc, fromId asc)` for deterministic ordering. Rail x = `8 + index * 7`.

**y-coordinates:** Use the vertical midpoint of each card relative to the container:
- `y = card.getBoundingClientRect().top - container.getBoundingClientRect().top + card.getBoundingClientRect().height / 2`

## DepLines component internals

```
State:
  lines: LineSpec[]        // computed geometry
  svgHeight: number        // container.scrollHeight
  hoveredPair: { depId: TaskId; taskId: TaskId } | null

LineSpec = {
  x: number; y1: number; y2: number;
  fromId: TaskId; toId: TaskId;
}

Render timing:
  useLayoutEffect(() => { requestAnimationFrame(measure); }, [tasks])
  useEffect — ResizeObserver on container → requestAnimationFrame(measure)

Hover:
  useEffect — event delegation (mouseover/mouseout) on container
    mouseover: target.closest('[data-dep-for]') → read data-dep-for + closest [data-task-id]
    → setHoveredPair({ depId, taskId })
  useEffect — imperative highlight on hoveredPair change:
    clear previous .task-card--highlighted
    if hoveredPair: querySelector('[data-task-id="${depId}"]').classList.add(...)
```

## CSS additions

```css
/* Rename */
.timeline { padding-top: 1rem; position: relative; padding-left: 2.5rem; }

/* SVG overlay */
.dep-lines { position: absolute; top: 0; left: 0; width: 100%; pointer-events: none; }

/* Hover highlight on referenced card */
.task-card--highlighted {
  border-color: var(--priority-hoog) !important;
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--priority-hoog) 25%, transparent);
}
```

SVG lines at rest: `stroke: var(--pico-muted-color)` at 40% opacity, 1.5px.  
SVG lines hovered (matching pair): full opacity, 2px stroke.

## Data attributes added to existing components

`TaskCard.tsx`:
- `<article data-task-id={task.id} ...>` 
- Each `↳` dep-ref span: `<span data-dep-for={dep.id} ...>`

## Out of scope

- Renaming the `#/tijdlijn` hash route (touches nav, ProjectDetail, YearBlock — separate cleanup)
- Renaming `tijdlijnHorizon` / `inflatiePercentage` on `Settings` (data migration required)
- Dep lines on virtual occurrences (deferred)
- Same-year dep lines (text suffices)
