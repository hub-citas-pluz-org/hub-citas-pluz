/* Rutas con hash (#/...) para que funcionen en GitHub Pages. Se mantiene #/c/<token>. */
import { useSyncExternalStore } from 'react';

const subscribe = (fn: () => void) => { window.addEventListener('hashchange', fn); return () => window.removeEventListener('hashchange', fn); };
const getHash = () => window.location.hash;

export function useHash(): string {
  return useSyncExternalStore(subscribe, getHash, () => '');
}

export type AppRoute = { name: 'client'; token: string } | { name: 'app' };

export function parseRoute(hash: string): AppRoute {
  const m = hash.match(/^#\/c\/([A-Za-z0-9]+)/);
  if (m) return { name: 'client', token: m[1] };
  return { name: 'app' };
}

export function navigate(hash: string) {
  if (window.location.hash !== hash) window.location.hash = hash;
}

export function clearHash() {
  history.replaceState(null, '', window.location.pathname + window.location.search);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
