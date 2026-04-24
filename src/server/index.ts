import { handleTasks } from './routes/tasks';
import { handleHistory } from './routes/history';
import { handleSettings } from './routes/settings';
import { readData, writeData } from './storage';

const PORT = Number(process.env.PORT ?? 3000);

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function handleExport(): Promise<Response> {
  const data = readData();
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': 'attachment; filename="app.json"',
    },
  });
}

async function handleImport(req: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Ongeldig JSON' }, 400);
  }
  writeData(body as Parameters<typeof writeData>[0]);
  return json({ ok: true });
}

async function serveFile(path: string): Promise<Response> {
  const file = Bun.file(path);
  if (await file.exists()) {
    return new Response(file);
  }
  return new Response('Not found', { status: 404 });
}

Bun.serve({
  port: PORT,
  hostname: '0.0.0.0',
  async fetch(req: Request): Promise<Response> {
    const { pathname } = new URL(req.url);

    const taskMatch = pathname.match(/^\/api\/tasks(?:\/([^/]+))?$/);
    if (taskMatch) return handleTasks(req, taskMatch[1]);

    const historyMatch = pathname.match(/^\/api\/history(?:\/([^/]+))?$/);
    if (historyMatch) return handleHistory(req, historyMatch[1]);

    if (pathname === '/api/settings') return handleSettings(req);
    if (pathname === '/api/export' && req.method === 'GET') return handleExport();
    if (pathname === '/api/import' && req.method === 'POST') return handleImport(req);

    if (pathname.startsWith('/assets/')) return serveFile(`public${pathname}`);

    return serveFile('public/index.html');
  },
});

console.log(`Huisplanner draait op http://0.0.0.0:${PORT}`);
