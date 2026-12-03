/* Compara el estado antes y después de una acción y arma lo que hay que enviar al servidor. */
import type { ContractorId } from '../data/constants';
import type { StoreSnapshot } from '../rules/store';
import type { Appt, Change } from '../rules/types';
import { CAMPOS_EDITABLES, type CitaCambio, type Diff, type Tablero, type VistaCliente } from './types';

interface FotoCita { campos: Record<string, string>; hist: number; chat: number; version?: number }
export interface Foto { citas: Map<string, FotoCita>; seq: number }

const val = (v: unknown) => JSON.stringify(v ?? null);

/* Prefijo de los lugares ocupados que ve el cliente (no son solicitudes reales). */
export const OCUPADO = 'ocupado-';

export function foto(st: { appts: Appt[]; seq: number }): Foto {
  const citas = new Map<string, FotoCita>();
  for (const a of st.appts) {
    if (a.id.startsWith(OCUPADO)) continue;
    const campos: Record<string, string> = {};
    for (const k of CAMPOS_EDITABLES) campos[k] = val(a[k]);
    citas.set(a.id, { campos, hist: a.history.length, chat: a.chat.length, version: a.version });
  }
  return { citas, seq: st.seq };
}

export function calcularDiff(antes: Foto, st: { appts: Appt[]; changes: Change[] }): Diff {
  const d: Diff = { citas: [], eventos: [], mensajes: [], cambios: [], nuevas: [] };
  const nuevosCambios = st.changes.filter((c) => c.seq > antes.seq).sort((x, y) => x.seq - y.seq);
  for (const a of st.appts) {
    if (a.id.startsWith(OCUPADO)) continue;
    const f = antes.citas.get(a.id);
    const eventos = a.history.slice(f ? f.hist : 0).map((h) => ({ id: a.id, kind: h.kind, text: h.text, actor: h.actor }));
    const mensajes = a.chat.slice(f ? f.chat : 0).map((m) => ({
      id: a.id, from: m.from, text: m.text,
      ...(m.link !== undefined ? { link: m.link } : {}), ...(m.quick !== undefined ? { quick: m.quick } : {}), ...(m.options !== undefined ? { options: m.options } : {})
    }));
    const cambios = nuevosCambios.filter((c) => c.id === a.id).map((c) => ({ id: a.id, kind: c.kind, text: c.text, actor: c.actor }));
    if (!f) {
      d.nuevas.push({ provisional: a.id, cita: structuredClone(a), eventos, mensajes, cambios });
      continue;
    }
    const campos: CitaCambio['campos'] = {};
    for (const k of CAMPOS_EDITABLES) {
      if (f.campos[k] !== val(a[k])) (campos as Record<string, unknown>)[k] = a[k] ?? null;
    }
    if (Object.keys(campos).length) d.citas.push({ id: a.id, version: f.version, campos });
    d.eventos.push(...eventos);
    d.mensajes.push(...mensajes);
    d.cambios.push(...cambios);
  }
  return d;
}

export const diffVacio = (d: Diff) => !d.citas.length && !d.eventos.length && !d.mensajes.length && !d.cambios.length && !d.nuevas.length;

/* El servidor omite los campos vacíos: aquí se restauran como en la app. */
export function normalizarCita(c: Partial<Appt> & Pick<Appt, 'id'>): Appt {
  return {
    ...c,
    crew: c.crew ?? null, date: c.date ?? null, slot: c.slot ?? null, representative: c.representative ?? null,
    comment: c.comment ?? '', arrived: !!c.arrived, history: c.history ?? [], chat: c.chat ?? [], dni: c.dni ?? '', token: c.token ?? '',
    attempts: c.attempts ?? 0, addressValid: !!c.addressValid
  } as Appt;
}

export function snapshotDeTablero(t: Tablero): StoreSnapshot {
  return { appts: t.citas.map(normalizarCita), changes: t.cambios, seq: t.seq, lastSeen: { ...t.vistos } };
}

/* El cliente solo recibe su cita y los lugares ocupados de las rutas (para calcular horarios). */
export function snapshotDeCliente(v: VistaCliente | null): StoreSnapshot {
  const vacio = { A: 0, B: 0 } as Record<ContractorId, number>;
  if (!v) return { appts: [], changes: [], seq: 0, lastSeen: vacio };
  const cita = normalizarCita(v.cita);
  const ocupados: Appt[] = v.ocupacion.map((o, i) => ({
    id: OCUPADO + i, name: '', phone: '', zone: cita.zone, address: '', pt: [0, 0], node: o.node, status: o.status,
    contractor: cita.contractor, crew: o.crew, requested: v.hoy, date: o.date, slot: o.slot, attempts: 0, addressValid: true,
    dni: '', token: '', history: [], chat: [], representative: null, comment: '', arrived: false
  }));
  return { appts: [cita, ...ocupados], changes: [], seq: 0, lastSeen: vacio };
}
