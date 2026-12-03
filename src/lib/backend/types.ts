/* Capa de datos: misma interfaz para el modo local (este navegador) y Supabase (en línea).
 * La aplicación no sabe cuál está activo; `getBackend()` elige según las variables de entorno. */
import type { Account } from '../../app/accounts';
import type { Appt, Change, FunnelEvent, Incident, Position } from '../rules/types';

export interface StaffData {
  appts: Appt[];
  changes: Change[];
  config: Record<string, unknown>;
}

export interface PublicData {
  own: Appt | null;
  /* Ocupación de las cuadrillas (sin datos personales) para calcular cupos y rutas. */
  occupancy: Appt[];
}

export type VerifyResult = 'ok' | 'incorrecto' | 'bloqueado' | 'no_existe';
export type OtpResult = 'ok' | 'incorrecto' | 'bloqueado' | 'vencido';

export interface Watchers {
  appt?: (a: Appt) => void;
  change?: (c: Change) => void;
  config?: (key: string, value: unknown) => void;
  incidents?: (list: Incident[]) => void;
  position?: (p: Position) => void;
  event?: (e: FunnelEvent) => void;
}

export interface Backend {
  kind: 'local' | 'supabase';
  /* ---- Sesión ---- */
  signIn(user: string, password: string): Promise<Account>;
  restore(): Promise<Account | null>;
  signOut(): Promise<void>;
  /* ---- Personal (Pluz, contratista, técnico) ---- */
  loadStaff(): Promise<StaffData | null>;
  saveAppts(list: Appt[]): Promise<void>;
  saveChanges(list: Change[]): Promise<void>;
  saveConfig(key: string, value: unknown): Promise<void>;
  revealDni(id: string): Promise<string>;
  maskedDni(): Promise<Record<string, string>>;
  logExport(detail: string): Promise<void>;
  /* ---- Cliente (sin iniciar sesión; el token del enlace identifica la cita) ---- */
  loadPublic(token?: string): Promise<PublicData>;
  saveOwn(token: string, a: Appt, changes: Change[]): Promise<void>;
  register(a: Appt, dni: string, consent: { data: boolean; reminders: boolean; version: string }, changes: Change[]): Promise<{ id: string; token: string }>;
  findOpen(dni: string, phone: string): Promise<string | null>;
  verifyIdentity(token: string, last3: string): Promise<VerifyResult>;
  erase(token: string): Promise<void>;
  sendOtp(phone: string): Promise<{ simulated: string | null }>;
  verifyOtp(phone: string, code: string): Promise<OtpResult>;
  logEvent(e: FunnelEvent): Promise<void>;
  savePush(token: string, sub: PushSubscriptionJSON): Promise<void>;
  sendPush(token: string, title: string, body: string): Promise<boolean>;
  /* ---- Reportes, incidentes y posiciones ---- */
  loadEvents(): Promise<FunnelEvent[]>;
  loadIncidents(): Promise<Incident[]>;
  saveIncident(i: Incident): Promise<void>;
  publishPosition(p: Position): void;
  /* ---- Tiempo real ---- */
  watch(w: Watchers, scope: 'staff' | 'public', token?: string): () => void;
}
