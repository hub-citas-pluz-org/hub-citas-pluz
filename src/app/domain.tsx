/* Carga diferida del dominio (red vial, motor de rutas y reglas) y acceso desde React.
 * La red vial solo se descarga después de iniciar sesión o al abrir un enlace de cliente. */
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createGraph, loadGeoData } from '../lib/data/graph';
import { createDomainData, type DomainData } from '../lib/data/domain';
import { createRouting, type Routing } from '../lib/routing/engine';
import { createRoutingClient, type RoutingClient } from '../lib/routing/worker-client';
import { createStore, type HubStore } from '../lib/rules/store';

export interface Hub {
  data: DomainData;
  routing: Routing;
  worker: RoutingClient;
  store: HubStore;
}

let hubPromise: Promise<Hub> | null = null;
export function loadHub(): Promise<Hub> {
  if (!hubPromise) {
    hubPromise = loadGeoData().then((geo) => {
      const graph = createGraph(geo);
      const data = createDomainData(geo, new Date(), graph);
      const routing = createRouting(graph);
      const store = createStore(data, routing, {
        linkBase: () => location.origin + location.pathname + '#/c/'
      });
      return { data, routing, worker: createRoutingClient(routing), store };
    });
  }
  return hubPromise;
}

const HubContext = createContext<Hub | null>(null);

export function HubProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const [hub, setHub] = useState<Hub | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    loadHub().then((h) => { if (alive) setHub(h); }).catch(() => { if (alive) setError('No se pudo cargar el mapa de calles. Revisa tu conexión y recarga la página.'); });
    return () => { alive = false; };
  }, []);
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
