import { useState, useEffect } from 'preact/hooks';
import Tijdlijn from './views/Tijdlijn';

type Route = 'tijdlijn' | 'geschiedenis' | 'onderhoud' | 'instellingen';

function parseRoute(hash: string): Route {
  const path = hash.replace(/^#\/?/, '');
  if (path.startsWith('geschiedenis')) return 'geschiedenis';
  if (path.startsWith('onderhoud')) return 'onderhoud';
  if (path.startsWith('instellingen')) return 'instellingen';
  return 'tijdlijn';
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
        {route === 'tijdlijn' && <Tijdlijn />}
        {route === 'geschiedenis' && <p>Geschiedenis — wordt aangebracht.</p>}
        {route === 'onderhoud' && <p>Onderhoud — wordt aangebracht.</p>}
        {route === 'instellingen' && <p>Instellingen — wordt aangebracht.</p>}
      </main>
    </div>
  );
}
