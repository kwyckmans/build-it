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
        <strong class="nav-brand">Huisplanner</strong>
        <ul>
          <li><a href="#/tijdlijn" aria-current={route.kind === 'timeline' ? 'page' : undefined}>Tijdlijn</a></li>
          <li><a href="#/geschiedenis" aria-current={route.kind === 'history' ? 'page' : undefined}>Geschiedenis</a></li>
          <li><a href="#/onderhoud" aria-current={route.kind === 'maintenance' ? 'page' : undefined}>Onderhoud</a></li>
          <li><a href="#/instellingen" aria-current={route.kind === 'settings' ? 'page' : undefined}>Instellingen</a></li>
        </ul>
        <a href="#/project/nieuw" role="button" class="outline" style="font-size:.85em;padding:.3em .8em">+ Nieuw project</a>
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
