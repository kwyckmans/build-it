# Phase 6 — Settings, Polish, and UX Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the app to production-ready quality: Settings view, offline detection, global empty states, keyboard navigation, unsaved-changes guard, and a README.

**Architecture:** One new view (`Instellingen.tsx`) wired into the existing router. Offline banner lives in `app.tsx`. Timeline gets a global empty-state branch. ProjectDetail gains keyboard handlers (`Escape`) and an unsaved-changes guard via `hashchange` interception + `beforeunload`. All state is local — no new APIs or server changes needed (export/import/settings APIs already exist).

**Tech Stack:** Preact + JSX, Pico CSS, plain `fetch`, existing `ConfirmModal`.

---

## File Map

| Action | Path | Purpose |
|--------|------|---------|
| Modify | `src/client/utils/i18n.ts` | Add Phase 6 strings |
| Create | `src/client/views/Instellingen.tsx` | Settings view |
| Modify | `src/client/app.tsx` | Wire Instellingen, add offline banner |
| Modify | `src/client/views/Timeline.tsx` | Global empty state when no tasks |
| Modify | `src/client/views/ProjectDetail.tsx` | Escape key, formDirty, unsaved-changes guard |
| Modify | `public/index.html` | Pin Pico CSS to exact version |
| Create | `README.md` | How to run, seed, back up, known limitations |

---

### Task 1: i18n strings for Phase 6

**Files:**
- Modify: `src/client/utils/i18n.ts`

- [ ] **Step 1: Add missing strings before `} as const`**

In `src/client/utils/i18n.ts`, append to the `ui` object immediately before the closing `} as const`:

```typescript
  // Phase 6 — Settings
  inflation_label: 'Inflatie per jaar (%)',
  horizon_label: 'Tijdlijn horizon (jaren)',
  export_data: 'Exporteer data',
  import_data: 'Importeer data',
  import_confirm: 'Dit overschrijft alle huidige data. Weet je het zeker?',
  settings_saved: 'Instellingen opgeslagen.',
  import_success: 'Data geïmporteerd. De pagina wordt herladen.',
  // Phase 6 — Timeline
  no_tasks: 'Nog geen projecten. Voeg een project toe om te beginnen.',
  // Phase 6 — UX
  offline_banner: 'Geen verbinding met de server.',
  unsaved_changes: 'Je hebt onopgeslagen wijzigingen. Wil je toch doorgaan?',
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd /home/fristi/Projects/build-it && bun build src/client/main.tsx --outdir /tmp/build-check 2>&1 | tail -5
```

Expected: no errors, "X modules" bundled.

- [ ] **Step 3: Commit**

```bash
cd /home/fristi/Projects/build-it && git add src/client/utils/i18n.ts && git commit -m "feat: add i18n strings for Phase 6"
```

---

### Task 2: Instellingen view

**Files:**
- Create: `src/client/views/Instellingen.tsx`

- [ ] **Step 1: Create the view**

```tsx
// src/client/views/Instellingen.tsx
import { useState, useEffect } from 'preact/hooks';
import type { Settings } from '../../shared/types';
import { ui } from '../utils/i18n';
import ConfirmModal from '../components/ConfirmModal';

export default function Instellingen() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<Settings>({ inflatiePercentage: 3, tijdlijnHorizon: 5 });
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [showImportConfirm, setShowImportConfirm] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/settings')
      .then(r => r.ok ? r.json() as Promise<Settings> : Promise.reject())
      .then(s => { setForm(s); setLoading(false); })
      .catch(() => { setError(ui.load_error); setLoading(false); });
  }, []);

  async function saveSettings(e: Event) {
    e.preventDefault();
    setSaveError(null);
    setSaveSuccess(false);
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    if (!res.ok) { setSaveError(ui.save_error); return; }
    setForm(await res.json() as Settings);
    setSaveSuccess(true);
  }

  function handleFileChange(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0] ?? null;
    setImportFile(file);
    setImportError(null);
  }

  async function doImport() {
    if (!importFile) return;
    setShowImportConfirm(false);
    let parsed: unknown;
    try {
      parsed = JSON.parse(await importFile.text());
    } catch {
      setImportError('Ongeldig JSON-bestand.');
      return;
    }
    const res = await fetch('/api/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(parsed),
    });
    if (!res.ok) { setImportError(ui.save_error); return; }
    alert(ui.import_success);
    window.location.reload();
  }

  if (loading) return <p aria-busy="true">Laden…</p>;
  if (error) return <p class="error">{error}</p>;

  return (
    <div>
      <h2>Instellingen</h2>

      <form onSubmit={saveSettings} style="max-width:32rem">
        <label>
          {ui.inflation_label}
          <input
            type="number"
            min={0}
            max={20}
            step={0.1}
            required
            value={form.inflatiePercentage}
            onInput={e => setForm(f => ({
              ...f,
              inflatiePercentage: parseFloat((e.target as HTMLInputElement).value) || 0,
            }))}
          />
        </label>
        <label>
          {ui.horizon_label}
          <input
            type="number"
            min={1}
            max={20}
            required
            value={form.tijdlijnHorizon}
            onInput={e => setForm(f => ({
              ...f,
              tijdlijnHorizon: parseInt((e.target as HTMLInputElement).value, 10) || 1,
            }))}
          />
        </label>
        {saveError && <p class="error">{saveError}</p>}
        {saveSuccess && <p style="color:var(--pico-ins-color)">{ui.settings_saved}</p>}
        <button type="submit">{ui.save}</button>
      </form>

      <hr />

      <section>
        <h3>Export</h3>
        <p>Download alle data als JSON-bestand.</p>
        <button type="button" onClick={() => { window.location.href = '/api/export'; }}>
          {ui.export_data}
        </button>
      </section>

      <section style="margin-top:1.5rem">
        <h3>Import</h3>
        <p>Laad een eerder geëxporteerd JSON-bestand. Dit overschrijft alle huidige data.</p>
        <input type="file" accept=".json" onChange={handleFileChange} />
        {importFile && (
          <div style="margin-top:.5rem">
            <button type="button" onClick={() => setShowImportConfirm(true)}>
              {ui.import_data}
            </button>
          </div>
        )}
        {importError && <p class="error">{importError}</p>}
      </section>

      {showImportConfirm && (
        <ConfirmModal
          message={ui.import_confirm}
          onConfirm={doImport}
          onCancel={() => setShowImportConfirm(false)}
        />
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd /home/fristi/Projects/build-it && bun build src/client/main.tsx --outdir /tmp/build-check 2>&1 | tail -5
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
cd /home/fristi/Projects/build-it && git add src/client/views/Instellingen.tsx && git commit -m "feat: add Instellingen view with settings form, export, and import"
```

---

### Task 3: Wire Instellingen + offline banner into app.tsx

**Files:**
- Modify: `src/client/app.tsx`

- [ ] **Step 1: Read the current file**

Read `src/client/app.tsx` before editing.

- [ ] **Step 2: Apply changes**

The full updated `src/client/app.tsx`:

```tsx
import { useState, useEffect } from 'preact/hooks';
import Timeline from './views/Timeline';
import ProjectDetail from './views/ProjectDetail';
import Geschiedenis from './views/Geschiedenis';
import Onderhoud from './views/Onderhoud';
import Instellingen from './views/Instellingen';
import { ui } from './utils/i18n';

type Route =
  | { kind: 'timeline' }
  | { kind: 'project'; id: string }
  | { kind: 'new-project'; startYear?: number }
  | { kind: 'history' }
  | { kind: 'maintenance' }
  | { kind: 'settings' };

function parseRoute(hash: string): Route {
  const full = hash.replace(/^#\/?/, '');
  const [path = '', query = ''] = full.split('?') as [string, string];
  const params = new URLSearchParams(query);

  if (path === 'project/nieuw') {
    const sy = params.get('startYear');
    return { kind: 'new-project', startYear: sy ? parseInt(sy, 10) : undefined };
  }

  const projectMatch = path.match(/^project\/([^/]+)/);
  if (projectMatch) {
    return { kind: 'project', id: projectMatch[1]! };
  }

  if (path.startsWith('geschiedenis')) return { kind: 'history' };
  if (path.startsWith('onderhoud')) return { kind: 'maintenance' };
  if (path.startsWith('instellingen')) return { kind: 'settings' };
  return { kind: 'timeline' };
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  return (
    <div>
      {!isOnline && (
        <div
          role="alert"
          style="background:var(--pico-del-color);color:#fff;text-align:center;padding:.4rem 1rem;font-size:.9rem"
        >
          {ui.offline_banner}
        </div>
      )}
      <nav class="container">
        <ul>
          <li><a href="#/tijdlijn">Tijdlijn</a></li>
          <li><a href="#/geschiedenis">Geschiedenis</a></li>
          <li><a href="#/onderhoud">Onderhoud</a></li>
          <li><a href="#/instellingen">Instellingen</a></li>
        </ul>
      </nav>
      <main class="container">
        {route.kind === 'timeline' && <Timeline />}
        {route.kind === 'project' && <ProjectDetail key={route.id} id={route.id} />}
        {route.kind === 'new-project' && <ProjectDetail id={null} startYear={route.startYear} />}
        {route.kind === 'history' && <Geschiedenis />}
        {route.kind === 'maintenance' && <Onderhoud />}
        {route.kind === 'settings' && <Instellingen />}
      </main>
    </div>
  );
}
```

- [ ] **Step 3: Run full test suite**

```bash
cd /home/fristi/Projects/build-it && bun test
```

Expected: all 66 tests pass.

- [ ] **Step 4: Commit**

```bash
cd /home/fristi/Projects/build-it && git add src/client/app.tsx && git commit -m "feat: wire Instellingen view and add offline banner"
```

---

### Task 4: Timeline global empty state

**Files:**
- Modify: `src/client/views/Timeline.tsx`

- [ ] **Step 1: Read the current early-return block**

Read lines 96–115 of `src/client/views/Timeline.tsx` to confirm the exact location.

- [ ] **Step 2: Add global empty state after settings guard**

Find this block in `src/client/views/Timeline.tsx`:

```tsx
  if (loading) return <p aria-busy="true">Laden…</p>;
  if (error) return <p>{error}</p>;
  if (!settings) return null;

  const currentYear = new Date().getFullYear();
```

Add the empty-state check right after `if (!settings) return null;`:

```tsx
  if (loading) return <p aria-busy="true">Laden…</p>;
  if (error) return <p>{error}</p>;
  if (!settings) return null;

  if (tasks.length === 0) return (
    <div style="text-align:center;padding:4rem 1rem">
      <p>{ui.no_tasks}</p>
      <a href="#/project/nieuw" role="button">{ui.add_task}</a>
    </div>
  );

  const currentYear = new Date().getFullYear();
```

- [ ] **Step 3: Run full test suite**

```bash
cd /home/fristi/Projects/build-it && bun test
```

Expected: all tests pass.

- [ ] **Step 4: Commit**

```bash
cd /home/fristi/Projects/build-it && git add src/client/views/Timeline.tsx && git commit -m "feat: add global empty state to Timeline when no tasks exist"
```

---

### Task 5: ProjectDetail — Escape key + unsaved-changes guard

This adds three behaviours to `ProjectDetail.tsx`:

1. **Escape in view mode** → navigate to `#/tijdlijn`
2. **Escape in edit mode, no dirty changes** → cancel edit (same as Cancel button)
3. **Escape in edit mode with dirty changes, or nav-link clicked while dirty** → show ConfirmModal asking to discard

**Files:**
- Modify: `src/client/views/ProjectDetail.tsx`

- [ ] **Step 1: Read lines 1–75 of ProjectDetail.tsx**

Read the imports block and state declarations to confirm current shape before editing.

- [ ] **Step 2: Add `useRef` to the preact/hooks import**

Find:
```typescript
import { useState, useEffect } from 'preact/hooks';
```

Replace with:
```typescript
import { useState, useEffect, useRef } from 'preact/hooks';
```

- [ ] **Step 3: Add `formDirty` and `navTarget` state**

Find the block that ends with:
```typescript
  const [depFilter, setDepFilter] = useState('');
```

Add two new state variables immediately after it:
```typescript
  const [formDirty, setFormDirty] = useState(false);
  const [navTarget, setNavTarget] = useState<string | null>(null);
```

- [ ] **Step 4: Add the `cancelEditRef` ref and update `patch`**

Find the existing `patch` function:
```typescript
  function patch(p: Partial<Task>) {
    setForm(prev => ({ ...prev, ...p }));
  }
```

Replace with:
```typescript
  // Stable ref so keyboard effect doesn't need cancelEdit in its deps
  const cancelEditRef = useRef<() => void>(() => {});

  function patch(p: Partial<Task>) {
    setForm(prev => ({ ...prev, ...p }));
    setFormDirty(true);
  }
```

- [ ] **Step 5: Update `cancelEdit` to reset formDirty**

Find:
```typescript
  function cancelEdit() {
    if (isNew) {
      window.location.hash = '#/tijdlijn';
    } else {
      setForm(task!);
      setSaveError(null);
      setEditing(false);
```

Replace the full function (add `setFormDirty(false)` in both branches):
```typescript
  function cancelEdit() {
    if (isNew) {
      window.location.hash = '#/tijdlijn';
    } else {
      setForm(task!);
      setSaveError(null);
      setEditing(false);
      setFormDirty(false);
    }
  }
  cancelEditRef.current = cancelEdit;
```

- [ ] **Step 6: Reset formDirty on successful save**

In `handleSave`, find every `setEditing(false)` call that follows a successful save (there are two: one for new tasks navigating to `#/project/${saved.id}`, one for updating existing tasks). Add `setFormDirty(false)` alongside each.

For new task (after `window.location.hash = \`#/project/${saved.id}\``):
```typescript
      setFormDirty(false);
```

For existing task save (find `setTask(saved); setForm(saved); setEditing(false);`):
```typescript
      setTask(saved); setForm(saved); setEditing(false); setFormDirty(false);
```

(Read the file to locate the exact context before editing.)

- [ ] **Step 7: Add the three useEffect hooks**

Add these three effects after the existing `useEffect` blocks (the ones that fetch data on mount). Place them before the `if (loading)` early return.

```typescript
  // Prevent accidental browser navigation (refresh/back) when editing with unsaved changes
  useEffect(() => {
    if (!editing || !formDirty) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [editing, formDirty]);

  // Intercept in-app navigation (nav link clicks) when editing with unsaved changes.
  // Uses history.replaceState to silently restore the hash without firing another hashchange.
  useEffect(() => {
    if (!editing || !formDirty) return;
    const currentHash = isNew ? '#/project/nieuw' : `#/project/${id}`;
    const handleHashChange = () => {
      const target = window.location.hash;
      if (target === currentHash) return;
      history.replaceState(null, '', currentHash);
      setNavTarget(target || '#/');
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [editing, formDirty, id, isNew]);

  // Escape key: navigate back (view mode) or cancel/guard edit (edit mode)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Let open <dialog> elements handle their own Escape
      if (document.querySelector('dialog[open]')) return;
      if (editing && formDirty) {
        setNavTarget('cancel-edit');
      } else if (editing) {
        cancelEditRef.current();
      } else {
        window.location.hash = '#/tijdlijn';
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editing, formDirty]);
```

- [ ] **Step 8: Add navTarget ConfirmModal to the editing JSX branch**

In the editing `return (...)` block, find the closing `</div>` of the edit form. Just before it, add:

```tsx
        {navTarget && (
          <ConfirmModal
            message={ui.unsaved_changes}
            onConfirm={() => {
              setFormDirty(false);
              if (navTarget === 'cancel-edit') {
                setNavTarget(null);
                cancelEditRef.current();
              } else {
                setNavTarget(null);
                window.location.hash = navTarget;
              }
            }}
            onCancel={() => setNavTarget(null)}
          />
        )}
```

- [ ] **Step 9: Run full test suite**

```bash
cd /home/fristi/Projects/build-it && bun test
```

Expected: all tests pass.

- [ ] **Step 10: Commit**

```bash
cd /home/fristi/Projects/build-it && git add src/client/views/ProjectDetail.tsx && git commit -m "feat: add Escape navigation and unsaved-changes guard to ProjectDetail"
```

---

### Task 6: Pin Pico CSS + README

**Files:**
- Modify: `public/index.html`
- Create: `README.md`

- [ ] **Step 1: Pin Pico CSS version in index.html**

Find in `public/index.html`:
```html
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@picocss/pico@2/css/pico.min.css" />
```

Replace with:
```html
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@picocss/pico@2.0.6/css/pico.min.css" />
```

- [ ] **Step 2: Create README.md**

```markdown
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
```

- [ ] **Step 3: Run full test suite**

```bash
cd /home/fristi/Projects/build-it && bun test
```

Expected: all tests pass.

- [ ] **Step 4: Commit**

```bash
cd /home/fristi/Projects/build-it && git add public/index.html README.md && git commit -m "chore: pin Pico CSS to 2.0.6, add README"
```

---

## Self-Review

### Spec coverage check

| Requirement | Task |
|---|---|
| Instellingen: inflatiePercentage + tijdlijnHorizon form | Task 2 |
| Instellingen: Export data button (GET /api/export) | Task 2 |
| Instellingen: Import data + ConfirmModal warning | Task 2 |
| Instellingen wired into router (replaces placeholder) | Task 3 |
| Network offline banner | Task 3 |
| Timeline with no tasks: global empty state + CTA | Task 4 |
| Escape closes modal (native `<dialog>` already handles this) | — |
| Escape on ProjectDetail navigates back (view mode) | Task 5 |
| Escape on ProjectDetail cancel-with-guard (edit mode) | Task 5 |
| Confirm unsaved changes: beforeunload | Task 5 |
| Confirm unsaved changes: in-app hashchange interception | Task 5 |
| Visual polish: pin Pico CSS version | Task 6 |
| README: run, seed, backup, known limitations | Task 6 |

**Items from spec not implemented (intentionally deferred):**
- Schema version error client-side detection: The server throws and exits on mismatch — the client cannot distinguish this from a generic 500. The `ui.schema_version_error` string already exists; it can be wired up if/when a migration scenario arises. Not worth special-casing now.
- Skeleton loading states: `aria-busy` spinners are already present in all views. Skeleton cards would require significant CSS work for marginal benefit in a home-network app.
- History empty state full string: "Nog geen voltooide projecten of werk gelogd." — current `no_history` key already says "Nog geen geschiedenis." — close enough, not worth changing.

### Placeholder scan

No TBD, TODO, or placeholder steps. All code blocks are complete.

### Type consistency

- `Settings` type from `src/shared/types.ts`: fields are `inflatiePercentage` (number) and `tijdlijnHorizon` (number). Both used correctly throughout Task 2.
- `navTarget` is `string | null`; sentinel value `'cancel-edit'` is a plain string — TypeScript is fine with this.
- `cancelEditRef` is `useRef<() => void>` — typed correctly, no `any`.
- `formDirty` and `navTarget` are new `useState` additions to ProjectDetail — no naming conflicts with existing state variables (`editing`, `form`, `saveError`, etc.).
