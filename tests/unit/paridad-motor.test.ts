/* Paridad del motor de rutas: la versión en TypeScript debe dar EXACTAMENTE los mismos
 * resultados que la versión anterior (js/routing.js) con las mismas entradas. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadLegacy, loadNew, plain, rng, type Legacy } from './helpers/legacy';
import { slotWindow } from '../../src/lib/data/calendar';

let L: Legacy;
let N: ReturnType<typeof loadNew>;

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-02T15:00:00Z'));
  L = loadLegacy();
  N = loadNew();
});
afterAll(() => vi.useRealTimers());

const CONDS = [
  {},
  { lluvia: true },
  { obra: true },
  { feria: true, lluvia: true },
  { accidente: true, obra: true }
];

describe('Red vial', () => {
  it('decodifica los mismos nodos, tramos y límites distritales', () => {
    expect(N.graph.nodes.length).toBe(L.data.nodes.length);
    expect(N.graph.edges.length).toBe(L.data.edges.length);
    expect(plain(N.graph.nodes)).toEqual(plain(L.data.nodes));
    expect(plain(N.graph.edges.map((e) => ({ ...e })))).toEqual(plain(L.data.edges));
    expect(plain(N.graph.adj)).toEqual(plain(L.data.adj));
    expect(plain(N.graph.districts)).toEqual(plain(L.data.districts));
  });

  it('ubica coordenadas en la misma intersección (snap)', () => {
    const r = rng(7);
    for (let i = 0; i < 40; i++) {
      const lat = -12.1 + r() * 0.08, lng = -76.995 + r() * 0.095;
      expect(N.graph.snap(lat, lng)).toBe(L.data.snap(lat, lng));
    }
  });

  it('resuelve bases, sedes, direcciones de ejemplo y el escenario ampliado igual', () => {
    expect(plain(N.data.PLACES)).toEqual(plain(L.data.PLACES));
    expect(plain(N.data.ADDRESS_BOOK)).toEqual(plain(L.data.ADDRESS_BOOK));
    expect(plain(N.data.LAB)).toEqual(plain(L.data.LAB));
    expect(N.data.today).toBe(L.data.today);
  });
});

describe('Tráfico y caminos', () => {
  const n = () => N.graph.nodes.length;

  it('factor de tráfico idéntico por hora, tipo de vía y eventos', () => {
    const r = rng(11);
    for (let i = 0; i < 300; i++) {
      const e = N.graph.edges[Math.floor(r() * N.graph.edges.length)];
      const t = Math.floor(r() * 1440);
      const c = CONDS[i % CONDS.length];
      expect(N.routing.trafficFactor(e, t, c)).toBe(L.routing.trafficFactor(L.data.edges[N.graph.edges.indexOf(e)], t, c));
    }
  });

  it('Dijkstra dependiente del tiempo: mismo tiempo, distancia y tramos', () => {
    const r = rng(21);
    for (let i = 0; i < 30; i++) {
      const a = Math.floor(r() * n()), b = Math.floor(r() * n());
      const t = 420 + Math.floor(r() * 720);
      const c = CONDS[i % CONDS.length];
      expect(N.routing.leg(a, b, t, c)).toEqual(L.routing.leg(a, b, t, c));
      expect(plain(N.routing.pathSteps(a, b, t, c))).toEqual(plain(L.routing.pathSteps(a, b, t, c)));
      expect(plain(N.routing.pathCoords(a, b, t, c))).toEqual(plain(L.routing.pathCoords(a, b, t, c)));
    }
  });

  it('rutas alternativas e indicaciones giro a giro idénticas', () => {
    const r = rng(33);
    for (let i = 0; i < 12; i++) {
      const a = Math.floor(r() * n()), b = Math.floor(r() * n());
      const t = 450 + Math.floor(r() * 600);
      const c = CONDS[i % CONDS.length];
      const na = N.routing.alternatives(a, b, t, c);
      const la = L.routing.alternatives(a, b, t, c);
      expect(plain(na)).toEqual(plain(la));
      for (const alt of na) expect(plain(N.routing.directions(alt.steps))).toEqual(plain(L.routing.directions(alt.steps)));
    }
  });
});

describe('Orden de visitas (Held–Karp con ventanas horarias)', () => {
  const labStops = () => N.data.LAB.map(([label, node, slot, address, zone], i) => ({ id: 'lab' + i, n: node, win: slotWindow(slot), label, slot, address: address + ', ' + zone }));
  const legacyStops = () => L.data.LAB.map(([label, node, slot, address, zone]: [string, number, string, string, string], i: number) => ({ id: 'lab' + i, n: node, win: L.data.slotWindow(slot), label, slot, address: address + ', ' + zone }));

  it('escenario ampliado de 12 viviendas: mismo orden y tiempos', () => {
    for (const k of ['A', 'B'] as const) {
      const o = N.store.options(k);
      expect(o).toEqual(L.store.options(k));
      expect(plain(N.routing.optimize(labStops(), o))).toEqual(plain(L.routing.optimize(legacyStops(), o)));
      expect(plain(N.routing.baseline(labStops(), o))).toEqual(plain(L.routing.baseline(legacyStops(), o)));
    }
  }, 300000);

  it('subconjuntos aleatorios con condiciones de tráfico', () => {
    const r = rng(55);
    for (let i = 0; i < 8; i++) {
      const size = 2 + Math.floor(r() * 6);
      const idx = [...Array(12).keys()].sort(() => r() - 0.5).slice(0, size);
      const o = { start: N.data.PLACES.baseA.node, end: N.data.PLACES.sedeAte.node, depart: 420 + Math.floor(r() * 8) * 15, service: [20, 30, 45][i % 3], cond: CONDS[i % CONDS.length] };
      const ns = idx.map((j) => labStops()[j]);
      const ls = idx.map((j) => legacyStops()[j]);
      expect(plain(N.routing.optimize(ns, o))).toEqual(plain(L.routing.optimize(ls, o)));
    }
  }, 300000);
});
