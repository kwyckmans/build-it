# Project Requirements

## What It Is

A personal home project planner for two people. Not a commercial product, not distributed. Hosted on a home server. The goal is to plan and track house projects and maintenance over a multi-year horizon, and keep a historical log of work done.

## Core Features

### Timeline View
- Projects displayed grouped by year
- Covers multiple years — both past and future
- Light editing from the UI: mark things done, drag projects between years
- Upcoming work is the primary focus; history is secondary but present

### History Log
- A scrollable record of completed work
- Should feel like a log you can browse, not a task list
- Includes unplanned work (emergency repairs etc.) that was never on the timeline

### Maintenance Schedule
- Recurring tasks with a fixed interval (e.g. annual boiler service)
- Next-due date is derived from last completed + interval — not stored explicitly
- Unified with projects under a single Task type — no separate maintenance concept

## Data Model

```typescript
type Status = "planned" | "in-progress" | "mostly-done" | "done" | "skipped";

type Recurrence =
  | { kind: "once" }
  | { kind: "recurring"; intervalYears: number };

interface FuzzyDate {
  year: number;
  month?: number; // 1-12
}

interface Task {
  id: string;
  title: string;
  description?: string;
  category?: string;           // loose string, e.g. "structural", "hvac"

  startYear: number;
  endYear?: number;            // if spans multiple years

  recurrence: Recurrence;
  estimatedCost?: number;
  currency?: string;

  status: Status;
}

interface HistoryEntry {
  id: string;
  taskId?: string;             // optional — unplanned work has no task
  title: string;               // denormalized — stable even if task is renamed
  completedAt: FuzzyDate;
  actualCost?: number;
  notes?: string;
}

interface AppData {
  tasks: Task[];
  history: HistoryEntry[];
}
```

### Key Design Decisions
- `mostly-done` status captures the common case of a project that's functionally complete but has a loose tail
- `FuzzyDate` avoids false precision on history entries — month is optional
- History entries denormalize the task title so renaming a task doesn't silently change the record
- Unplanned work can be logged as a `HistoryEntry` without a corresponding `Task`
- Recurring maintenance and one-off projects are unified under `Task` — the only difference is the `recurrence` field

## Tech Stack

See `CLAUDE.md` for the full stack and coding conventions. Summary:

- **Runtime:** Bun
- **Language:** TypeScript throughout
- **Frontend:** Preact + JSX + hooks
- **Styling:** Pico CSS baseline, plain CSS with custom properties beyond that
- **Backend:** Minimal hand-rolled Bun HTTP server
- **Data:** JSON file on disk

## Out of Scope (for now)
- Multi-user auth — it's just two people on a home server
- Real-time sync — simultaneous edits are not a concern
- SQLite — JSON on disk is fine to start
- Gantt-style chart — year-grouped list is sufficient
- Drag-to-reorder within a year — nice to have, not planned yet
