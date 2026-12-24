import { useEffect, useState } from 'react';

export type Route = 'setup' | 'host' | 'board' | 'editor';

export interface HashLocation {
  route: Route;
  /** Query params after the route, e.g. #/board?demo=play → { demo: 'play' }. */
  params: URLSearchParams;
}

const ROUTES: Route[] = ['setup', 'host', 'board', 'editor'];

export function parseHash(hash: string): HashLocation {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?');
  const route = ROUTES.includes(path as Route) ? (path as Route) : 'setup';
  return { route, params: new URLSearchParams(query) };
}

export function navigate(route: Route): void {
  window.location.hash = route === 'setup' ? '#/' : `#/${route}`;
}

/** Absolute URL of a route in this app, e.g. for window.open of the board. */
export function routeUrl(route: Route): string {
  const base = window.location.href.split('#')[0];
  return route === 'setup' ? `${base}#/` : `${base}#/${route}`;
}

export function useHashRoute(): HashLocation {
  const [location, setLocation] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setLocation(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return location;
}
