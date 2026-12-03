/* Datos en vivo que no son citas: posiciones de los técnicos (cada 5 s), incidentes de tráfico
 * reportados (tipo Waze) y eventos del formulario del cliente (para Reportes). */
import { create } from 'zustand';
import type { Spot } from '../routing/engine';
import type { RoutingClient } from '../routing/worker-client';
import type { HubStore } from '../rules/store';
import type { FunnelEvent, Incident, IncidentType, Position } from '../rules/types';
import type { Backend } from './types';

export const INCIDENT_TYPES: Record<IncidentType, { label: string; factor: number; radius: number }> = {
  trafico: { label: 'Tráfico intenso', factor: 1.8, radius: 300 },
  obra: { label: 'Obra en la vía', factor: 2.2, radius: 250 },
  accidente: { label: 'Accidente', factor: 3, radius: 250 },
  cerrada: { label: 'Vía cerrada', factor: 8, radius: 150 },
  lluvia: { label: 'Lluvia fuerte', factor: 1.4, radius: 1500 },
  peligro: { label: 'Peligro en la vía', factor: 1.5, radius: 200 },
  otro: { label: 'Otro', factor: 1.3, radius: 200 }
};
export const INCIDENT_MINUTES = 60;

interface LiveState {
  positions: Record<string, Position>;
  incidents: Incident[];
  events: FunnelEvent[];
}
export const useLive = create<LiveState>(() => ({ positions: {}, incidents: [], events: [] }));

/* Clave de la posición de una cuadrilla. */
export const crewKey = (contractor: string, crew: string) => contractor + '-' + crew;
/* Una posición se considera vigente por 2 minutos. */
export const isFresh = (p?: Position) => !!p && Date.now() - Date.parse(p.at) < 120_000;

export function toSpots(list: Incident[]): Spot[] {
  const now = new Date().toISOString();
  return list.filter((i) => i.expires > now).map((i) => ({ lat: i.lat, lng: i.lng, radius: i.radius, factor: INCIDENT_TYPES[i.type].factor }));
}

export function startLive(backend: Backend, store: HubStore, worker: RoutingClient, opts: { staff: boolean; pluz: boolean; token?: string }) {
  const applyIncidents = (list: Incident[]) => {
    const now = new Date().toISOString();
    const active = list.filter((i) => i.expires > now);
    useLive.setState({ incidents: active });
    void worker.setSpots(toSpots(active)).then(() => store.emit());
  };
  if (opts.staff) void backend.loadIncidents().then(applyIncidents).catch(() => {});
  if (opts.pluz) void backend.loadEvents().then((events) => useLive.setState({ events })).catch(() => {});
  const stop = backend.watch({
    position(p) { useLive.setState((s) => ({ positions: { ...s.positions, [crewKey(p.contractor, p.crew)]: p } })); },
    incidents: opts.staff ? applyIncidents : undefined,
    event: opts.pluz ? (e) => useLive.setState((s) => ({ events: [...s.events, e] })) : undefined
  }, opts.staff ? 'staff' : 'public');
  // Los incidentes vencen solos: se revisa cada minuto.
  const t = setInterval(() => { const l = useLive.getState().incidents; if (l.some((i) => i.expires <= new Date().toISOString())) applyIncidents(l); }, 60_000);
  return () => { stop(); clearInterval(t); };
}

export async function reportIncident(backend: Backend, store: HubStore, worker: RoutingClient, inc: Omit<Incident, 'id' | 'at' | 'expires' | 'confirms'>) {
  const now = new Date();
  const full: Incident = { ...inc, id: crypto.randomUUID(), at: now.toISOString(), expires: new Date(now.getTime() + INCIDENT_MINUTES * 60_000).toISOString(), confirms: 0 };
  await backend.saveIncident(full);
  const list = [...useLive.getState().incidents.filter((i) => i.id !== full.id), full];
  useLive.setState({ incidents: list });
  await worker.setSpots(toSpots(list));
  store.emit();
  return full;
}

export async function updateIncident(backend: Backend, store: HubStore, worker: RoutingClient, inc: Incident) {
  await backend.saveIncident(inc);
  const now = new Date().toISOString();
  const list = useLive.getState().incidents.map((i) => (i.id === inc.id ? inc : i)).filter((i) => i.expires > now);
  useLive.setState({ incidents: list });
  await worker.setSpots(toSpots(list));
  store.emit();
}
