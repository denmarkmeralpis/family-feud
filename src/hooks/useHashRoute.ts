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

function routeHash(route: Route, params: Record<string, string> = {}): string {
  const query = new URLSearchParams(params).toString();
  return `#/${route === 'setup' ? '' : route}${query && `?${query}`}`;
}

export function navigate(route: Route, params?: Record<string, string>): void {
  window.location.hash = routeHash(route, params);
}

/** Like navigate, but Back skips the page being left. */
export function redirect(route: Route): void {
  window.location.replace(routeHash(route));
}

/** Absolute URL of a route in this app, e.g. for window.open of the board. */
export function routeUrl(route: Route, params?: Record<string, string>): string {
  return window.location.href.split('#')[0] + routeHash(route, params);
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
