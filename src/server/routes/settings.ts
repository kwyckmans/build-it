import { readData, writeData } from '../storage';
import type { Settings } from '../../shared/types';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function validateSettings(s: Settings): string | null {
  if (s.inflatiePercentage < 0 || s.inflatiePercentage > 20) {
    return 'inflatiePercentage moet tussen 0 en 20 zijn';
  }
  if (s.tijdlijnHorizon < 1 || s.tijdlijnHorizon > 20) {
    return 'tijdlijnHorizon moet tussen 1 en 20 zijn';
  }
  return null;
}

export async function handleSettings(req: Request): Promise<Response> {
  const data = readData();

  if (req.method === 'GET') {
    return json(data.settings);
  }

  if (req.method === 'PUT') {
    const body = (await req.json()) as Settings;
    const error = validateSettings(body);
    if (error) return json({ error }, 400);
    data.settings = body;
    writeData(data);
    return json(data.settings);
  }

  return json({ error: 'Methode niet toegestaan' }, 405);
}
