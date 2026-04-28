# Next Session

## What was completed

**Phase 2 — Timeline view (read-only)** is fully done (12 commits, 59 tests passing).

| File | Status |
|---|---|
| `package.json` | ✅ `dev` script runs bundler + server; `build` script added |
| `public/index.html` | ✅ Priority CSS vars, all component CSS classes |
| `public/assets/.gitkeep` | ✅ Output dir tracked |
| `src/client/utils/i18n.ts` | ✅ All Dutch label maps, `getStatusLabel`, `ui` object |
| `src/client/utils/datum.ts` | ✅ `formatFuzzyDate` |
| `src/client/utils/inflatie.ts` | ✅ `inflatieData`, `formatEur` (7 tests) |
| `src/client/utils/duur.ts` | ✅ `parseDuur`, `spanWarning`, UNIT_DAYS lookup (22 tests) |
| `src/client/utils/herhaling.ts` | ✅ `expandRecurring`, `VirtualOccurrence`, `OccurrenceStatus` (12 tests) |
| `src/client/index.tsx` | ✅ Preact entry point |
| `src/client/app.tsx` | ✅ Hash router + nav tabs |
| `src/client/components/TaskCard.tsx` | ✅ All visual features |
| `src/client/components/YearBlock.tsx` | ✅ Cost totals, span warnings, card grid |
| `src/client/views/Tijdlijn.tsx` | ✅ Fetch, expand recurring, sort, render year blocks |
| `src/server/storage.ts` | ✅ Backup filenames now include ms+seq for uniqueness |

## What to do next

**Phase 3a — Project detail foundation.** See `SPEC.md §10 Phase 3a` for full task list.

Goal: read/edit/create a task with core fields. No subtasks, no deps, no mark-done yet.

Tasks in Phase 3a:
1. `src/client/components/ConfirmModal.tsx` — reusable confirmation dialog
2. `src/client/views/ProjectDetail.tsx` — fetch single task, read mode, edit mode with core fields, save/delete
3. Navigation wiring: card click on timeline → `/#/project/:id`
4. "Taak toevoegen" button per year on timeline → `/#/project/nieuw?startYear=YYYY`
5. "← Terug naar tijdlijn" link

## Known issues / tech debt to address in Phase 3

- **`TimelineItem` type** is exported from `src/client/views/Tijdlijn.tsx` and imported by `src/client/components/YearBlock.tsx` — inverted view→component dependency. Relocate to `src/client/utils/herhaling.ts` at the start of Phase 3 before the dependency graph deepens.
- **`dep-ref--bold`** applies only to `status === 'gepland'` deps; spec §6.4 implies `bezig` should also be bold (it gets the `…` suffix but no bold). Confirm intent before Phase 3b.
- **`gemist` occurrences** render at full opacity with only a status badge — no extra visual treatment. Decide if they need distinct styling (amber tint, strikethrough) in Phase 3b.
- **`⚠ drukke planning`** and **`+X% inflatie`** strings in `YearBlock.tsx` are not routed through `ui` (i18n). Minor inconsistency.

## How to start

```bash
bun run scripts/seed.ts   # ensure data/app.json is populated
bun dev                    # server + bundler on http://localhost:3000
```

Read `SPEC.md §10 Phase 3a` fully before starting.

## Notes

- The one storage test that previously timed out is now fixed (ms+seq suffix in backup filenames).
- `data/app.json` is gitignored — re-run seed on a fresh checkout.
- Subagent commits in this session were on the main branch directly (no GPG signing issues, TTY was available).
