/* Cliente del Web Worker del motor de rutas. Si el navegador no admite workers, calcula en el
 * hilo principal con el mismo motor (mismo resultado). */
import type { Alternative, Cond, Direction, RouteOpts, RouteResult, Routing, Spot, Step, StopBase } from './engine';
import type { WorkerRequest, WorkerResponse } from './worker-protocol';

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void };

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, Pending>();

function getWorker(): Worker | null {
  if (worker) return worker;
  if (typeof Worker === 'undefined') return null;
  try {
    worker = new Worker(new URL('./routing.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
      const p = pending.get(ev.data.id);
      if (!p) return;
      pending.delete(ev.data.id);
      if (ev.data.ok) p.resolve(ev.data.result);
      else p.reject(new Error(ev.data.error));
    };
    return worker;
  } catch {
    return null;
  }
}

function call<T>(fn: WorkerRequest['fn'], args: unknown[], fallback: () => T): Promise<T> {
  const w = getWorker();
  if (!w) return Promise.resolve(fallback());
  const id = ++seq;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
    w.postMessage({ id, fn, args } satisfies WorkerRequest);
  });
}

/* Quita los datos de la cita (no hacen falta para calcular y no deben viajar al worker). */
const bare = (stops: StopBase[]): StopBase[] => stops.map((s) => ({ id: s.id, n: s.n, win: s.win, label: s.label, slot: s.slot, address: s.address }));

/* Devuelve el resultado con las paradas originales (con su cita) en lugar de las copias. */
function rehydrate<S extends StopBase>(res: RouteResult<StopBase>, stops: S[]): RouteResult<S> {
  const byId = new Map(stops.map((s) => [s.id, s]));
  return { ...res, legs: res.legs.map((l) => ({ ...l, stop: byId.get(l.stop.id)! })) };
}

export function createRoutingClient(local: Routing) {
  return {
    async optimize<S extends StopBase>(stops: S[], o: RouteOpts): Promise<RouteResult<S>> {
      const r = await call('optimize', [bare(stops), o], () => local.optimize(stops, o) as RouteResult<StopBase>);
      return rehydrate(r as RouteResult<StopBase>, stops);
    },
    async baseline<S extends StopBase>(stops: S[], o: RouteOpts): Promise<RouteResult<S>> {
      const r = await call('baseline', [bare(stops), o], () => local.baseline(stops, o) as RouteResult<StopBase>);
      return rehydrate(r as RouteResult<StopBase>, stops);
    },
    alternatives(a: number, b: number, t: number, cond: Cond): Promise<Alternative[]> {
      return call('alternatives', [a, b, t, cond], () => local.alternatives(a, b, t, cond));
    },
    /* Incidentes: se aplican en el hilo principal y en el worker para que ambos coincidan. */
    setSpots(list: Spot[]): Promise<boolean> {
      local.setSpots(list);
      return call('setSpots', [list], () => true);
    },
    directions(steps: Step[]): Promise<Direction[]> {
      return call('directions', [steps], () => local.directions(steps));
    }
  };
}
export type RoutingClient = ReturnType<typeof createRoutingClient>;
