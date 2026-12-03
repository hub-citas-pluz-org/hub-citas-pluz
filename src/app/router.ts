/* Rutas con hash (#/...) para que funcionen en GitHub Pages.
 * #/c/<token>        enlace personal del cliente
 * #/agendar?...      registro desde el QR (src=qr&campana=…)
 * #/privacidad       aviso de privacidad
 * #/presentacion     modo presentación (requiere sesión de Pluz) */
import { useSyncExternalStore } from 'react';

const subscribe = (fn: () => void) => { window.addEventListener('hashchange', fn); return () => window.removeEventListener('hashchange', fn); };
const getHash = () => window.location.hash;

export function useHash(): string {
  return useSyncExternalStore(subscribe, getHash, () => '');
}

export type AppRoute =
  | { name: 'client'; token: string }
  | { name: 'registro'; origin: 'qr' | 'link'; campaign: string }
  | { name: 'privacidad' }
  | { name: 'presentacion'; campaign: string }
  | { name: 'app' };

const params = (hash: string) => new URLSearchParams(hash.split('?')[1] ?? '');
/* Solo letras, números y guiones (evita que la campaña lleve texto arbitrario). */
export const cleanCampaign = (s: string | null) => (s ?? '').toLowerCase().replace(/[^a-z0-9áéíóúñ-]/g, '').slice(0, 30) || 'general';

export function parseRoute(hash: string): AppRoute {
  const m = hash.match(/^#\/c\/([A-Za-z0-9]+)/);
  if (m) return { name: 'client', token: m[1] };
  if (/^#\/agendar\b/.test(hash)) {
    const p = params(hash);
    return { name: 'registro', origin: p.get('src') === 'link' ? 'link' : 'qr', campaign: cleanCampaign(p.get('campana')) };
  }
  if (/^#\/privacidad\b/.test(hash)) return { name: 'privacidad' };
  if (/^#\/presentacion\b/.test(hash)) return { name: 'presentacion', campaign: cleanCampaign(params(hash).get('campana')) };
  return { name: 'app' };
}

export function navigate(hash: string) {
  if (window.location.hash !== hash) window.location.hash = hash;
}

export function clearHash() {
  history.replaceState(null, '', window.location.pathname + window.location.search);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

/* Dirección pública del sitio (sin el hash). */
export const siteBase = () => window.location.origin + window.location.pathname;
