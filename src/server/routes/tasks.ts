import { readData, writeData } from '../storage';
import type { Task } from '../../shared/types';

function generateId(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function hasCycle(
  taskId: string,
  dependsOn: string[],
  allTasks: Task[]
): boolean {
  const adj = new Map<string, string[]>();
  for (const t of allTasks) {
    adj.set(t.id, t.dependsOn ?? []);
  }
  adj.set(taskId, dependsOn);

  const visited = new Set<string>();
  const stack = [...dependsOn];

  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === taskId) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    for (const dep of adj.get(current) ?? []) {
      stack.push(dep);
    }
  }
  return false;
}

export function validateTask(
  task: Partial<Task>,
  allTasks: Task[],
  taskId?: string
): string | null {
  if (
    task.endYear !== undefined &&
    task.startYear !== undefined &&
    task.endYear < task.startYear
  ) {
    return 'eindjaar moet groter of gelijk zijn aan startjaar';
  }
  if (task.estimatedCost !== undefined && task.estimatedCost < 0) {
    return 'geschatte kosten mogen niet negatief zijn';
  }
  if (task.dependsOn && task.dependsOn.length > 0) {
    const knownIds = new Set(allTasks.map(t => t.id));
    for (const depId of task.dependsOn) {
      if (!knownIds.has(depId)) {
        return `afhankelijkheid '${depId}' bestaat niet`;
      }
    }
    if (taskId && hasCycle(taskId, task.dependsOn, allTasks)) {
      return 'Kan afhankelijkheid niet toevoegen: dit zou een kringverwijzing veroorzaken.';
    }
  }
  return null;
}

export async function handleTasks(
  req: Request,
  id: string | undefined
): Promise<Response> {
  const data = readData();

  if (!id) {
    if (req.method === 'GET') {
      return json(data.tasks);
    }
    if (req.method === 'POST') {
      const body = (await req.json()) as Omit<Task, 'id'>;
      const newTask: Task = { ...body, id: generateId() };
      const error = validateTask(newTask, data.tasks, newTask.id);
      if (error) return json({ error }, 400);
      data.tasks.push(newTask);
      writeData(data);
      return json(newTask, 201);
    }
    return json({ error: 'Methode niet toegestaan' }, 405);
  }

  const idx = data.tasks.findIndex(t => t.id === id);

  if (req.method === 'GET') {
    if (idx === -1) return json({ error: 'Niet gevonden' }, 404);
    return json(data.tasks[idx]);
  }

  if (req.method === 'PUT') {
    if (idx === -1) return json({ error: 'Niet gevonden' }, 404);
    const body = (await req.json()) as Task;
    const others = data.tasks.filter(t => t.id !== id);
    const error = validateTask(body, others, id);
    if (error) return json({ error }, 400);
    data.tasks[idx] = { ...body, id };
    writeData(data);
    return json(data.tasks[idx]);
  }

  if (req.method === 'DELETE') {
    if (idx === -1) return json({ error: 'Niet gevonden' }, 404);
    data.tasks = data.tasks.filter(t => t.id !== id);
    data.tasks = data.tasks.map(t => ({
      ...t,
      dependsOn: t.dependsOn?.filter(depId => depId !== id),
    }));
    writeData(data);
    return json({ ok: true });
  }

  return json({ error: 'Methode niet toegestaan' }, 405);
}
