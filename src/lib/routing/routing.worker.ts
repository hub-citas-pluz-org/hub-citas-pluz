/* Web Worker del motor de rutas: los cálculos pesados (orden óptimo de muchas visitas, rutas
 * alternativas e indicaciones) corren en un hilo aparte para que la pantalla no se congele. */
import { createGraph, loadGeoData } from '../data/graph';
import { createRouting, type Routing } from './engine';
import type { WorkerRequest, WorkerResponse } from './worker-protocol';

let routing: Routing | null = null;
const ready = loadGeoData().then((geo) => { routing = createRouting(createGraph(geo)); });

self.onmessage = async (ev: MessageEvent<WorkerRequest>) => {
  const { id, fn, args } = ev.data;
  try {
    await ready;
    const r = routing!;
    let result: unknown;
    if (fn === 'optimize') result = r.optimize(args[0], args[1]);
    else if (fn === 'baseline') result = r.baseline(args[0], args[1]);
    else if (fn === 'alternatives') result = r.alternatives(args[0], args[1], args[2], args[3]);
    else if (fn === 'directions') result = r.directions(args[0]);
    else if (fn === 'setSpots') { r.setSpots(args[0]); result = true; }
    else throw new Error('Función desconocida');
    const res: WorkerResponse = { id, ok: true, result };
    (self as unknown as Worker).postMessage(res);
  } catch (e) {
    const res: WorkerResponse = { id, ok: false, error: (e as Error).message };
    (self as unknown as Worker).postMessage(res);
  }
};
