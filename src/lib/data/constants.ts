/* Reglas de capacidad, cuadrillas y zonas (de js/data.js, sin cambios de valores). */
import type { LatLng } from './graph';

export const STATUSES = [
  'Pendiente de contacto', 'Franja ofrecida', 'Confirmada', 'Recordada', 'En camino',
  'Realizada', 'Reprogramada', 'Cancelada', 'Cliente ausente'
] as const;
export type Status = (typeof STATUSES)[number] | 'No realizada';

export const ZONES = ['Ancón', 'Santa Rosa', 'Puente Piedra', 'Carabayllo', 'Comas', 'Los Olivos', 'Independencia', 'San Martín de Porres', 'San Juan de Lurigancho', 'Rímac', 'Cercado de Lima', 'Breña', 'Jesús María', 'Pueblo Libre', 'Magdalena del Mar', 'San Miguel', 'Callao', 'Bellavista', 'Carmen de la Legua', 'La Perla', 'La Punta', 'Ventanilla', 'Mi Perú'] as const;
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

/* Contratista responsable de cada distrito: A = Lima Norte y San Juan de Lurigancho,
 * B = Lima Centro y Callao. */
export const CONTRACTOR_OF: Record<Zone, ContractorId> = Object.fromEntries(ZONES.map((z, i) => [z, i < 10 ? 'A' : 'B'])) as Record<Zone, ContractorId>;

/* Zona de trabajo de cada cuadrilla (centro del sector que atiende). */
export const CREW_ZONES: Record<ContractorId, Record<string, CrewZone>> = {
    A: { 1: { name: 'Los Olivos · San Martín de Porres', center: [-11.9950, -77.0750] }, 2: { name: 'Comas · Puente Piedra · Carabayllo', center: [-11.9350, -77.0550] }, 3: { name: 'San Juan de Lurigancho · Rímac', center: [-12.0000, -77.0050] } },
  B: { 1: { name: 'Cercado de Lima · Breña', center: [-12.0550, -77.0450] }, 2: { name: 'Pueblo Libre · San Miguel · Jesús María', center: [-12.0800, -77.0750] }, 3: { name: 'Callao · Ventanilla', center: [-12.0500, -77.1200] } }
};

export interface PlaceDef {
  label: string;
  address: string;
  zone: Zone;
  pt: LatLng;
}

export type PlaceKey = 'baseA' | 'baseB' | 'sedeAte' | 'almacen';
export const PLACE_DEFS: Record<PlaceKey, PlaceDef> = {
  baseA: { label: 'Base Contratista A', address: 'Av. Carlos Alberto Izaguirre', zone: 'Los Olivos', pt: [-11.99106, -77.07150] },
  baseB: { label: 'Base Contratista B', address: 'Av. Comandante Pérez Salmón', zone: 'Callao', pt: [-12.05344, -77.11284] },
  sedeAte: { label: 'Sede Pluz San Miguel', address: 'Av. de La Marina', zone: 'San Miguel', pt: [-12.07780, -77.08297] },
  almacen: { label: 'Almacén Independencia', address: 'Av. Túpac Amaru', zone: 'Independencia', pt: [-11.99340, -77.05449] }
};

/* Direcciones de ejemplo (calles reales, numeración ficticia) para el agendamiento rápido. */
export const ADDRESS_DEFS: Record<Zone, [string, number, number][]> = {
  'Ancón': [['Calle Trujillo 754', -11.73194, -77.13753], ['Av. Marañon 1148', -11.73108, -77.14455]],
  'Santa Rosa': [['Av. Principal 1910', -11.79527, -77.16740], ['Av. Playa Hondeable 1932', -11.82061, -77.16482]],
  'Puente Piedra': [['Av. Rosa Luz 1372', -11.88206, -77.07183], ['Av. Saenz Peña 961', -11.86791, -77.07465]],
  'Carabayllo': [['Av. Camino Real 1825', -11.86937, -77.03016], ['Calle 5 1638', -11.84256, -77.05010]],
  'Comas': [['Av. 22 de Agosto 1301', -11.94620, -77.06027], ['Av. 22 de Agosto 591', -11.94517, -77.06646]],
  'Los Olivos': [['Av. Angélica Gamarra 1357', -12.00531, -77.06803], ['Av. Los Jazmines 326', -11.98022, -77.07805]],
  'Independencia': [['María Parado de Bellido 1772', -11.99603, -77.05504], ['Los Aravicus 1020', -11.98775, -77.05705]],
  'San Martín de Porres': [['Av. Alcides Vigo 1768', -12.00421, -77.09487], ['Av. Canta Callao 1491', -11.98731, -77.10374]],
  'San Juan de Lurigancho': [['Av. 13 de Enero 530', -12.00380, -77.00242], ['Av. Canto Grande 615', -11.97978, -77.01168]],
  'Rímac': [['Av. 9 de Octubre 830', -12.04199, -77.02143], ['Av. Domingo Angulo 1627', -12.03252, -77.02727]],
  'Cercado de Lima': [['Jr. Rufino Torrico 1406', -12.04949, -77.03805], ['Jr. Cangallo 1580', -12.05145, -77.02113]],
  'Breña': [['Av. 28 de Julio 283', -12.06527, -77.04566], ['Jr. Loreto 1201', -12.06352, -77.05312]],
  'Jesús María': [['Av. Eduardo Avaroa 689', -12.08812, -77.05063], ['Av. de la Peruanidad 388', -12.06492, -77.03924]],
  'Pueblo Libre': [['Av. Santa Gertrudis 1541', -12.06792, -77.07360], ['Av. Simón Bolivar 1282', -12.07218, -77.06881]],
  'Magdalena del Mar': [['Jr. Miguel Grau 150', -12.09226, -77.07422], ['Av. Brasil 844', -12.09485, -77.07023]],
  'San Miguel': [['Av. Mariano Cornejo 964', -12.06849, -77.07790], ['Calle Los Tulipanes 916', -12.06426, -77.07832]],
  'Callao': [['Av. Carlos Alberto Izaguirre 1299', -11.98715, -77.11607], ['Av. Perú 1120', -12.02972, -77.09529]],
  'Bellavista': [['Av. Elmer Faucett 338', -12.05568, -77.09765], ['Av. República de Venezuela 1137', -12.06241, -77.09725]],
  'Carmen de la Legua': [['Av. 12 de Octubre 915', -12.03831, -77.09115], ['Av. 28 de Julio 1829', -12.04577, -77.09791]],
  'La Perla': [['Av. de los Insurgentes 1255', -12.07187, -77.10499], ['Av. de La Marina 1081', -12.06808, -77.11506]],
  'La Punta': [['Av. Agustín Gamarra 1160', -12.06736, -77.15806], ['Av. Almirante Miguel Grau 1278', -12.07275, -77.16364]],
  'Ventanilla': [['Av. Los Cedros 1668', -11.83517, -77.13552], ['Av. Bolivia 1775', -11.83801, -77.12392]],
  'Mi Perú': [['Av. Cuzco 1543', -11.85432, -77.12079], ['Av. Tumbes 1916', -11.85175, -77.12181]]
};

/* Escenario ampliado solo para el laboratorio de rutas (12 viviendas ficticias en calles reales
 * de la zona de la Cuadrilla A1). [dirección, lat, lng, distrito] */
export const LAB_DEFS: [string, number, number, Zone][] = [
  ['Av. Tomás Valle 310', -12.01211, -77.07513, 'San Martín de Porres'],
  ['Av. Panamericana Norte 1374', -12.00411, -77.06220, 'Los Olivos'],
  ['Av. Los Olivos 1062', -11.98518, -77.09404, 'San Martín de Porres'],
  ['Calle Los Pinos 1087', -11.97877, -77.09171, 'San Martín de Porres'],
  ['Av. Tomás Valle 1840', -12.00985, -77.06665, 'San Martín de Porres'],
  ['Av. Río Marañon 1383', -11.97178, -77.07604, 'Los Olivos'],
  ['Av. Universitaria 1035', -12.00605, -77.08279, 'San Martín de Porres'],
  ['Av. Santiago Antúnez de Mayolo 1061', -11.99567, -77.08087, 'Los Olivos'],
  ['Av. Gerrado Unger 614', -11.97662, -77.06025, 'Los Olivos'],
  ['Av. Carlos Alberto Izaguirre 923', -11.98988, -77.06467, 'Los Olivos'],
  ['Av. Indoamerica 1222', -11.98644, -77.05306, 'Independencia'],
  ['Av. Los Alisos 1530', -11.98388, -77.07203, 'Los Olivos']
];
export const LAB_SLOTS = ['08:00–10:00', '10:00–12:00', '08:00–10:00', '10:00–12:00', '12:00–14:00', '10:00–12:00', '12:00–14:00', '14:00–16:00', '14:00–16:00', '16:00–18:00', '16:00–18:00', '14:00–16:00'];
