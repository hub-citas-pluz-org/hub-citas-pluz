/* Carga la versión ANTERIOR del motor (tests/legacy/*.js, JavaScript sin compilar) para comparar
 * resultados con la versión nueva en TypeScript. Los archivos legacy se ejecutan tal cual. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import geo from '../../../src/lib/data/geo-data.json';
import { createGraph, type GeoData, type Graph } from '../../../src/lib/data/graph';
import { createDomainData } from '../../../src/lib/data/domain';
import { createRouting } from '../../../src/lib/routing/engine';
import { createStore } from '../../../src/lib/rules/store';

const dir = fileURLToPath(new URL('../../legacy/', import.meta.url));
const CODE = ['data.js', 'routing.js', 'store.js'].map((f) => readFileSync(dir + f, 'utf8'));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Legacy = any;

export const LINK_BASE = 'https://ejemplo.test/#/c/';

export function loadLegacy(): Legacy {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const win: any = { HubGeo: geo };
  const location = { origin: 'https://ejemplo.test', pathname: '/', search: '', hash: '' };
  for (const code of CODE) new Function('window', 'location', code)(win, location);
  return win.Hub;
}

let sharedGraph: Graph | null = null;
export function loadNew() {
  sharedGraph ??= createGraph(geo as unknown as GeoData);
  const data = createDomainData(geo as unknown as GeoData, new Date(), sharedGraph);
  const routing = createRouting(sharedGraph);
  const store = createStore(data, routing, { linkBase: () => LINK_BASE });
  return { data, routing, store, graph: sharedGraph };
}

/* Serializa y aplica el único cambio de texto permitido: "vecina" → "más cercana". */
export const norm = (x: unknown) => JSON.parse(JSON.stringify(x).replaceAll('vecina', 'más cercana'));
export const plain = (x: unknown) => JSON.parse(JSON.stringify(x));

/* Generador pseudoaleatorio con semilla (resultados repetibles). */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
