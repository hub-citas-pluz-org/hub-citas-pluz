/* Carga diferida del dominio (red vial, motor de rutas, reglas y datos) y acceso desde React.
 * La red vial solo se descarga después de iniciar sesión o al abrir un enlace de cliente.
 *
 * Según quién entra se cargan datos distintos:
 * - Personal (Pluz, contratista, técnico): las citas que su rol puede ver.
 * - Cliente con enlace (#/c/<token>): su cita y la ocupación de las cuadrillas (sin datos personales).
 * - Registro por QR (#/agendar): solo la ocupación, para ofrecer franjas con cupo. */
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { getBackend, ONLINE, type Backend } from '../lib/backend';
import { startLive } from '../lib/backend/live';
import { attachSync, loadSeen, type Scope, type Sync } from '../lib/backend/sync';
import { workingToday } from '../lib/data/calendar';
import { createGraph, loadGeoData } from '../lib/data/graph';
import { createDomainData, type DomainData } from '../lib/data/domain';
import { createRouting, type Routing } from '../lib/routing/engine';
import { createRoutingClient, type RoutingClient } from '../lib/routing/worker-client';
import { createStore, type HubStore } from '../lib/rules/store';
import type { RouteCfg } from '../lib/rules/types';
import { toast } from '../components/ui/Toast';

export interface Hub {
  data: DomainData;
  routing: Routing;
  worker: RoutingClient;
  store: HubStore;
  backend: Backend;
  sync: Sync;
  scope: Scope;
}

const SEED_KEY = 'hubcitas:semilla';
/* Versión de la cobertura geográfica: si cambia la red vial, los datos guardados con la red
 * anterior (otros distritos e intersecciones) se descartan y se cargan los de ejemplo nuevos. */
const DATA_VERSION = 'cobertura-23-distritos';
const VERSION_KEY = 'hubcitas:version';
const linkBase = () => location.origin + location.pathname + '#/c/';

/* Crea un estado con las 34 citas de ejemplo (fechas relativas a hoy). */
export function seededStore(data: DomainData, routing: Routing) {
  return createStore(data, routing, { linkBase });
}

async function build(scope: Scope): Promise<Hub> {
  const geo = await loadGeoData();
  const graph = createGraph(geo);
  const data = createDomainData(geo, new Date(), graph);
  const routing = createRouting(graph);
  const worker = createRoutingClient(routing);
  const backend = await getBackend();
  const empty = () => createStore(data, routing, { linkBase, seed: false });
  let store: HubStore;

  if (backend.kind === 'local') {
    // Modo local: todo vive en este navegador. Las citas de ejemplo se renuevan cada día si
    // todavía no hay solicitudes reales registradas.
    let stale = false;
    try { stale = localStorage.getItem(VERSION_KEY) !== DATA_VERSION; } catch { /* nada */ }
    if (stale) {
      try {
        ['hubcitas:citas', 'hubcitas:config', 'hubcitas:incidentes', SEED_KEY].forEach((k) => localStorage.removeItem(k));
        localStorage.setItem(VERSION_KEY, DATA_VERSION);
      } catch { /* nada */ }
    }
    const d = await backend.loadStaff();
    let seedDay: string | null = null;
    try { seedDay = localStorage.getItem(SEED_KEY); } catch { /* nada */ }
    const onlySeed = !d || d.appts.every((a) => !a.origin);
    if (d && !(onlySeed && seedDay !== workingToday(new Date()))) {
      store = empty();
      store.hydrate(d.appts, d.changes, loadSeen());
      applyConfig(store, d.config);
    } else {
      store = seededStore(data, routing);
      await backend.saveAppts(store.state.appts);
      await backend.saveChanges(store.state.changes);
      try { localStorage.setItem(SEED_KEY, workingToday(new Date())); } catch { /* nada */ }
    }
  } else if (scope.kind === 'staff') {
    const d = await backend.loadStaff();
    if (d) {
      store = empty();
      store.hydrate(d.appts, d.changes, loadSeen());
      applyConfig(store, d.config);
    } else if (scope.role === 'pluz') {
      // Base de datos vacía: Pluz carga las citas de ejemplo la primera vez.
      store = seededStore(data, routing);
      await backend.saveAppts(store.state.appts);
      await backend.saveChanges(store.state.changes);
    } else {
      store = empty();
    }
  } else {
    const p = await backend.loadPublic(scope.kind === 'client' ? scope.token : undefined);
    store = empty();
    store.hydrate([...p.occupancy, ...(p.own ? [p.own] : [])], []);
  }

  // En modo local un solo estado sirve a todas las pantallas de esta pestaña.
  const syncScope: Scope = backend.kind === 'local' ? { kind: 'staff', role: 'pluz' } : scope;
  const sync = attachSync(store, backend, syncScope, (msg) => toast('No se pudo guardar el último cambio: ' + msg, 'error'));
  startLive(backend, store, worker, {
    staff: syncScope.kind === 'staff',
    pluz: syncScope.kind === 'staff' && syncScope.role === 'pluz'
  });
  return { data, routing, worker, store, backend, sync, scope };
}

function applyConfig(store: HubStore, config: Record<string, unknown>) {
  for (const c of ['A', 'B'] as const) {
    const v = config['ruta:' + c] as Partial<RouteCfg> | undefined;
    if (v) store.state.routeCfg[c] = { ...store.state.routeCfg[c], ...v };
  }
}

const hubs = new Map<string, Promise<Hub>>();
const scopeKey = (s: Scope) => (!ONLINE ? 'local' : s.kind === 'staff' ? 'staff:' + s.role : s.kind === 'client' ? 'client:' + s.token : 'registro');
export function loadHub(scope: Scope): Promise<Hub> {
  const key = scopeKey(scope);
  let p = hubs.get(key);
  if (!p) {
    p = build(scope);
    p.catch(() => hubs.delete(key));
    hubs.set(key, p);
  }
  return p;
}
/* Al cerrar sesión en modo en línea se descartan los datos del rol anterior. */
export function forgetHubs() { hubs.clear(); }

const HubContext = createContext<Hub | null>(null);

export function HubProvider({ scope, children, fallback }: { scope: Scope; children: ReactNode; fallback: ReactNode }) {
  const [hub, setHub] = useState<Hub | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = scopeKey(scope);
  useEffect(() => {
    let alive = true;
    setHub(null);
    loadHub(scope).then((h) => { if (alive) setHub(h); }).catch((e: Error) => {
      if (alive) setError(/geo|fetch|red vial|Failed/i.test(e.message) ? 'No se pudo cargar el mapa de calles. Revisa tu conexión y recarga la página.' : 'No se pudieron cargar los datos: ' + e.message);
    });
    return () => { alive = false; };
    // La clave resume el alcance; el objeto cambia en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (error) return <div className="loading" role="alert"><p>{error}</p></div>;
  if (!hub) return <>{fallback}</>;
  return <HubContext.Provider value={hub}>{children}</HubContext.Provider>;
}

/* Devuelve el dominio y vuelve a dibujar el componente cuando cambia el estado compartido. */
export function useHub(): Hub & { version: number } {
  const hub = useContext(HubContext);
  if (!hub) throw new Error('useHub fuera de HubProvider');
  const version = useSyncExternalStore(hub.store.subscribe, hub.store.getVersion);
  return { ...hub, version };
}

export function Loading({ text = 'Cargando…' }: { text?: string }) {
  return <div className="loading" role="status"><span className="spinner" aria-hidden="true" /><p>{text}</p></div>;
}
