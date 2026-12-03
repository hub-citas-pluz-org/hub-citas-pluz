/* Datos del dominio ya resueltos sobre la red vial: lugares, direcciones de ejemplo y escenario
 * ampliado. Equivale al objeto H.data de la versión anterior. */
import { ADDRESS_DEFS, LAB_SLOTS, PLACE_DEFS, ZONES, type PlaceDef, type PlaceKey, type Zone } from './constants';
import { createGraph, type GeoData, type Graph } from './graph';
import { workingToday } from './calendar';

export interface Place extends PlaceDef {
  node: number;
}

/* [dirección, lat, lng, nodo] */
export type AddressEntry = [string, number, number, number];

/* [etiqueta, nodo, franja, dirección, zona] */
export type LabEntry = [string, number, string, string, Zone];

export interface DomainData {
  today: string;
  graph: Graph;
  PLACES: Record<PlaceKey, Place>;
  ADDRESS_BOOK: Record<Zone, AddressEntry[]>;
  LAB: LabEntry[];
}

export function createDomainData(geo: GeoData, now: Date, graph?: Graph): DomainData {
  const g = graph ?? createGraph(geo);
  const PLACES = Object.fromEntries(
    Object.entries(PLACE_DEFS).map(([k, p]) => [k, { ...p, node: g.snap(p.pt[0], p.pt[1]) }])
  ) as Record<PlaceKey, Place>;
  const ADDRESS_BOOK = Object.fromEntries(
    ZONES.map((z) => [z, ADDRESS_DEFS[z].map((x) => [x[0], x[1], x[2], g.snap(x[1], x[2])] as AddressEntry)])
  ) as Record<Zone, AddressEntry[]>;
  const LAB: LabEntry[] = [];
  let li = 0;
  ZONES.forEach((z) => ADDRESS_BOOK[z].forEach((x) => {
    LAB.push(['Vivienda ' + String(li + 1).padStart(2, '0'), x[3], LAB_SLOTS[li], x[0], z]);
    li++;
  }));
  return { today: workingToday(now), graph: g, PLACES, ADDRESS_BOOK, LAB };
}
