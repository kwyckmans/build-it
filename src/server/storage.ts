import {
  readFileSync,
  writeFileSync,
  existsSync,
  renameSync,
  readdirSync,
  unlinkSync,
  mkdirSync,
} from 'node:fs';
import type { AppData } from '../shared/types';

const SCHEMA_VERSION = 1;
let backupSeq = 0;

function getDataDir(): string {
  return process.env.DATA_DIR ?? 'data';
}

function getDataPath(): string {
  return `${getDataDir()}/app.json`;
}

export function defaultData(): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    tasks: [],
    history: [],
    settings: {
      inflatiePercentage: 3,
      tijdlijnHorizon: 5,
    },
  };
}

export function readData(): AppData {
  const path = getDataPath();
  if (!existsSync(path)) {
    return defaultData();
  }
  const raw = JSON.parse(readFileSync(path, 'utf-8')) as AppData;
  if (raw.schemaVersion !== SCHEMA_VERSION) {
    throw new Error(
      `Schema version mismatch: expected ${SCHEMA_VERSION}, got ${raw.schemaVersion}. ` +
      `Maak een back-up en werk de app bij.`
    );
  }
  return raw;
}

export function writeData(data: AppData): void {
  const dir = getDataDir();
  const path = getDataPath();
  const tmp = `${path}.tmp`;

  mkdirSync(dir, { recursive: true });
  writeFileSync(tmp, JSON.stringify(data, null, 2));

  if (existsSync(path)) {
    const now = new Date();
    const pad = (n: number, w = 2) => String(n).padStart(w, '0');
    // seq suffix makes filenames unique even when multiple writes land in the same millisecond
    const seq = String(backupSeq++).padStart(4, '0');
    const ts = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}${pad(now.getMilliseconds(), 3)}-${seq}`;
    writeFileSync(`${path}.bak.${ts}`, readFileSync(path));
    pruneBackups(dir);
  }

  renameSync(tmp, path);
}

function pruneBackups(dir: string): void {
  const backups = readdirSync(dir)
    .filter(f => f.startsWith('app.json.bak.'))
    .sort()
    .reverse(); // newest first — filename encodes timestamp lexicographically

  for (const name of backups.slice(5)) {
    unlinkSync(`${dir}/${name}`);
  }
}
