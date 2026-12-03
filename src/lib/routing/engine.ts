/* Motor de rutas sobre la red vial real (grafo dirigido de OpenStreetMap).
 * Traducción a TypeScript de js/routing.js SIN cambios de lógica (lo comprueban las pruebas
 * de tests/unit/paridad-*.test.ts comparando contra la versión anterior).
 *
 * 1. Tráfico: tiempo a flujo libre × factor según hora del día, tipo de vía y eventos.
 * 2. Camino más rápido: Dijkstra dependiente del tiempo con montículo binario.
 * 3. Rutas alternativas: método de penalización, descartando las que se solapan demasiado.
 * 4. Orden óptimo de visitas de A a B: programación dinámica tipo Held–Karp con ventanas
 *    horarias y etiquetas Pareto (exacta hasta ~13 visitas).
 * 5. Indicaciones giro a giro. */
import { CLASSES, INCIDENTS, type GEdge, type Graph, type LatLng } from '../data/graph';
import { Heap } from './heap';

export type Cond = Record<string, boolean | undefined>;

/* Incidente reportado en un punto (tipo Waze): multiplica el tiempo de los tramos cercanos. */
export interface Spot { lat: number; lng: number; radius: number; factor: number }

export interface StopBase {
  id: string;
  n: number;
  win: [number, number];
  label: string;
  slot: string;
  address?: string;
}

export interface RouteOpts {
  start: number;
  end: number;
  depart: number;
  service: number;
  cond: Cond;
}

export interface Leg<S extends StopBase = StopBase> {
  stop: S;
  from: number;
  depart: number;
  travel: number;
  km: number;
  arrive: number;
  start: number;
  wait: number;
  late: number;
  finish: number;
}

export interface EndLeg {
  from: number;
  to: number;
  depart: number;
  travel: number;
  km: number;
  arrive: number;
}

export interface RouteResult<S extends StopBase = StopBase> {
  legs: Leg<S>[];
  endLeg: EndLeg;
  travel: number;
  km: number;
  wait: number;
  late: number;
  lateCount: number;
  finish: number;
  order: number[];
}

export interface Step {
  e: number;
  rev: boolean;
}

export interface TrafficLevel {
  key: 'fluido' | 'moderado' | 'denso';
  label: string;
}

export interface Alternative {
  steps: Step[];
  minutes: number;
  km: number;
  free: number;
  via: string[];
  level: TrafficLevel;
  coords: LatLng[];
}

export interface Direction {
  icon: 'nav' | 'right' | 'left' | 'up' | 'flag';
  text: string;
  m: number;
}

interface DijkstraResult {
  arr: Float64Array;
  m: Float64Array;
  pn: Int32Array;
  pe: Int32Array;
  prev: Uint8Array;
  t0: number;
}

interface Label {
  late: number;
  t: number;
  travel: number;
  j: number;
  prev: Label | null;
}

const gauss = (t: number, mu: number, s: number) => Math.exp(-((t - mu) ** 2) / (2 * s * s));
const PEAK = new Float64Array(24 * 60 + 1);
for (let m = 0; m <= 1440; m++) {
  const t = m / 60;
  PEAK[m] = gauss(t, 8, 0.9) + 0.9 * gauss(t, 18.5, 1.1) + 0.35 * gauss(t, 13.2, 0.8);
}
export const peak = (t: number): number => PEAK[Math.max(0, Math.min(1440, Math.round(t)))];
const condKey = (c: Cond = {}) => INCIDENTS.map((i) => (c[i.id] ? i.id[0] : '')).join('') + (c.lluvia ? 'L' : '');

export const short = (n: string): string => n.replace(/^Avenida /, 'Av. ').replace(/^Jirón /, 'Jr. ').replace(/^Prolongación /, 'Prol. ');

function level(ratio: number): TrafficLevel {
  if (ratio < 1.35) return { key: 'fluido', label: 'Fluido' };
  if (ratio < 1.9) return { key: 'moderado', label: 'Moderado' };
  return { key: 'denso', label: 'Denso' };
}

const CARD = ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'];
function bearing(p: LatLng, q: LatLng): number {
  const y = (q[1] - p[1]) * Math.cos((p[0] * Math.PI) / 180);
  const x = q[0] - p[0];
  return (Math.atan2(y, x) * 180) / Math.PI;
}

export type Routing = ReturnType<typeof createRouting>;

export function createRouting(G: Graph) {
  const N = G.nodes;
  const E = G.edges;
  const ADJ = G.adj;

  /* Incidentes por punto. Sin incidentes, el cálculo es idéntico al de la versión anterior. */
  let spotMap = new Map<GEdge, number>();
  let spotVersion = 0;
  const ck = (c?: Cond) => condKey(c) + (spotMap.size ? '#s' + spotVersion : '');
  function setSpots(list: Spot[]) {
    const next = new Map<GEdge, number>();
    for (const sp of list) {
      const k = Math.cos((sp.lat * Math.PI) / 180);
      for (const e of E) {
        const a = N[e.a], b = N[e.b];
        const mlat = (a.lat + b.lat) / 2, mlng = (a.lng + b.lng) / 2;
        const d = Math.hypot((mlat - sp.lat) * 111320, (mlng - sp.lng) * 111320 * k);
        if (d <= sp.radius) next.set(e, (next.get(e) ?? 1) * sp.factor);
      }
    }
    spotMap = next;
    spotVersion++;
    cache.clear();
    memo.clear();
  }

  function trafficFactor(e: GEdge, t: number, cond: Cond = {}): number {
    let f = (1 + CLASSES[e.cls].sens * peak(t)) * e.v;
    if (cond.lluvia) f *= 1.2;
    for (const id of e.inc) if (cond[id]) f *= INCIDENTS.find((x) => x.id === id)!.factor;
    if (spotMap.size) { const sp = spotMap.get(e); if (sp) f *= sp; }
    return f;
  }
  const freeMin = (e: GEdge) => (e.m / 1000 / CLASSES[e.cls].speed) * 60;
  const edgeMin = (e: GEdge, t: number, cond: Cond) => freeMin(e) * trafficFactor(e, t, cond);

  /* ---- Dijkstra dependiente del tiempo (con caché por hora de salida) ---- */
  const cache = new Map<string, DijkstraResult>();
  function dijkstraTD(src: number, t0: number, cond: Cond): DijkstraResult {
    const key = src + '|' + t0 + '|' + ck(cond);
    const hit = cache.get(key);
    if (hit) return hit;
    const n = N.length;
    const arr = new Float64Array(n).fill(Infinity);
    const m = new Float64Array(n);
    const pn = new Int32Array(n).fill(-1);
    const pe = new Int32Array(n).fill(-1);
    const prev = new Uint8Array(n);
    const done = new Uint8Array(n);
    const h = new Heap(n);
    arr[src] = t0;
    h.push(t0, src);
    while (h.n) {
      const u = h.pop();
      if (done[u]) continue;
      done[u] = 1;
      const tu = arr[u];
      for (const a of ADJ[u]) {
        const e = E[a.e];
        const t = tu + edgeMin(e, tu, cond);
        if (t < arr[a.to]) {
          arr[a.to] = t; m[a.to] = m[u] + e.m; pn[a.to] = u; pe[a.to] = a.e; prev[a.to] = a.rev ? 1 : 0;
          h.push(t, a.to);
        }
      }
    }
    const res = { arr, m, pn, pe, prev, t0 };
    if (cache.size > 500) cache.clear();
    cache.set(key, res);
    return res;
  }
  const bucket = (t: number) => Math.floor(t / 30) * 30; // tráfico por bloques de 30 minutos

  function leg(a: number, b: number, t: number, cond: Cond): { min: number; km: number } {
    if (a === b) return { min: 0, km: 0 };
    const t0 = bucket(t);
    const r = dijkstraTD(a, t0, cond);
    return { min: r.arr[b] - t0, km: r.m[b] / 1000 };
  }
  /* Tramos (con sentido) del camino más rápido */
  function pathSteps(a: number, b: number, t: number, cond: Cond): Step[] {
    if (a === b) return [];
    const r = dijkstraTD(a, bucket(t), cond);
    const out: Step[] = [];
    for (let c = b; c !== a && r.pn[c] >= 0; c = r.pn[c]) out.push({ e: r.pe[c], rev: !!r.prev[c] });
    return out.reverse();
  }
  function stepCoords(s: Step): LatLng[] {
    const e = E[s.e];
    const pts: LatLng[] = [[N[e.a].lat, N[e.a].lng] as LatLng].concat(e.geom, [[N[e.b].lat, N[e.b].lng]]);
    return s.rev ? pts.reverse() : pts;
  }
  function coordsOf(steps: Step[], from: number | null): LatLng[] {
    const out: LatLng[] = from != null ? [[N[from].lat, N[from].lng]] : [];
    for (const s of steps) {
      const p = stepCoords(s);
      out.push(...(out.length ? p.slice(1) : p));
    }
    return out;
  }
  const pathCoords = (a: number, b: number, t: number, cond: Cond) => coordsOf(pathSteps(a, b, t, cond), a);

  /* ---- Simulación de una ruta en un orden dado ---- */
  function simulate<S extends StopBase>(stops: S[], order: number[], o: RouteOpts): RouteResult<S> {
    let t = o.depart, cur = o.start, travel = 0, km = 0, late = 0, lateCount = 0, wait = 0;
    const legs: Leg<S>[] = [];
    for (const i of order) {
      const s = stops[i];
      const l = leg(cur, s.n, t, o.cond);
      const arrive = t + l.min;
      const start = Math.max(arrive, s.win[0]);
      const lt = Math.max(0, arrive - s.win[1]);
      legs.push({ stop: s, from: cur, depart: t, travel: l.min, km: l.km, arrive, start, wait: start - arrive, late: lt, finish: start + o.service });
      travel += l.min; km += l.km; wait += start - arrive; late += lt;
      if (lt > 0) lateCount++;
      t = start + o.service;
      cur = s.n;
    }
    const last = leg(cur, o.end, t, o.cond);
    travel += last.min; km += last.km;
    const endLeg = { from: cur, to: o.end, depart: t, travel: last.min, km: last.km, arrive: t + last.min };
    return { legs, endLeg, travel, km, wait, late, lateCount, finish: t + last.min, order: order.slice() };
  }

  /* ---- Orden óptimo: programación dinámica con etiquetas Pareto ---- */
  const memo = new Map<string, RouteResult<StopBase>>();
  function optimize<S extends StopBase>(stops: S[], o: RouteOpts): RouteResult<S> {
    const key = stops.map((s) => s.id + '@' + s.n + ':' + s.win[0]).join('|') + '#' + [o.start, o.end, o.depart, o.service, ck(o.cond)].join(',');
    const hit = memo.get(key);
    if (hit) return hit as RouteResult<S>;
    const res = optimizeRaw(stops, o);
    if (memo.size > 400) memo.clear();
    memo.set(key, res as RouteResult<StopBase>);
    return res;
  }
  function optimizeRaw<S extends StopBase>(stops: S[], o: RouteOpts): RouteResult<S> {
    const n = stops.length;
    if (n === 0) return simulate(stops, [], o);
    if (n > 13) return heuristic(stops, o);
    const full = (1 << n) - 1;
    const labels: (Label[] | undefined)[] = new Array((1 << n) * n);
    const put = (mask: number, j: number, lab: Label) => {
      const k = mask * n + j;
      const list = labels[k] || (labels[k] = []);
      for (const x of list) if (x.late <= lab.late && x.t <= lab.t && x.travel <= lab.travel) return;
      const kept = list.filter((x) => !(lab.late <= x.late && lab.t <= x.t && lab.travel <= x.travel));
      kept.push(lab);
      labels[k] = kept;
    };
    const extend = (from: number, t: number, j: number) => {
      const s = stops[j];
      const l = leg(from, s.n, t, o.cond);
      const arrive = t + l.min;
      const start = Math.max(arrive, s.win[0]);
      return { late: Math.max(0, arrive - s.win[1]), t: start + o.service, travel: l.min };
    };
    for (let j = 0; j < n; j++) {
      const x = extend(o.start, o.depart, j);
      put(1 << j, j, { late: x.late, t: x.t, travel: x.travel, j, prev: null });
    }
    for (let mask = 1; mask <= full; mask++) {
      for (let i = 0; i < n; i++) {
        const list = labels[mask * n + i];
        if (!list) continue;
        for (const lab of list) {
          for (let j = 0; j < n; j++) {
            if (mask & (1 << j)) continue;
            const x = extend(stops[i].n, lab.t, j);
            put(mask | (1 << j), j, { late: lab.late + x.late, t: x.t, travel: lab.travel + x.travel, j, prev: lab });
          }
        }
      }
    }
    let best: Label | null = null;
    let bs: number[] | null = null;
    for (let i = 0; i < n; i++) {
      for (const lab of labels[full * n + i] || []) {
        const l = leg(stops[i].n, o.end, lab.t, o.cond);
        const sc = [lab.late, lab.t + l.min, lab.travel + l.min];
        if (!bs || sc[0] < bs[0] - 1e-9 || (Math.abs(sc[0] - bs[0]) < 1e-9 && (sc[1] < bs[1] - 1e-9 || (Math.abs(sc[1] - bs[1]) < 1e-9 && sc[2] < bs[2])))) {
          best = lab;
          bs = sc;
        }
      }
    }
    const order: number[] = [];
    for (let l = best; l; l = l.prev) order.push(l.j);
    order.reverse();
    return simulate(stops, order, o);
  }
  function heuristic<S extends StopBase>(stops: S[], o: RouteOpts): RouteResult<S> {
    let order = stops.map((_, i) => i).sort((a, b) => stops[a].win[0] - stops[b].win[0]);
    const cost = (ord: number[]) => { const s = simulate(stops, ord, o); return s.late * 1000 + s.finish; };
    let best = cost(order);
    let improved = true;
    while (improved) {
      improved = false;
      for (let i = 0; i < order.length - 1; i++) {
        for (let k = i + 1; k < order.length; k++) {
          const cand = order.slice(0, i).concat(order.slice(i, k + 1).reverse(), order.slice(k + 1));
          const c = cost(cand);
          if (c < best) { best = c; order = cand; improved = true; }
        }
      }
    }
    return simulate(stops, order, o);
  }
  /* Orden de referencia sin optimizar: por inicio de franja y luego de oeste a este. */
  function baseline<S extends StopBase>(stops: S[], o: RouteOpts): RouteResult<S> {
    const order = stops.map((_, i) => i).sort((a, b) => stops[a].win[0] - stops[b].win[0] || N[stops[a].n].lng - N[stops[b].n].lng);
    return simulate(stops, order, o);
  }

  /* ---- Rutas alternativas: método de penalización ---- */
  function dijStatic(src: number, dst: number, W: Float64Array): Step[] | null {
    const n = N.length;
    const dist = new Float64Array(n).fill(Infinity);
    const pn = new Int32Array(n).fill(-1);
    const pe = new Int32Array(n).fill(-1);
    const pr = new Uint8Array(n);
    const done = new Uint8Array(n);
    const h = new Heap(n);
    dist[src] = 0;
    h.push(0, src);
    while (h.n) {
      const u = h.pop();
      if (done[u]) continue;
      done[u] = 1;
      if (u === dst) break;
      for (const a of ADJ[u]) {
        const d = dist[u] + W[a.e];
        if (d < dist[a.to]) { dist[a.to] = d; pn[a.to] = u; pe[a.to] = a.e; pr[a.to] = a.rev ? 1 : 0; h.push(d, a.to); }
      }
    }
    if (!isFinite(dist[dst])) return null;
    const steps: Step[] = [];
    for (let c = dst; c !== src; c = pn[c]) steps.push({ e: pe[c], rev: !!pr[c] });
    return steps.reverse();
  }
  function describe(steps: Step[], from: number, t: number, cond: Cond): Alternative {
    let tt = t, free = 0, km = 0;
    const names: Record<string, number> = {};
    for (const s of steps) {
      const e = E[s.e];
      tt += edgeMin(e, tt, cond); free += freeMin(e); km += e.m / 1000;
      if (e.name) names[e.name] = (names[e.name] || 0) + e.m;
    }
    const via = Object.entries(names).sort((a, b) => b[1] - a[1]).slice(0, 2).map((x) => short(x[0]));
    const minutes = tt - t;
    return { steps, minutes, km, free, via, level: level(free ? minutes / free : 1), coords: coordsOf(steps, from) };
  }
  function alternatives(a: number, b: number, t: number, cond: Cond, max = 3): Alternative[] {
    if (a === b) return [];
    const W = new Float64Array(E.length);
    E.forEach((e, i) => { W[i] = edgeMin(e, t, cond); });
    const picked: Alternative[] = [];
    const sigs = new Set<string>();
    for (let k = 0; k < 7 && picked.length < max; k++) {
      const steps = dijStatic(a, b, W);
      if (!steps) break;
      const sig = steps.map((s) => s.e).join(',');
      const set = new Set(steps.map((s) => s.e));
      const distinct = picked.every((p) => {
        let shared = 0, tot = 0;
        for (const s of p.steps) { tot += E[s.e].m; if (set.has(s.e)) shared += E[s.e].m; }
        return shared / tot < 0.72;
      });
      if (!sigs.has(sig) && distinct) { picked.push(describe(steps, a, t, cond)); sigs.add(sig); }
      for (const s of steps) W[s.e] *= 1.6;
    }
    return picked.sort((x, y) => x.minutes - y.minutes);
  }

  /* ---- Indicaciones giro a giro ---- */
  function directions(steps: Step[]): Direction[] {
    const groups: { name: string; m: number; pts: LatLng[] }[] = [];
    for (const s of steps) {
      const e = E[s.e];
      const pts = stepCoords(s);
      const name = e.name || '';
      const g = groups[groups.length - 1];
      if (g && g.name === name) { g.m += e.m; g.pts.push(...pts.slice(1)); }
      else groups.push({ name, m: e.m, pts });
    }
    // Absorbe tramos muy cortos (cruces, empalmes) y vuelve a unir calles repetidas.
    for (let i = 1; i < groups.length - 1; i++) {
      if (groups[i].m < 60) { groups[i - 1].m += groups[i].m; groups[i - 1].pts.push(...groups[i].pts.slice(1)); groups.splice(i, 1); i--; }
    }
    for (let i = 1; i < groups.length; i++) {
      if (groups[i].name === groups[i - 1].name) { groups[i - 1].m += groups[i].m; groups[i - 1].pts.push(...groups[i].pts.slice(1)); groups.splice(i, 1); i--; }
    }
    const out: Direction[] = [];
    groups.forEach((g, i) => {
      const label = g.name ? short(g.name) : 'una calle sin nombre';
      if (i === 0) {
        const b = (bearing(g.pts[0], g.pts[Math.min(3, g.pts.length - 1)]) + 360) % 360;
        out.push({ icon: 'nav', text: `Sal por ${label} hacia el ${CARD[Math.round(b / 45) % 8]}`, m: g.m });
        return;
      }
      const prev = groups[i - 1];
      const bin = bearing(prev.pts[Math.max(0, prev.pts.length - 2)], prev.pts[prev.pts.length - 1]);
      const bout = bearing(g.pts[0], g.pts[Math.min(1, g.pts.length - 1)]);
      let d = bout - bin;
      while (d > 180) d -= 360;
      while (d < -180) d += 360;
      let verb: string;
      if (Math.abs(d) < 25) verb = 'Continúa por';
      else if (Math.abs(d) > 155) verb = 'Da la vuelta en';
      else if (d > 0) verb = d > 60 ? 'Gira a la derecha en' : 'Mantente a la derecha en';
      else verb = d < -60 ? 'Gira a la izquierda en' : 'Mantente a la izquierda en';
      out.push({ icon: d > 25 ? 'right' : d < -25 ? 'left' : 'up', text: `${verb} ${label}`, m: g.m });
    });
    out.push({ icon: 'flag', text: 'Llegas a tu destino', m: 0 });
    return out;
  }

  return {
    setSpots,
    trafficFactor,
    edgeLevel: (e: GEdge, t: number, cond: Cond) => level(trafficFactor(e, t, cond)),
    leg,
    pathSteps,
    pathCoords,
    simulate,
    optimize,
    baseline,
    alternatives,
    directions,
    short,
    peak
  };
}
