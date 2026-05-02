# Next Session

## Done this session

**Phase 4a — Timeline interactions** and **Phase 4b — Dependency lines** are fully complete.

### Phase 4a (completed earlier)
- Drag cards between years, dep validation on drag
- New-year drop zone
- Priority dot always visible, click to cycle
- Named ID type aliases (TaskId, HistoryEntryId, etc.)
- CSS: drag-drop targets, priority dot cursor, new-year zone, toast

### Phase 4b — SVG dependency lines (this session)

| File | Status |
|---|---|
| `public/index.html` | ✅ Renamed `.tijdlijn`→`.timeline`, 40px left gutter, `.dep-lines`, `.task-card--highlighted` |
| `src/client/components/TaskCard.tsx` | ✅ `data-task-id` on article, `data-dep-for` on dep-ref spans |
| `src/client/components/DepLines.tsx` | ✅ New: SVG overlay, DOM measurement, staggered rails, ResizeObserver, hover delegation |
| `src/client/views/Timeline.tsx` | ✅ `containerRef`, `<DepLines>` render, class renamed |

- 59/59 tests pass
- HEAD: f13d2e8

## What to do next

Check `SPEC.md` for remaining phases. Candidates:
- Phase 5: Settings / Instellingen view
- Phase 5: Maintenance / Onderhoud view  
- Phase 5: History tab / Geschiedenis
- Any remaining TODOs from Phase 3b (subtasks, mark-done improvements)

## Known issues / tech debt

- `dep-ref--bold` applies only to `status === 'gepland'` deps; `bezig` deps get `…` suffix but no bold. Confirm intent.
- `gemist` occurrences render at full opacity — decide if they need distinct styling (amber tint, strikethrough).
- `⚠ drukke planning` and `+X% inflatie` strings in `YearBlock.tsx` are not routed through `ui` (i18n). Minor inconsistency.
- DepLines stagger formula `8 + idx * 7` will overflow the 40px gutter at 5+ simultaneous cross-year deps (personal planner, unlikely in practice).
- `#/tijdlijn` hash route still uses Dutch identifier (out of scope for 4b per spec; touches nav, ProjectDetail, YearBlock).
- `tijdlijnHorizon` / `inflatiePercentage` on `Settings` type still Dutch (data migration required to rename).

## How to start

```bash
bun run scripts/seed.ts   # ensure data/app.json is populated
bun dev                    # server + bundler on http://localhost:3000
```

Read `SPEC.md` for next phase scope before starting.
