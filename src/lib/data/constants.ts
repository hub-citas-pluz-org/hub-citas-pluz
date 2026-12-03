/* Reglas de capacidad, cuadrillas y zonas (de js/data.js, sin cambios de valores). */
import type { LatLng } from './graph';

export const STATUSES = [
  'Pendiente de contacto', 'Franja ofrecida', 'Confirmada', 'Recordada', 'En camino',
  'Realizada', 'Reprogramada', 'Cancelada', 'Cliente ausente'
] as const;
export type Status = (typeof STATUSES)[number] | 'No realizada';

export const ZONES = ['Santa Anita', 'Ate', 'La Molina'] as const;
export type Zone = (typeof ZONES)[number];

export type ContractorId = 'A' | 'B';
export const CONTRACTORS: Record<ContractorId, string> = { A: 'Contratista A', B: 'Contratista B' };
export const CREWS = ['1', '2', '3'] as const;

export const CREW_SLOT_CAPACITY = 2; // visitas por cuadrilla y franja
export const CREW_DAY_CAPACITY = 5; // visitas por cuadrilla y día
export const SUPPORT_KM = 5; // la cuadrilla más cercana apoya si su zona está a 5 km o menos de la visita
export const SUPPORT_DETOUR = 20; // y si el desvío que le causa no supera 20 minutos
export const MAX_DETOUR_DAY4 = 25; // día 4: desvío máximo en minutos

export interface CrewZone {
  name: string;
  center: LatLng;
}

/* Zona de trabajo de cada cuadrilla (centro del sector que atiende). */
export const CREW_ZONES: Record<ContractorId, Record<string, CrewZone>> = {
  A: {
    1: { name: 'Santa Anita Oeste', center: [-12.044, -76.976] },
    2: { name: 'Santa Anita Este', center: [-12.04, -76.952] },
    3: { name: 'Ate Vitarte', center: [-12.033, -76.922] }
  },
  B: {
    1: { name: 'La Molina Norte', center: [-12.074, -76.938] },
    2: { name: 'La Molina Sur', center: [-12.09, -76.925] },
    3: { name: 'Ate Sur · Mayorazgo', center: [-12.058, -76.948] }
  }
};

export interface PlaceDef {
  label: string;
  address: string;
  zone: Zone;
  pt: LatLng;
}

export type PlaceKey = 'baseA' | 'baseB' | 'sedeAte' | 'almacen';
export const PLACE_DEFS: Record<PlaceKey, PlaceDef> = {
  baseA: { label: 'Base Contratista A', address: 'Av. Los Ruiseñores', zone: 'Santa Anita', pt: [-12.0469, -76.96845] },
  baseB: { label: 'Base Contratista B', address: 'Av. Los Fresnos', zone: 'La Molina', pt: [-12.08929, -76.94809] },
  sedeAte: { label: 'Sede Pluz Ate', address: 'Av. Nicolás Ayllón', zone: 'Ate', pt: [-12.02385, -76.91351] },
  almacen: { label: 'Almacén Santa Anita', address: 'Av. Nicolás Ayllón', zone: 'Santa Anita', pt: [-12.05824, -76.97304] }
};

/* Direcciones de ejemplo (calles reales, numeración ficticia) para el agendamiento rápido. */
export const ADDRESS_DEFS: Record<Zone, [string, number, number][]> = {
  'Santa Anita': [['Calle María Parado de Bellido 310', -12.04023, -76.98411], ['Calle Estrada Marthney 77', -12.04919, -76.95159], ['Jr. Huyana 905', -12.03988, -76.96453], ['Av. Ferrocarril 52', -12.03446, -76.96684]],
  'Ate': [['Calle San Luis 640', -12.02354, -76.94147], ['Calle Conquistadores 215', -12.03824, -76.89998], ['Calle Monteverde 98', -12.04736, -76.91702], ['Calle Guadalajara 433', -12.05808, -76.93988]],
  'La Molina': [['Jr. Costa Azul 120', -12.07139, -76.95032], ['Calle Los Rosales 560', -12.09628, -76.93947], ['Calle La Ramada 88', -12.07808, -76.90519], ['Jr. Michigan 301', -12.08782, -76.92819]]
};

/* Escenario ampliado solo para el laboratorio de rutas (12 viviendas ficticias en calles reales). */
export const LAB_SLOTS = ['08:00–10:00', '10:00–12:00', '08:00–10:00', '10:00–12:00', '12:00–14:00', '10:00–12:00', '12:00–14:00', '14:00–16:00', '14:00–16:00', '16:00–18:00', '16:00–18:00', '14:00–16:00'];
