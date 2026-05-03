import { useState, useEffect } from 'preact/hooks';
import Timeline from './views/Timeline';
import ProjectDetail from './views/ProjectDetail';
import Geschiedenis from './views/Geschiedenis';
import Onderhoud from './views/Onderhoud';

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

  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return (
    <div>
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
        {route.kind === 'settings' && <p>Instellingen — wordt aangebracht.</p>}
      </main>
    </div>
  );
}
