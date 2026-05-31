# Next Session

## Done this session

**Phase 6 — Settings, Polish, and UX Hardening** is fully complete.

| File | Status |
|---|---|
| `src/client/utils/i18n.ts` | ✅ +13 strings for Phase 6 |
| `src/client/views/Instellingen.tsx` | ✅ New: settings form, export, import with ConfirmModal |
| `src/client/app.tsx` | ✅ Instellingen wired, offline banner |
| `src/client/views/Timeline.tsx` | ✅ Global empty state + CTA when no tasks |
| `src/client/views/ProjectDetail.tsx` | ✅ Escape navigation, formDirty tracking, unsaved-changes guard |
| `public/index.html` | ✅ Pico CSS pinned to 2.0.6 |
| `README.md` | ✅ New: run, seed, backup, known limitations |

Notable fixes during review:
- `window.history.replaceState` (was shadowed by `HistoryEntry[]` state variable)
- Cancel button in edit form now respects `formDirty` guard (routes through ConfirmModal)
- Stale "Instellingen opgeslagen." banner now clears on any input change

- 66/66 tests pass
- HEAD: 14a6e06

## App status

All six phases from SPEC.md are complete. The app is production-ready for home server deployment.

## Known issues / tech debt

- `dep-ref--bold` applies only to `status === 'gepland'` deps; `bezig` deps get `…` suffix but no bold. Confirm intent.
- `gemist` occurrences render at full opacity — decide if they need distinct styling.
- `⚠ drukke planning` and `+X% inflatie` strings in `YearBlock.tsx` not through `ui` i18n.
- `#/tijdlijn` hash route identifier is Dutch (touches nav, ProjectDetail, YearBlock — cross-cutting).
- `tijdlijnHorizon` / `inflatiePercentage` on `Settings` type still Dutch (data migration required to rename).
- Several inline Dutch strings in `Geschiedenis.tsx`, `Onderhoud.tsx`, `Instellingen.tsx` not routed through `ui` — minor inconsistency, same pattern as YearBlock.tsx.
- DepLines stagger formula `8 + idx * 7` will overflow 40px gutter at 5+ simultaneous cross-year deps (unlikely in practice).
- `beforeunload` handler does not set `e.returnValue = ''` — fine for modern Chrome/Firefox but some older browsers may not show the native confirmation dialog.

## How to start

```bash
bun run scripts/seed.ts   # ensure data/app.json is populated
bun dev                    # server + bundler on http://localhost:3000
```
