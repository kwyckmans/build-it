# Huisplanner

Personal home project planner for two people. Tracks projects, maintenance schedules, and completed work with inflation-adjusted cost estimates.

## Requirements

- [Bun](https://bun.sh) v1.x

## Running

```bash
bun install
bun dev
```

Opens on <http://localhost:3000>. To use a different port:

```bash
PORT=8080 bun dev
```

## Seeding sample data

```bash
bun run scripts/seed.ts
```

This overwrites `data/app.json` with sample projects, history, and settings.

## Data storage

All data is stored in `data/app.json`. The server reads and writes this file atomically on every request. There is no database.

## Backing up

Export from the app: **Instellingen → Exporteer data** downloads `app.json`.

To back up manually:
```bash
cp data/app.json data/app.backup-$(date +%Y%m%d).json
```

## Importing data

**Instellingen → Importeer data** — select a previously exported `app.json`. This overwrites all current data.

## Known limitations

- **Last-write-wins on concurrent edits.** If two browsers save the same task simultaneously, one save overwrites the other silently. For a two-person household this is acceptable; coordinate editing by convention.
- **No authentication.** The server listens on all interfaces — only expose it on a trusted home network.
- **No undo.** Deleted tasks and history entries are gone immediately. Use Export to take a snapshot before bulk changes.
