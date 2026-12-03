/* Simulación del servidor para el modo sin claves. Repite, en TypeScript, lo que hacen las
 * migraciones de supabase/migrations: máquina de estados, plazo, capacidad, permisos por rol,
 * campos permitidos, versión y datos ocultos (DNI y celular). Las pruebas comparan ambos. */
import type { Account } from '../../app/accounts';
import { CREW_DAY_CAPACITY, CREW_SLOT_CAPACITY, type ContractorId, type Status } from '../data/constants';
import { diffDays, slotsFor } from '../data/calendar';
import { transicionValida } from '../rules/transitions';
import type { Appt, Change } from '../rules/types';
import { CAMPOS_EDITABLES, ErrorDatos, type CitaCambio, type Diff, type SolicitudNueva, type Tablero, type VistaCliente } from './types';

export interface DbMemoria {
  appts: Appt[];
  changes: Change[];
  seq: number;
  lastSeen: Record<ContractorId, number>;
  auditoria: { id: string; email: string; at: string }[];
  intentos: { clave: string; t: number }[];
  siguiente: number;
}

type Rol = Account['role'] | 'cliente';

const EN_RUTA: Status[] = ['Franja ofrecida', 'Confirmada', 'Recordada', 'Reprogramada', 'En camino', 'Realizada', 'Cliente ausente'];
const CERRADOS: Status[] = ['Realizada', 'Cancelada', 'Cliente ausente', 'No realizada'];
const enRuta = (s: Status) => EN_RUTA.includes(s);

const regla = (m: string) => new ErrorDatos(m, 'regla');
const permiso = (m: string) => new ErrorDatos(m, 'permiso');

export const mascaraCelular = (p: string) => (p ? p[0] + '** *** ' + p.slice(-3) : p);

export function crearDb(appts: Appt[], changes: Change[], seq: number, lastSeen: Record<ContractorId, number>): DbMemoria {
  const max = Math.max(1040, ...appts.map((a) => Number(a.id.slice(8)) || 0));
  return {
    appts: structuredClone(appts).map((a) => ({ ...a, version: 1 })),
    changes: structuredClone(changes), seq, lastSeen: { ...lastSeen }, auditoria: [], intentos: [], siguiente: max + 1
  };
}

/* ---------- Lo que ve cada rol ---------- */
export function puedeVer(p: Account, a: Appt, hoy: string): boolean {
  if (p.role === 'pluz') return true;
  if (p.role === 'contratista') return a.contractor === p.contractor;
  return a.contractor === p.contractor && a.crew === p.crew && a.date === hoy;
}

export function citaParaRol(a: Appt, rol: Rol): Appt {
  const c = structuredClone(a);
  c.phone = rol === 'tecnico' ? a.phone : mascaraCelular(a.phone);
  c.dni = rol === 'pluz' && a.dni ? '****' + a.dni.slice(-4) : '';
  if (rol !== 'pluz' && rol !== 'cliente') c.token = '';
  if (rol === 'cliente') c.history = [];
  if (rol !== 'pluz' && rol !== 'cliente') c.chat = [];
  return c;
}

export function tablero(db: DbMemoria, p: Account, hoy: string): Tablero {
  return {
    hoy,
    citas: db.appts.filter((a) => puedeVer(p, a, hoy)).sort((x, y) => (x.id < y.id ? -1 : 1)).map((a) => citaParaRol(a, p.role)),
    cambios: p.role === 'tecnico' ? [] : structuredClone(db.changes.filter((c) => p.role === 'pluz' || c.contractor === p.contractor)).sort((x, y) => y.seq - x.seq),
    seq: db.seq,
    vistos: { ...db.lastSeen }
  };
}

/* ---------- Reglas de agenda (disparador validar_solicitud) ---------- */
export function validarSolicitud(db: DbMemoria, viejo: Appt | null, nuevo: Appt, hoy: string) {
  let cambiaAgenda: boolean;
  if (viejo) {
    if (nuevo.status !== viejo.status && !transicionValida(viejo.status, nuevo.status))
      throw regla(`No se puede pasar de «${viejo.status}» a «${nuevo.status}».`);
    cambiaAgenda = nuevo.date !== viejo.date || nuevo.slot !== viejo.slot;
  } else {
    if (!(['Pendiente de contacto', 'Franja ofrecida', 'Confirmada'] as Status[]).includes(nuevo.status))
      throw regla(`Una solicitud nueva no puede empezar en «${nuevo.status}».`);
    cambiaAgenda = nuevo.date !== null;
  }
  if ((nuevo.date === null) !== (nuevo.slot === null)) throw regla('La fecha y la franja van juntas.');
  if (nuevo.date !== null && cambiaAgenda) {
    if (!slotsFor(nuevo.date).includes(nuevo.slot!)) throw regla(`La franja ${nuevo.slot} no existe ese día.`);
    if (nuevo.date < hoy) throw regla('No se puede agendar en una fecha pasada.');
    const n = diffDays(nuevo.requested, nuevo.date);
    if (n < 1 || n > 4) throw regla(`Fuera del plazo: sería el día ${n} desde la solicitud (visita del día 1 al 3; el día 4 solo si cabe en una ruta).`);
    if (n === 4 && !db.appts.some((s) => s.id !== nuevo.id && s.contractor === nuevo.contractor && s.date === nuevo.date && enRuta(s.status) && (nuevo.crew === null || s.crew === nuevo.crew)))
      throw regla('El día 4 solo se acepta si ya hay una ruta programada ese día.');
  }
  if (nuevo.crew !== null && nuevo.date !== null && enRuta(nuevo.status)
      && (!viejo || cambiaAgenda || nuevo.crew !== viejo.crew || !enRuta(viejo.status))) {
    const otras = db.appts.filter((s) => s.id !== nuevo.id && s.contractor === nuevo.contractor && s.crew === nuevo.crew && s.date === nuevo.date && enRuta(s.status));
    const ocupadas = otras.filter((s) => s.slot === nuevo.slot).length;
    if (ocupadas >= CREW_SLOT_CAPACITY) throw regla(`La Cuadrilla ${nuevo.crew} ya tiene ${ocupadas} visitas en ${nuevo.slot}.`);
    if (otras.length >= CREW_DAY_CAPACITY) throw regla(`La Cuadrilla ${nuevo.crew} ya tiene 5 visitas ese día.`);
  }
}

/* ---------- Campos que puede tocar cada rol (aplicar_cita) ---------- */
const PERMITIDOS: Record<Rol, readonly string[]> = {
  pluz: CAMPOS_EDITABLES,
  contratista: ['status', 'date', 'slot', 'crew', 'assign', 'needsConfirm', 'arrived'],
  tecnico: ['status', 'eta', 'arrived', 'result', 'comment'],
  cliente: ['status', 'date', 'slot', 'crew', 'assign', 'needsConfirm', 'representative', 'arrived']
};
const DESTINOS: Partial<Record<Rol, Status[]>> = {
  contratista: ['Reprogramada'],
  tecnico: ['En camino', 'Realizada', 'Cliente ausente', 'No realizada'],
  cliente: ['Confirmada', 'Reprogramada', 'Cancelada']
};

function aplicarCita(db: DbMemoria, rol: Rol, p: Account | null, item: CitaCambio, idPermitido: string | null, hoy: string) {
  const s = db.appts.find((a) => a.id === item.id);
  if (!s) throw new ErrorDatos(`La solicitud ${item.id} no existe.`, 'no_existe');
  const puede = rol === 'pluz' ? true
    : rol === 'contratista' ? s.contractor === p!.contractor
    : rol === 'tecnico' ? s.contractor === p!.contractor && s.crew === p!.crew && s.date === hoy
    : s.id === idPermitido;
  if (!puede) throw permiso('No tienes permiso para cambiar esta solicitud.');
  if (item.version !== undefined && item.version !== s.version)
    throw new ErrorDatos('Otra persona actualizó esta cita hace un momento. Se recargó la información; vuelve a intentarlo.', 'conflicto');
  const c = item.campos as Record<string, unknown>;
  for (const k of Object.keys(c)) if (!PERMITIDOS[rol].includes(k)) throw permiso(`Tu rol no puede cambiar el dato «${k}».`);
  const destinos = DESTINOS[rol];
  if ('status' in c && c.status !== s.status && destinos && !destinos.includes(c.status as Status))
    throw permiso(`Tu rol no puede pasar la cita a «${c.status as string}».`);
  if (rol === 'cliente' && c.arrived === true) throw permiso('Dato no permitido.');
  const nuevo = { ...s, ...c } as Appt;
  if ('assign' in c && c.assign === null) delete nuevo.assign;
  validarSolicitud(db, s, nuevo, hoy);
  nuevo.version = (s.version ?? 1) + 1;
  db.appts[db.appts.indexOf(s)] = nuevo;
}

function agregarRegistros(db: DbMemoria, rol: Rol, d: Pick<Diff, 'eventos' | 'mensajes' | 'cambios'>, ids: string[], ahora: string) {
  if (d.eventos.length > 20 || d.mensajes.length > 12 || d.cambios.length > 10) throw regla('Demasiados registros en una sola acción.');
  const actor = (x: string) => (rol === 'cliente' && x !== 'Cliente' && x !== 'Sistema' ? 'Cliente' : x.slice(0, 60));
  for (const e of d.eventos) {
    if (!ids.includes(e.id)) throw permiso('Registro de otra solicitud.');
    db.appts.find((a) => a.id === e.id)!.history.push({ kind: e.kind, text: e.text.slice(0, 600), actor: actor(e.actor), at: ahora });
  }
  for (const m of d.mensajes) {
    if (!ids.includes(m.id)) throw permiso('Mensaje de otra solicitud.');
    const msg: Appt['chat'][number] = { from: m.from, text: m.text.slice(0, 1000), at: ahora };
    if (m.link !== undefined) msg.link = m.link;
    if (m.quick !== undefined) msg.quick = m.quick;
    if (m.options !== undefined) msg.options = m.options;
    db.appts.find((a) => a.id === m.id)!.chat.push(msg);
  }
  for (const c of d.cambios) {
    if (!ids.includes(c.id)) throw permiso('Cambio de otra solicitud.');
    const a = db.appts.find((x) => x.id === c.id)!;
    db.seq++;
    db.changes.unshift({ seq: db.seq, id: c.id, contractor: a.contractor, kind: c.kind, text: c.text.slice(0, 600), actor: actor(c.actor), at: ahora });
  }
}

/* Ejecuta `fn` sobre una copia y solo la guarda si todo salió bien (como una transacción). */
export function transaccion<T>(db: DbMemoria, fn: (copia: DbMemoria) => T): { db: DbMemoria; r: T } {
  const copia = structuredClone(db);
  const r = fn(copia);
  return { db: copia, r };
}

function limitar(db: DbMemoria, clave: string, max: number, ventanaMs: number, ahora: number) {
  db.intentos = db.intentos.filter((i) => i.t > ahora - 86400000);
  if (db.intentos.filter((i) => i.clave === clave && i.t > ahora - ventanaMs).length >= max)
    throw new ErrorDatos('Demasiados intentos. Espera unos minutos y vuelve a intentarlo.', 'limite');
  db.intentos.push({ clave, t: ahora });
}

/* ---------- Funciones del personal ---------- */
export function guardarCambios(db: DbMemoria, p: Account, d: Diff, hoy: string, ahora: Date) {
  limitar(db, 'personal:' + p.user, 120, 60000, ahora.getTime());
  const ids: string[] = [];
  for (const c of d.citas) { aplicarCita(db, p.role, p, c, null, hoy); ids.push(c.id); }
  for (const r of [...d.eventos, ...d.mensajes, ...d.cambios]) {
    const a = db.appts.find((x) => x.id === r.id);
    if (a && puedeVer(p, a, hoy) && !ids.includes(a.id)) ids.push(a.id);
  }
  agregarRegistros(db, p.role, d, ids, ahora.toISOString());
}

export function crearSolicitud(db: DbMemoria, p: Account, n: SolicitudNueva, hoy: string, ahora: Date, token: string) {
  if (p.role !== 'pluz') throw permiso('Solo Pluz puede registrar solicitudes.');
  limitar(db, 'crear:' + p.user, 30, 60000, ahora.getTime());
  const c = n.cita;
  if (!c.name.trim()) throw regla('Escribe el nombre del cliente.');
  if (!/^9\d{2} \d{3} \d{3}$/.test(c.phone)) throw regla('Usa el formato 9XX XXX XXX.');
  if (!/^\d{8}$/.test(c.dni)) throw regla('El DNI debe tener 8 dígitos.');
  const id = 'FT-2026-' + db.siguiente++;
  const a: Appt = {
    ...structuredClone(c), id, token, requested: hoy, quick: true, addressValid: true, history: [], chat: [],
    representative: null, comment: '', arrived: false, version: 1, name: c.name.trim(), address: c.address.slice(0, 200)
  };
  delete a.eta; delete a.result;
  validarSolicitud(db, null, a, hoy);
  db.appts.push(a);
  const cambiar = <T extends { id: string; text: string }>(r: T): T => ({ ...r, id, text: r.text.replaceAll(n.provisional, id) });
  agregarRegistros(db, 'pluz', { eventos: n.eventos.map(cambiar), mensajes: n.mensajes.map(cambiar), cambios: n.cambios.map(cambiar) }, [id], ahora.toISOString());
  return { id, token };
}

export function revelarDni(db: DbMemoria, p: Account, id: string, ahora: Date): string {
  if (p.role !== 'pluz') throw permiso('Solo Pluz puede ver el DNI completo.');
  const a = db.appts.find((x) => x.id === id);
  if (!a || !a.dni) throw new ErrorDatos('No hay DNI registrado para esta solicitud.', 'no_existe');
  db.auditoria.push({ id, email: p.user, at: ahora.toISOString() });
  return a.dni;
}

export function marcarVistos(db: DbMemoria, p: Account, c: ContractorId) {
  if (!(p.role === 'pluz' || (p.role === 'contratista' && p.contractor === c))) throw permiso('No tienes permiso.');
  db.lastSeen[c] = Math.max(db.lastSeen[c] ?? 0, db.seq);
}

/* ---------- Cliente con enlace ---------- */
const porToken = (db: DbMemoria, token: string) =>
  /^[A-Za-z0-9]{6,32}$/.test(token) ? db.appts.find((a) => a.token === token && a.name !== 'Datos borrados') ?? null : null;

function entradaCliente(db: DbMemoria, token: string, accion: string, max: number, ventanaMs: number, ahora: number): Appt {
  const reciente = (clave: string, ms: number) => db.intentos.filter((i) => i.clave === clave && i.t > ahora - ms).length;
  if (reciente('invalido', 900000) >= 10 || reciente(accion + ':' + token, ventanaMs) >= max)
    throw new ErrorDatos('Demasiados intentos. Espera unos minutos y vuelve a intentarlo.', 'limite');
  const a = porToken(db, token);
  if (!a) { db.intentos.push({ clave: 'invalido', t: ahora }); throw new ErrorDatos('Enlace no válido.', 'no_existe'); }
  db.intentos.push({ clave: accion + ':' + token, t: ahora });
  return a;
}

export function clienteObtener(db: DbMemoria, token: string, hoy: string, ahora: Date): VistaCliente {
  const s = entradaCliente(db, token, 'ver', 60, 60000, ahora.getTime());
  const limite = new Date(Date.parse(s.requested + 'T12:00:00Z') + 4 * 86400000).toISOString().slice(0, 10);
  return {
    hoy,
    cita: citaParaRol(s, 'cliente'),
    ocupacion: db.appts
      .filter((o) => o.contractor === s.contractor && o.id !== s.id && o.crew && o.date && o.date >= hoy && o.date <= limite && enRuta(o.status))
      .map((o) => ({ crew: o.crew!, date: o.date!, slot: o.slot!, node: o.node, status: o.status }))
  };
}

export function clienteGuardar(db: DbMemoria, token: string, d: Diff, hoy: string, ahora: Date) {
  const s = entradaCliente(db, token, 'guardar', 20, 3600000, ahora.getTime());
  for (const c of d.citas) aplicarCita(db, 'cliente', null, c, s.id, hoy);
  agregarRegistros(db, 'cliente', d, [s.id], ahora.toISOString());
}

export function borrarMisDatos(db: DbMemoria, token: string, ahora: Date) {
  const s = entradaCliente(db, token, 'borrar', 5, 3600000, ahora.getTime());
  const cancelar = !CERRADOS.includes(s.status) && s.status !== 'Cancelada';
  if (cancelar) s.status = 'Cancelada';
  Object.assign(s, { name: 'Datos borrados', phone: '', dni: '', address: '', pt: [0, 0], representative: null, comment: '', eta: undefined, chat: [] });
  s.history = [{ kind: 'datos_borrados', text: 'El cliente pidió borrar sus datos', actor: 'Sistema', at: ahora.toISOString() }];
  db.changes = db.changes.filter((c) => c.id !== s.id);
  if (cancelar) {
    db.seq++;
    db.changes.unshift({ seq: db.seq, id: s.id, contractor: s.contractor, kind: 'cancelacion', text: 'El cliente borró sus datos y canceló la visita', actor: 'Cliente', at: ahora.toISOString() });
  }
  s.version = (s.version ?? 1) + 1;
}
