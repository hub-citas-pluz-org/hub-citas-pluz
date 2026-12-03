/* Red vial real (OpenStreetMap) de los 23 distritos de cobertura (Lima Norte, Lima Centro y Callao).
 * geo-data.json se genera con tools/build_graph.py. Aquí se decodifica a un grafo dirigido.
 * Traducción a TypeScript de la versión anterior (js/data.js) SIN cambios de lógica. */

import { ZONES } from './constants';

export type LatLng = [number, number];

export interface GeoData {
  source: string;
  base: LatLng;
  nodes: number[];
  zones: number[];
  names: string[];
  edges: [number, number, number, number, number, number, number[]][];
  districts: Record<string, number[]>;
}

export interface GNode {
  lat: number;
  lng: number;
  zone: string | null;
}

export interface GEdge {
  a: number;
  b: number;
  cls: number;
  name: string;
  m: number;
  oneway: number;
  geom: LatLng[];
  v: number;
  inc: string[];
}

export interface Arc {
  to: number;
  e: number;
  rev: boolean;
}

export interface RoadClass {
  label: string;
  speed: number;
  sens: number;
}

export interface Incident {
  id: string;
  label: string;
  factor: number;
  match: RegExp;
}

export const ZONE_NAMES = ZONES;

/* Tipos de vía (clase OSM) */
export const CLASSES: RoadClass[] = [
  { label: 'Vía expresa', speed: 50, sens: 1.6 },
  { label: 'Avenida principal', speed: 40, sens: 1.5 },
  { label: 'Avenida secundaria', speed: 33, sens: 1.1 },
  { label: 'Vía local', speed: 28, sens: 0.7 },
  { label: 'Calle residencial', speed: 20, sens: 0.3 }
];

/* Eventos que alteran el tráfico (se activan en la vista de rutas). */
export const INCIDENTS: Incident[] = [
  { id: 'obra', label: 'Obra en Av. Túpac Amaru', factor: 2.6, match: /^Avenida Túpac Amaru$/ },
  { id: 'feria', label: 'Congestión en Av. Universitaria', factor: 2.0, match: /^Avenida Universitaria$/ },
  { id: 'accidente', label: 'Accidente en la Panamericana Norte', factor: 3.0, match: /Panamericana Norte/ }
];

export interface Graph {
  source: string;
  nodes: GNode[];
  edges: GEdge[];
  adj: Arc[][];
  districts: Record<string, LatLng[]>;
  decode: (arr: number[]) => LatLng[];
  snap: (lat: number, lng: number) => number;
}

export function createGraph(geo: GeoData): Graph {
  const B0 = geo.base;
  const nodes: GNode[] = [];
  for (let i = 0; i < geo.nodes.length / 2; i++) {
    nodes.push({
      lat: B0[0] + geo.nodes[2 * i] / 1e5,
      lng: B0[1] + geo.nodes[2 * i + 1] / 1e5,
      zone: ZONE_NAMES[geo.zones[i]] || null
    });
  }
  const decode = (arr: number[]): LatLng[] => {
    const out: LatLng[] = [];
    for (let i = 0; i < arr.length; i += 2) out.push([B0[0] + arr[i] / 1e5, B0[1] + arr[i + 1] / 1e5]);
    return out;
  };
  const edges: GEdge[] = geo.edges.map((e, i) => {
    const name = geo.names[e[3]];
    return {
      a: e[0], b: e[1], cls: e[2], name, m: e[4], oneway: e[5], geom: decode(e[6]),
      v: 0.9 + ((i * 37) % 25) / 100,
      inc: INCIDENTS.filter((x) => x.match.test(name)).map((x) => x.id)
    };
  });
  const adj: Arc[][] = nodes.map(() => []);
  edges.forEach((e, i) => {
    adj[e.a].push({ to: e.b, e: i, rev: false });
    if (!e.oneway) adj[e.b].push({ to: e.a, e: i, rev: true });
  });
  /* Ubica una coordenada en la intersección más cercana de la red. */
  function snap(lat: number, lng: number): number {
    let best = 0;
    let bd = Infinity;
    const k = Math.cos((lat * Math.PI) / 180);
    for (let i = 0; i < nodes.length; i++) {
      if (!adj[i].length) continue;
      const d = (nodes[i].lat - lat) ** 2 + ((nodes[i].lng - lng) * k) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  const districts = Object.fromEntries(Object.entries(geo.districts).map(([k, v]) => [k, decode(v)]));
  return { source: geo.source, nodes, edges, adj, districts, decode, snap };
}

/* Carga diferida: la red vial (≈400 KB) solo se descarga cuando se necesita. */
let geoPromise: Promise<GeoData> | null = null;
export function loadGeoData(): Promise<GeoData> {
  if (!geoPromise) geoPromise = import('./geo-data.json').then((m) => m.default as unknown as GeoData);
  return geoPromise;
}
