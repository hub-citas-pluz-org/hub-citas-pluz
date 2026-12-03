/* Carga diferida del dominio (red vial, motor de rutas y reglas) y acceso desde React.
 * La red vial solo se descarga después de iniciar sesión o al abrir un enlace de cliente.
 * Los datos vienen de la capa de datos (src/lib/api): Supabase o el modo en memoria. */
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createGraph, loadGeoData } from '../lib/data/graph';
import { createDomainData, type DomainData } from '../lib/data/domain';
import { createRouting, type Routing } from '../lib/routing/engine';
import { createRoutingClient, type RoutingClient } from '../lib/routing/worker-client';
import { createStore, type HubStore } from '../lib/rules/store';
import { configurarMemoria, obtenerApi, type DataAdapter } from '../lib/api';
import { cargarInicial, conectar, type Conexion } from '../lib/api/conectar';
import { crearDb } from '../lib/api/servidor-memoria';
import { toast } from '../components/ui/Toast';
import { setUi, useUi } from './ui-state';

export interface Hub {
  data: DomainData;
  routing: Routing;
  worker: RoutingClient;
  store: HubStore;
  api: DataAdapter;
  conexion: Conexion;
}

/* De dónde vienen los datos: la sesión del personal o el enlace de un cliente. */
export type Fuente = { tipo: 'personal'; usuario: string } | { tipo: 'cliente'; token: string };

interface Base { data: DomainData; routing: Routing; worker: RoutingClient }
let basePromise: Promise<Base> | null = null;
function loadBase(): Promise<Base> {
  if (!basePromise) {
    basePromise = loadGeoData().then((geo) => {
      const graph = createGraph(geo);
      const data = createDomainData(geo, new Date(), graph);
      const routing = createRouting(graph);
      return { data, routing, worker: createRoutingClient(routing) };
    });
    basePromise.catch(() => { basePromise = null; });
  }
  return basePromise;
}

// Semilla del modo en memoria: las 34 citas inventadas, armadas por las mismas reglas.
configurarMemoria(async () => {
  const { data, routing } = await loadBase();
  return {
    hoy: data.today,
    semilla: () => {
      const s = createStore(data, routing).state;
      return crearDb(s.appts, s.changes, s.seq, s.lastSeen);
    }
  };
});

const linkBase = () => location.origin + location.pathname + '#/c/';
const hubs = new Map<string, Promise<Hub>>();
const clave = (f: Fuente) => (f.tipo === 'personal' ? 'p:' + f.usuario : 'c:' + f.token);

export function loadHub(f: Fuente): Promise<Hub> {
  const k = clave(f);
  let p = hubs.get(k);
  if (!p) {
    p = (async () => {
      const [base, api] = await Promise.all([loadBase(), obtenerApi()]);
      const token = f.tipo === 'cliente' ? f.token : undefined;
      const store = createStore(base.data, base.routing, { linkBase, initial: await cargarInicial(api, token) });
      const conexion = conectar(store, api, {
        token,
        alError: (m) => toast(m, 'error'),
        alRenombrar: (prov, id) => { const q = useUi.getState().quick; if (q.created === prov) setUi({ quick: { ...q, created: id } }); }
      });
      return { ...base, store, api, conexion };
    })();
    p.catch(() => hubs.delete(k));
    hubs.set(k, p);
  }
  return p;
}

/* Al cerrar sesión se desconectan los datos del personal. */
export function cerrarHubs() {
  for (const [k, p] of hubs) {
    if (!k.startsWith('p:')) continue;
    hubs.delete(k);
    p.then((h) => h.conexion.cerrar()).catch(() => undefined);
  }
}

const HubContext = createContext<Hub | null>(null);

export function HubProvider({ fuente, children, fallback }: { fuente: Fuente; children: ReactNode; fallback: ReactNode }) {
  const [hub, setHub] = useState<{ k: string; h: Hub } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const k = clave(fuente);
  useEffect(() => {
    let alive = true;
    setError(null);
    loadHub(fuente).then((h) => { if (alive) setHub({ k, h }); }).catch((e: Error) => {
      if (alive) setError(e.name === 'ErrorDatos' ? e.message : 'No se pudo cargar la información. Revisa tu conexión y recarga la página.');
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `k` resume la fuente
  }, [k]);
  if (error) return <div className="loading" role="alert"><p>{error}</p></div>;
  if (!hub || hub.k !== k) return <>{fallback}</>;
  return <HubContext.Provider value={hub.h}>{children}</HubContext.Provider>;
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
