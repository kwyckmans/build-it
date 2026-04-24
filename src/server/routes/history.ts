import { readData, writeData } from '../storage';
import type { HistoryEntry } from '../../shared/types';

function generateId(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function handleHistory(
  req: Request,
  id: string | undefined
): Promise<Response> {
  const data = readData();

  if (!id) {
    if (req.method === 'GET') {
      return json(data.history);
    }
    if (req.method === 'POST') {
      const body = (await req.json()) as Omit<HistoryEntry, 'id'>;
      const entry: HistoryEntry = { ...body, id: generateId() };
      data.history.push(entry);
      writeData(data);
      return json(entry, 201);
    }
    return json({ error: 'Methode niet toegestaan' }, 405);
  }

  if (req.method === 'DELETE') {
    const exists = data.history.some(h => h.id === id);
    if (!exists) return json({ error: 'Niet gevonden' }, 404);
    data.history = data.history.filter(h => h.id !== id);
    writeData(data);
    return json({ ok: true });
  }

  return json({ error: 'Methode niet toegestaan' }, 405);
}
