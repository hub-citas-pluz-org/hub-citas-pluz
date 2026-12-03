/* Une el estado de la app con el servidor:
 *  1. Cada acción se ejecuta al instante en la pantalla (mismas reglas de siempre).
 *  2. Se calcula qué cambió y se envía al servidor, en orden.
 *  3. Si el servidor rechaza el cambio, se avisa y se recarga lo que hay en el servidor.
 *  4. Cuando otra persona cambia algo, se recarga el estado (tiempo real). */
import type { ContractorId } from '../data/constants';
import type { HubStore, StoreSnapshot } from '../rules/store';
import { calcularDiff, diffVacio, foto, snapshotDeCliente, snapshotDeTablero } from './diff';
import type { DataAdapter, Diff } from './types';

export interface Conexion {
  recargar(): Promise<void>;
  /* Espera a que se terminen de guardar las acciones pendientes. */
  pendientes(): Promise<void>;
  cerrar(): void;
}

export interface OpcionesConexion {
  /* Enlace del cliente (si no se da, es una sesión del personal). */
  token?: string;
  alError?: (mensaje: string) => void;
  /* El servidor asignó el número definitivo a una solicitud nueva. */
  alRenombrar?: (provisional: string, id: string) => void;
}

export async function cargarInicial(api: DataAdapter, token?: string): Promise<StoreSnapshot> {
  if (token) {
    try { return snapshotDeCliente(await api.cliente.obtener(token)); } catch { return snapshotDeCliente(null); }
  }
  return snapshotDeTablero(await api.tablero());
}

export function conectar(store: HubStore, api: DataAdapter, o: OpcionesConexion = {}): Conexion {
  let cola: Promise<void> = Promise.resolve();
  let enCola = 0;
  let recargaPendiente = false;
  let cerrado = false;
  const renombres = new Map<string, string>();
  const id = (x: string) => renombres.get(x) ?? x;

  async function recargar() {
    if (cerrado) return;
    if (enCola > 0) { recargaPendiente = true; return; }
    try {
      const s = await cargarInicial(api, o.token);
      if (!cerrado && enCola === 0) store.replaceState(s);
      else recargaPendiente = true;
    } catch { /* sin conexión: se mantiene lo que hay en pantalla */ }
  }

  function mapear(d: Diff): Diff {
    if (!renombres.size) return d;
    const m = <T extends { id: string }>(r: T): T => ({ ...r, id: id(r.id) });
    return { ...d, citas: d.citas.map(m), eventos: d.eventos.map(m), mensajes: d.mensajes.map(m), cambios: d.cambios.map(m) };
  }

  async function enviar(d: Diff) {
    for (const n of d.nuevas) {
      const r = await api.crear(n);
      renombres.set(n.provisional, r.id);
      store.renameAppt(n.provisional, r.id, r.token);
      const a = store.find(r.id);
      if (a) a.version = 1;
      o.alRenombrar?.(n.provisional, r.id);
    }
    const resto = mapear({ ...d, nuevas: [] });
    if (diffVacio(resto)) return;
    if (o.token) await api.cliente.guardar(o.token, resto);
    else await api.guardar(resto);
  }

  function encolar(d: Diff) {
    enCola++;
    cola = cola.then(() => enviar(d)).catch((e: Error) => {
      o.alError?.(e.message || 'No se pudo guardar el cambio.');
      recargaPendiente = true;
    }).finally(() => {
      enCola--;
      if (enCola === 0 && recargaPendiente) { recargaPendiente = false; void recargar(); }
    });
  }

  // Envuelve cada acción. Solo la acción "de afuera" calcula el cambio (algunas llaman a otras).
  let profundidad = 0;
  const acciones = store.actions as unknown as Record<string, (...args: unknown[]) => unknown>;
  for (const k of Object.keys(acciones)) {
    const original = acciones[k];
    acciones[k] = (...args: unknown[]) => {
      if (profundidad > 0) return original(...args);
      const antes = foto(store.state);
      profundidad++;
      let r: unknown;
      try { r = original(...args); } finally { profundidad--; }
      const d = calcularDiff(antes, store.state);
      if (!diffVacio(d)) {
        // La versión sube una vez por cada solicitud guardada (igual que en el servidor).
        for (const c of d.citas) { const a = store.find(c.id); if (a && a.version !== undefined) a.version++; }
        encolar(d);
      }
      return r;
    };
  }

  const marcar = store.markSeen;
  store.markSeen = (c: ContractorId) => {
    marcar(c);
    if (!o.token) cola = cola.then(() => api.marcarVistos(c)).catch(() => undefined);
  };

  const dejar = o.token ? api.cliente.escuchar(o.token, () => void recargar()) : api.escuchar(() => void recargar());

  return {
    recargar,
    pendientes: () => cola,
    cerrar() { cerrado = true; dejar(); }
  };
}
