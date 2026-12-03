/* Contrato de la capa de datos. La app habla siempre con un "adaptador":
 *  - memoria: simula el servidor en el navegador (sin claves) y sincroniza pestañas;
 *  - supabase: base de datos real, con permisos por rol en el servidor.
 * Ambos aplican las mismas reglas y entregan a cada rol solo lo que puede ver. */
import type { Account } from '../../app/accounts';
import type { ContractorId, Status } from '../data/constants';
import type { Appt, Change } from '../rules/types';

/* Lo que ve un rol del personal. */
export interface Tablero {
  hoy: string;
  citas: Appt[];
  cambios: Change[];
  seq: number;
  vistos: Record<ContractorId, number>;
}

/* Lugar ocupado en una ruta (sin datos de nadie): sirve al cliente para ver horarios reales. */
export interface Ocupacion {
  crew: string;
  date: string;
  slot: string;
  node: number;
  status: Status;
}

export interface VistaCliente {
  hoy: string;
  cita: Appt;
  ocupacion: Ocupacion[];
}

export interface CitaCambio {
  id: string;
  version?: number;
  campos: Partial<Pick<Appt, CampoEditable>>;
}
export interface EventoNuevo { id: string; kind: string; text: string; actor: string }
export interface MensajeNuevo { id: string; from: 'pluz' | 'cliente'; text: string; link?: boolean; quick?: boolean; options?: Appt['chat'][number]['options'] }
export interface CambioNuevo { id: string; kind: string; text: string; actor: string }

/* Diferencia entre el estado antes y después de una acción. */
export interface Diff {
  citas: CitaCambio[];
  eventos: EventoNuevo[];
  mensajes: MensajeNuevo[];
  cambios: CambioNuevo[];
  nuevas: SolicitudNueva[];
}

export interface SolicitudNueva {
  provisional: string;
  cita: Appt;
  eventos: EventoNuevo[];
  mensajes: MensajeNuevo[];
  cambios: CambioNuevo[];
}

export const CAMPOS_EDITABLES = ['status', 'date', 'slot', 'crew', 'assign', 'attempts', 'needsConfirm', 'representative', 'comment', 'arrived', 'eta', 'result', 'addressValid'] as const;
export type CampoEditable = (typeof CAMPOS_EDITABLES)[number];

export type CodigoError = 'credenciales' | 'permiso' | 'regla' | 'conflicto' | 'no_existe' | 'red' | 'limite';

export class ErrorDatos extends Error {
  constructor(message: string, public codigo: CodigoError) {
    super(message);
    this.name = 'ErrorDatos';
  }
}

export interface DataAdapter {
  modo: 'memoria' | 'supabase';
  iniciarSesion(email: string, password: string): Promise<Account>;
  cerrarSesion(): Promise<void>;
  tablero(): Promise<Tablero>;
  guardar(d: Diff): Promise<void>;
  crear(n: SolicitudNueva): Promise<{ id: string; token: string }>;
  revelarDni(id: string): Promise<string>;
  marcarVistos(c: ContractorId): Promise<void>;
  /* Avisa cuando otra persona cambió algo que este rol puede ver. Devuelve cómo dejar de escuchar. */
  escuchar(fn: () => void): () => void;
  cliente: {
    obtener(token: string): Promise<VistaCliente>;
    guardar(token: string, d: Diff): Promise<void>;
    borrarDatos(token: string): Promise<void>;
    escuchar(token: string, fn: () => void): () => void;
  };
}
