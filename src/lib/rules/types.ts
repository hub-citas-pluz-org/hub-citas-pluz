import type { ContractorId, Status, Zone } from '../data/constants';
import type { LatLng } from '../data/graph';
import type { StopBase } from '../routing/engine';

export interface HistoryItem {
  kind: string;
  text: string;
  actor: string;
  at: string;
}

export interface SlotOption {
  date: string;
  slot: string;
}

export interface ChatMsg {
  from: 'pluz' | 'cliente';
  text: string;
  at: string;
  link?: boolean;
  quick?: boolean;
  options?: SlotOption[];
}

export type AssignMode = 'zona' | 'apoyo' | 'manual' | 'sin';

export interface Assign {
  mode: AssignMode;
  home: string;
  detour?: number;
  reason?: string;
}

/* Una solicitud de visita técnica (cita). */
export interface Appt {
  id: string;
  name: string;
  phone: string;
  zone: Zone;
  address: string;
  pt: LatLng;
  node: number;
  status: Status;
  contractor: ContractorId;
  crew: string | null;
  requested: string;
  date: string | null;
  slot: string | null;
  attempts: number;
  addressValid: boolean;
  dni: string;
  token: string;
  history: HistoryItem[];
  chat: ChatMsg[];
  representative: string | null;
  comment: string;
  arrived: boolean;
  needsConfirm?: boolean;
  assign?: Assign;
  eta?: string;
  result?: string;
  quick?: boolean;
  /* ---- Campos de las fases 2 a 6 (opcionales; las citas de ejemplo no los traen) ---- */
  /* Por dónde llegó la solicitud. */
  origin?: 'link' | 'qr' | 'pluz';
  /* Campaña del QR (jurado, clientes, compañeros…), para segmentar los reportes. */
  campaign?: string;
  /* Quién recibe al técnico. */
  receiver?: Receiver;
  /* Código de 4 dígitos que el cliente entrega al técnico. */
  visitCode?: string;
  /* La visita se cerró con el código correcto del cliente. */
  verified?: boolean;
  consent?: Consent;
  flags?: ApptFlags;
  /* Recordatorios ya enviados: tipo → fecha y hora ISO. */
  reminders?: Record<string, string>;
  /* Canales de recordatorio elegidos por el cliente. */
  channels?: ReminderChannel[];
  arrivedAt?: string;
  calledAt?: string;
  /* Foto de la fachada (cliente ausente): ruta en Storage o imagen reducida. */
  photo?: string;
  /* Motivo cuando la visita no se pudo realizar. */
  failReason?: string;
  /* Distancia en metros entre la dirección escrita y el pin del mapa. */
  geocodeDistance?: number;
}

export type ReminderChannel = 'chat' | 'calendario' | 'push' | 'sms';

export interface Receiver {
  type: 'titular' | 'familiar' | 'otra';
  name?: string;
  phone?: string;
}

export interface Consent {
  version: string;
  at: string;
  data: boolean;
  reminders: boolean;
}

export interface ApptFlags {
  fueraCobertura?: boolean;
  direccionPorValidar?: boolean;
  noPuede?: boolean;
  datosBorrados?: boolean;
}

/* Evento del embudo del formulario del cliente (para Reportes). */
export interface FunnelEvent {
  session: string;
  origin: 'link' | 'qr';
  campaign: string;
  step: string;
  type: 'inicio' | 'paso' | 'error' | 'fin' | 'abandono';
  field?: string;
  detail?: string;
  at: string;
  apptId?: string;
}

/* Incidente de tráfico reportado (tipo Waze). */
export interface Incident {
  id: string;
  type: IncidentType;
  lat: number;
  lng: number;
  radius: number;
  note?: string;
  by: string;
  at: string;
  expires: string;
  confirms: number;
}
export type IncidentType = 'trafico' | 'obra' | 'accidente' | 'cerrada' | 'lluvia' | 'peligro' | 'otro';

/* Posición en vivo de un técnico. */
export interface Position {
  contractor: string;
  crew: string;
  lat: number;
  lng: number;
  at: string;
  apptId?: string | null;
}

export interface Change {
  seq: number;
  id: string;
  contractor: ContractorId;
  kind: string;
  text: string;
  actor: string;
  at: string;
}

export interface ApptStop extends StopBase {
  a: Appt;
}

export interface FitResult {
  ok: boolean;
  reason?: string;
  crew?: string;
  contractor?: ContractorId;
  detour?: number;
  eta?: number;
  start?: number;
  dayFour?: boolean;
  role?: 'zona' | 'apoyo';
  home?: string;
  homeReason?: string;
  km?: number;
}

export interface RouteCfg {
  start: 'baseA' | 'baseB' | 'sedeAte' | 'almacen';
  end: 'baseA' | 'baseB' | 'sedeAte' | 'almacen';
  depart: number;
  service: number;
  cond: Record<string, boolean>;
}
