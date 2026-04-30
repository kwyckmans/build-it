export type TaskId = string;
export type HistoryEntryId = string;
export type SubtaskId = string;
export type VirtualId = string; // format: `${TaskId}:${year}`

export type Status =
  | "gepland"
  | "bezig"
  | "grotendeels-klaar"
  | "gedaan"
  | "overgeslagen"
  | "idee";

export type Priority = "kritiek" | "hoog" | "middel" | "laag";

export type Execution = "zelf" | "aannemer" | "gemengd";

export type Recurrence =
  | { kind: "eenmalig" }
  | { kind: "terugkerend"; intervalJaar: number };

export interface FuzzyDate {
  jaar: number;
  maand?: number; // 1–12
}

export interface Subtask {
  id: SubtaskId;
  label: string;
  done: boolean;
}

export interface Task {
  id: TaskId;           // no ":" — virtualId format uses taskId:year
  title: string;
  description?: string;
  category?: string;

  startYear: number;
  endYear?: number;     // must be >= startYear if set

  recurrence: Recurrence;
  estimatedCost?: number; // in current-year (CURRENT_YEAR) EUR
  currency: string;       // always "EUR" for now

  status: Status;
  priority?: Priority;
  execution?: Execution;
  estimatedDuration?: string;

  dependsOn?: TaskId[];  // task IDs; must not create cycles
  subtasks?: Subtask[];
}

export interface HistoryEntry {
  id: HistoryEntryId;
  taskId?: TaskId;
  title: string;
  completedAt: FuzzyDate;
  estimatedCostBase?: number;     // task.estimatedCost at time of completion
  estimatedCostAdjusted?: number; // estimatedCostBase inflated to completedAt.jaar
  actualCost?: number;
  notes?: string;
}

export interface Settings {
  inflatiePercentage: number; // 0–20, default 3
  tijdlijnHorizon: number;    // 1–20 years, default 5
}

export interface AppData {
  schemaVersion: number;
  tasks: Task[];
  history: HistoryEntry[];
  settings: Settings;
}
