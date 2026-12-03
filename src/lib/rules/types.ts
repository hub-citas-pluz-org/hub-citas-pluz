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
  /* Versión en el servidor: evita que dos personas pisen sus cambios. */
  version?: number;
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
