/* Estado compartido y reglas de negocio (agenda, capacidad, asignación por zona, día 4).
 * Traducción a TypeScript de js/store.js SIN cambios de lógica. Única diferencia de texto:
 * "vecina" pasa a "más cercana". Las pruebas de paridad lo comparan con la versión anterior.
 *
 * Pluz, el contratista, el técnico y el cliente leen y escriben el mismo estado: cualquier
 * cambio avisa a los suscriptores (en la fase 2 esto vendrá de Supabase Realtime). */
import {
  CONTRACTORS, CREWS, CREW_DAY_CAPACITY, CREW_SLOT_CAPACITY, CREW_ZONES, MAX_DETOUR_DAY4,
  SUPPORT_DETOUR, SUPPORT_KM, type ContractorId, type Status
} from '../data/constants';
import { addDays, diffDays, nextWorkday, slotWindow, slotsFor } from '../data/calendar';
import type { DomainData } from '../data/domain';
import type { LatLng } from '../data/graph';
import { SEED } from '../data/seed';
import type { RouteOpts, RouteResult, Routing } from '../routing/engine';
import type { Appt, ApptStop, Change, ChatMsg, FitResult, RouteCfg, SlotOption } from './types';

const ROUTE_STATUSES: Status[] = ['Franja ofrecida', 'Confirmada', 'Recordada', 'Reprogramada', 'En camino', 'Realizada', 'Cliente ausente'];
const CLOSED: Status[] = ['Realizada', 'Cancelada', 'Cliente ausente'];
const UNCONFIRMED: Status[] = ['Pendiente de contacto', 'Franja ofrecida'];

export const hm = (m: number): string => {
  const r = Math.round(m);
  return String(Math.floor(r / 60)).padStart(2, '0') + ':' + String(r % 60).padStart(2, '0');
};
const lima = (date: string, time: string) => date + 'T' + time + ':00-05:00';
const fmtDay = (d: string) => new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'));
const first = (name: string) => name.split(' ')[0];
const fd = (d: string) => new Intl.DateTimeFormat('es-PE', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z')).replace(/\./g, '');
const kmBetween = (p: LatLng, q: LatLng) => {
  const k = Math.cos((p[0] * Math.PI) / 180);
  return Math.hypot((q[0] - p[0]) * 111.32, (q[1] - p[1]) * 111.32 * k);
};

export interface StoreOptions {
  /* Reloj inyectable (para pruebas). */
  now?: () => Date;
  /* Genera el enlace único del cliente. */
  linkBase?: () => string;
  /* Genera tokens nuevos para el agendamiento rápido. */
  randomToken?: () => string;
  /* Carga las 34 citas de ejemplo al crear el estado (por defecto, sí). */
  seed?: boolean;
}

export interface AvailabilitySlot extends FitResult {
  slot: string;
  current: boolean;
}

export interface AvailabilityDay {
  date: string;
  n: number;
  dayFour: boolean;
  slots: AvailabilitySlot[];
}

export interface QuickForm {
  name: string;
  phone: string;
  dni: string;
  zone: Appt['zone'];
  address: string;
  node: number;
  pt: LatLng;
}

export interface QuickOption {
  contractor: ContractorId;
  date: string;
  slot: string;
  crew: string;
  role: 'zona' | 'apoyo';
  detour: number;
  n: number;
}

export type HubStore = ReturnType<typeof createStore>;

export function createStore(D: DomainData, R: Routing, opts: StoreOptions = {}) {
  const now = opts.now ?? (() => new Date());
  const linkBase = opts.linkBase ?? (() => '#/c/');
  const randomToken = opts.randomToken ?? (() => Math.random().toString(36).slice(2, 8));
  const today = D.today;

  const st = {
    appts: [] as Appt[],
    changes: [] as Change[],
    seq: 0,
    lastSeen: { A: 0, B: 0 } as Record<ContractorId, number>,
    version: 0,
    routeCfg: {
      A: { start: 'baseA', end: 'sedeAte', depart: 465, service: 30, cond: { lluvia: false, obra: false, feria: false } },
      B: { start: 'baseB', end: 'baseB', depart: 465, service: 30, cond: { lluvia: false, obra: false, feria: false } }
    } as Record<ContractorId, RouteCfg>
  };
  const listeners = new Set<() => void>();

  function dayText(d: string) {
    const n = diffDays(today, d);
    if (n === 0) return 'hoy ' + fmtDay(d);
    if (n === 1) return 'mañana ' + fmtDay(d);
    return 'el ' + fmtDay(d);
  }
  const linkFor = (a: Appt) => linkBase() + a.token;

  /* ---------- Plantillas de mensajes ---------- */
  const MSG = {
    saludo: (a: Appt) => `Hola ${first(a.name)}, te saluda Pluz Energía. Registramos tu solicitud ${a.id} de factibilidad técnica para ${a.address}, ${a.zone}. Un técnico debe visitar el predio para evaluar la conexión. La visita debe realizarse dentro de los 3 días siguientes a tu solicitud.`,
    oferta: (a: Appt) => `Te proponemos la visita para ${dayText(a.date!)}, entre las ${a.slot!.replace('–', ' y las ')}. ¿Te queda bien?`,
    confirmado: (a: Appt) => `Listo, tu visita quedó confirmada para ${dayText(a.date!)} de ${a.slot}. El día de la visita te enviaremos un recordatorio. Si necesitas cambiarla, usa tu enlace personal (no necesitas registrarte):`,
    opciones: () => 'Estos son los horarios disponibles más cercanos. También puedes elegir otro desde tu enlace personal:',
    representante: () => 'Indícanos el nombre de la persona que te representará y su relación contigo (por ejemplo, familiar o inquilino).',
    representanteOk: (a: Appt) => `Registramos a ${a.representative} como tu representante. Debe estar en el predio ${dayText(a.date!)} de ${a.slot} y mostrar su documento de identidad al técnico.`,
    reprogramado: (a: Appt) => `Tu visita quedó reprogramada para ${dayText(a.date!)} de ${a.slot}. Gracias por avisarnos.`,
    reprogramadoPluz: (a: Appt) => `Necesitamos reprogramar tu visita. Nueva propuesta: ${dayText(a.date!)} de ${a.slot}. ¿Te queda bien?`,
    recordatorio: (a: Appt) => `Recordatorio: ${dayText(a.date!)} te visita el técnico de Pluz entre las ${a.slot!.replace('–', ' y las ')}. Por favor, asegúrate de que haya alguien mayor de edad en el predio.`,
    reenvio: (a: Appt) => `Hola ${first(a.name)}, aún no recibimos tu respuesta sobre la visita técnica de la solicitud ${a.id}. Puedes responder aquí o elegir tu horario desde este enlace:`,
    enCamino: (a: Appt, eta: string) => `El técnico de Pluz va en camino a ${a.address}. Llegada estimada: ${eta}.`,
    llego: () => 'El técnico llegó a tu predio.',
    realizada: () => 'La visita técnica se realizó. Gracias por atendernos. Te informaremos el resultado de la factibilidad por este medio.',
    ausente: () => 'El técnico visitó tu predio y no encontró a nadie. Si aún estás dentro del plazo, puedes elegir un nuevo horario desde tu enlace. Fuera del plazo de 3 días, solo podremos atenderte si el horario encaja en una ruta ya programada.',
    cancelada: () => 'Tu visita fue cancelada. Si necesitas una nueva visita, responde a este mensaje.'
  };

  /* ---------- Utilidades ---------- */
  const find = (id: string): Appt => st.appts.find((a) => a.id === id)!;
  const byToken = (t: string) => st.appts.find((a) => a.token === t);
  const isClosed = (a: Appt) => CLOSED.includes(a.status);
  const deadline = (a: Appt) => addDays(a.requested, 3);
  const remaining = (a: Appt) => diffDays(today, deadline(a));
  const atRisk = (a: Appt) => !CLOSED.includes(a.status) && a.status !== 'Cancelada' && UNCONFIRMED.includes(a.status) && remaining(a) <= 1;
  const dayN = (a: Pick<Appt, 'requested'>, date: string) => diffDays(a.requested, date);

  function chat(a: Appt, from: ChatMsg['from'], text: string, extra: Partial<ChatMsg> = {}) {
    a.chat.push(Object.assign({ from, text, at: now().toISOString() }, extra));
  }
  function log(a: Appt, kind: string, text: string, actor: string, change: string | null) {
    const at = now().toISOString();
    a.history.push({ kind, text, actor, at });
    if (change) {
      st.seq++;
      st.changes.unshift({ seq: st.seq, id: a.id, contractor: a.contractor, kind: change, text, actor, at });
    }
  }
  function emit() {
    st.version++;
    listeners.forEach((f) => f());
  }

  /* ---------- Rutas por cuadrilla ---------- */
  const placeIdx = (key: RouteCfg['start']) => D.PLACES[key].node;
  function options(contractor: ContractorId, override?: Partial<RouteCfg>): RouteOpts {
    const c = Object.assign({}, st.routeCfg[contractor], override || {});
    return { start: placeIdx(c.start), end: placeIdx(c.end), depart: c.depart, service: c.service, cond: c.cond };
  }
  const toStop = (a: Appt, slot: string = a.slot!): ApptStop => ({ id: a.id, n: a.node, win: slotWindow(slot), label: a.name, a, slot });
  const crewStops = (contractor: ContractorId, crew: string, date: string, exclude?: string): ApptStop[] => st.appts
    .filter((a) => a.contractor === contractor && a.crew === crew && a.date === date && ROUTE_STATUSES.includes(a.status) && a.id !== exclude)
    .map((a) => toStop(a));
  const route = (contractor: ContractorId, crew: string, date: string): RouteResult<ApptStop> => R.optimize(crewStops(contractor, crew, date), options(contractor));

  /* Cuadrillas ordenadas por cercanía de su zona a la visita: la primera es la de su zona. */
  function crewPlan(a: Pick<Appt, 'node' | 'contractor'>, contractor: ContractorId = a.contractor) {
    const n = D.graph.nodes[a.node];
    const here: LatLng = [n.lat, n.lng];
    return CREWS.map((c) => ({ crew: c as string, zone: CREW_ZONES[contractor][c], km: kmBetween(here, CREW_ZONES[contractor][c].center) })).sort((x, y) => x.km - y.km);
  }
  const homeCrew = (a: Pick<Appt, 'node' | 'contractor'>, contractor: ContractorId = a.contractor) => crewPlan(a, contractor)[0];
  const zoneName = (contractor: ContractorId, crew: string) => (CREW_ZONES[contractor][crew] || { name: '' }).name || '';

  function tryCrew(a: Appt, contractor: ContractorId, crew: string, date: string, slot: string, o: RouteOpts): FitResult {
    const dayFour = dayN(a, date) === 4;
    const win = slotWindow(slot);
    const stops = crewStops(contractor, crew, date, a.id);
    if (stops.filter((s) => s.slot === slot).length >= CREW_SLOT_CAPACITY) return { ok: false, reason: 'Franja llena' };
    if (stops.length >= CREW_DAY_CAPACITY) return { ok: false, reason: 'Cuadrilla llena (' + CREW_DAY_CAPACITY + ' visitas ese día)' };
    if (dayFour && !stops.length) return { ok: false, reason: 'Sin ruta programada ese día' };
    const base = R.optimize(stops, o);
    const withNew = R.optimize(stops.concat([toStop(a, slot)]), o);
    const mine = withNew.legs.find((l) => l.stop.id === a.id)!;
    if (mine.late > 0) return { ok: false, reason: 'El técnico llegaría fuera de la franja' };
    if (withNew.late > base.late + 0.01) return { ok: false, reason: 'Retrasaría otras visitas de la ruta' };
    const detour = Math.max(0, withNew.travel - base.travel);
    if (dayFour) {
      const spanStart = Math.min(...base.legs.map((l) => l.stop.win[0]));
      const spanEnd = Math.max(...base.legs.map((l) => l.finish));
      if (!(win[0] < spanEnd && win[1] > spanStart)) return { ok: false, reason: 'Afecta la ruta: fuera del recorrido programado' };
      if (detour > MAX_DETOUR_DAY4) return { ok: false, reason: 'Afecta la ruta: desvío de ' + Math.round(detour) + ' min' };
    }
    return { ok: true, crew, contractor, detour, eta: mine.arrive, start: mine.start, dayFour };
  }

  /* ¿Cabe la cita en esa fecha y franja?
   * 1. Se intenta con la cuadrilla de su zona.
   * 2. Si está llena o no llega a tiempo, apoya la cuadrilla más cercana más conveniente, solo si
   *    su zona está a SUPPORT_KM o menos y el desvío no supera SUPPORT_DETOUR minutos.
   * Días 1 a 3: cupo en la franja y llegada a tiempo sin retrasar a nadie. Día 4 (excepción):
   * además debe existir una ruta ese día, la franja debe caer dentro del recorrido y el desvío
   * no puede superar 25 minutos. */
  function fit(a: Appt, date: string, slot: string, o2: { contractor?: ContractorId; crew?: string } = {}): FitResult {
    const contractor = o2.contractor || a.contractor;
    const o = options(contractor);
    const plan = crewPlan(a, contractor);
    const home = plan[0];
    const dayFour = dayN(a, date) === 4;
    if (o2.crew) {
      const r = tryCrew(a, contractor, o2.crew, date, slot, o);
      return Object.assign(r, { dayFour, home: home.crew, role: o2.crew === home.crew ? 'zona' : 'apoyo' } as const);
    }
    const h = tryCrew(a, contractor, home.crew, date, slot, o);
    if (h.ok) return Object.assign(h, { role: 'zona', home: home.crew } as const);
    let best: FitResult | null = null;
    for (const p of plan.slice(1)) {
      if (p.km > SUPPORT_KM) continue;
      const r = tryCrew(a, contractor, p.crew, date, slot, o);
      if (r.ok && r.detour! <= SUPPORT_DETOUR && (!best || r.detour! < best.detour!)) best = Object.assign(r, { role: 'apoyo', home: home.crew, homeReason: h.reason, km: p.km } as const);
    }
    if (best) return best;
    return { ok: false, dayFour, home: home.crew, reason: h.reason + (plan.length > 1 ? ' en su zona y ninguna cuadrilla más cercana puede apoyar sin alejarse' : '') };
  }

  /* Asignación automática de cuadrilla por zona (con apoyo de la más cercana si está llena). */
  function autoAssign(a: Appt, quiet?: boolean): FitResult | null {
    if (!a.date || !a.slot) return null;
    const f = fit(a, a.date, a.slot);
    const zone = (c: string) => 'Cuadrilla ' + c + ' (' + zoneName(a.contractor, c) + ')';
    if (f.ok) {
      const changed = a.crew !== f.crew;
      a.crew = f.crew!;
      a.assign = { mode: f.role!, home: f.home!, detour: f.detour, reason: f.homeReason || '' };
      if (changed && !quiet) {
        const text = f.role === 'zona'
          ? 'Asignada automáticamente a ' + zone(f.crew!) + ' por zona'
          : 'Asignada automáticamente a ' + zone(f.crew!) + ' como apoyo: ' + zone(f.home!) + ' — ' + f.homeReason!.toLowerCase() + ' · +' + Math.round(f.detour!) + ' min de ruta';
        log(a, 'asignacion', text, 'Sistema', 'asignacion');
      }
    } else {
      a.crew = null;
      a.assign = { mode: 'sin', home: f.home!, reason: f.reason };
      if (!quiet) log(a, 'asignacion', 'Sin cuadrilla disponible: ' + zone(f.home!) + ' — ' + f.reason!.toLowerCase() + '. Requiere reprogramar.', 'Sistema', 'asignacion');
    }
    return f;
  }

  /* Días permitidos: del día 1 al 3 desde la solicitud, y el día 4 solo si cabe en una ruta. */
  function allowedDates(a: Pick<Appt, 'requested'>, includeFour = true) {
    const out: { date: string; n: number; dayFour: boolean }[] = [];
    for (let n = 1; n <= (includeFour ? 4 : 3); n++) {
      const d = addDays(a.requested, n);
      if (d < today || !slotsFor(d).length) continue;
      out.push({ date: d, n, dayFour: n === 4 });
    }
    return out;
  }
  function availability(a: Appt, includeFour = true): AvailabilityDay[] {
    return allowedDates(a, includeFour).map((d) => ({
      ...d,
      slots: slotsFor(d.date).map((slot) => {
        const current = a.date === d.date && a.slot === slot && !CLOSED.includes(a.status);
        return Object.assign({ slot, current }, current ? { ok: false, reason: 'Horario actual' } : fit(a, d.date, slot));
      })
    }));
  }
  function firstAvailable(a: Appt, includeFour = false) {
    for (const d of availability(a, includeFour)) for (const s of d.slots) if (s.ok) return { date: d.date, slot: s.slot, fit: s };
    return null;
  }
  function nearestOptions(a: Appt, k = 3): SlotOption[] {
    const out: SlotOption[] = [];
    for (const d of availability(a, false)) for (const s of d.slots) if (s.ok && out.length < k) out.push({ date: d.date, slot: s.slot });
    return out;
  }

  /* ---------- Acciones ---------- */
  const actions = {
    startContact(id: string) {
      const a = find(id);
      if (!a.date) {
        const f = firstAvailable(a, false);
        if (!f) throw new Error('No hay horarios disponibles dentro del plazo.');
        a.date = f.date; a.slot = f.slot;
      }
      a.attempts++;
      a.status = 'Franja ofrecida'; a.needsConfirm = true;
      chat(a, 'pluz', MSG.saludo(a));
      chat(a, 'pluz', MSG.oferta(a), { quick: true });
      log(a, 'whatsapp', 'WhatsApp enviado · franja ofrecida: ' + fd(a.date) + ' · ' + a.slot, 'Pluz', 'contacto');
      emit();
    },

    confirm(id: string, via = 'WhatsApp') {
      const a = find(id);
      if (isClosed(a) || a.status === 'Cancelada') throw new Error('La cita ya está cerrada.');
      if (!a.date) throw new Error('Aún no hay una franja propuesta.');
      if (via === 'WhatsApp') chat(a, 'cliente', 'Confirmo');
      if (['Confirmada', 'Recordada', 'En camino'].includes(a.status)) {
        chat(a, 'pluz', 'Tu visita ya estaba confirmada para ' + dayText(a.date) + ' de ' + a.slot + '.');
        emit();
        return;
      }
      a.status = 'Confirmada'; a.needsConfirm = false;
      chat(a, 'pluz', MSG.confirmado(a), { link: true });
      log(a, 'confirmo', 'Cliente confirmó la visita · ' + fd(a.date) + ' · ' + a.slot + ' (vía ' + via + ')', 'Cliente', 'confirmacion');
      autoAssign(a);
      emit();
    },

    askChange(id: string) {
      const a = find(id);
      chat(a, 'cliente', 'Cambiar fecha u hora');
      const opts2 = nearestOptions(a, 3);
      chat(a, 'pluz', opts2.length ? MSG.opciones() : 'Por ahora no hay horarios libres dentro del plazo. Revisa tu enlace personal:', { options: opts2, link: true });
      emit();
    },

    clientPick(id: string, date: string, slot: string, via = 'link único') {
      const a = find(id);
      if (a.status === 'Cancelada' || a.status === 'Realizada') throw new Error('La cita ya está cerrada.');
      const f = fit(a, date, slot);
      if (!f.ok) {
        if (f.dayFour) throw new Error('No es posible reprogramar al día 4: ' + f.reason!.toLowerCase() + '. Se mantiene la visita programada.');
        throw new Error('Ese horario no está disponible: ' + f.reason!.toLowerCase() + '.');
      }
      const wasNew = UNCONFIRMED.includes(a.status);
      const prev = a.date ? fd(a.date) + ' · ' + a.slot : 'sin fecha';
      a.date = date; a.slot = slot; a.arrived = false; a.needsConfirm = false;
      if (via === 'WhatsApp') chat(a, 'cliente', 'Elijo ' + dayText(date) + ', ' + slot);
      if (wasNew) {
        a.status = 'Confirmada';
        chat(a, 'pluz', MSG.confirmado(a), { link: true });
        log(a, 'confirmo', 'Cliente eligió y confirmó ' + fd(date) + ' · ' + slot + ' (vía ' + via + ')', 'Cliente', 'confirmacion');
      } else {
        a.status = 'Reprogramada';
        chat(a, 'pluz', MSG.reprogramado(a), { link: true });
        log(a, 'reprogramada', 'Cliente reprogramó: ' + prev + ' → ' + fd(date) + ' · ' + slot + (f.dayFour ? ' (día 4, cabe en la ruta)' : '') + ' (vía ' + via + ')', 'Cliente', 'reprogramacion');
      }
      autoAssign(a);
      emit();
    },

    representative(id: string, name: string, via = 'WhatsApp') {
      const a = find(id);
      if (!name || !name.trim()) throw new Error('Escribe el nombre del representante.');
      a.representative = name.trim();
      if (via === 'WhatsApp') { chat(a, 'cliente', 'Me representará otra persona'); chat(a, 'pluz', MSG.representante()); chat(a, 'cliente', a.representative); }
      const wasNew = UNCONFIRMED.includes(a.status);
      if (wasNew) a.status = 'Confirmada';
      a.needsConfirm = false;
      chat(a, 'pluz', MSG.representanteOk(a), { link: true });
      log(a, 'representante', 'Cliente registró representante: ' + a.representative + (wasNew ? ' · visita confirmada' : ''), 'Cliente', 'confirmacion');
      if (!a.crew) autoAssign(a);
      emit();
    },

    clientCancel(id: string) {
      const a = find(id);
      a.status = 'Cancelada';
      chat(a, 'pluz', MSG.cancelada());
      log(a, 'cancelada', 'Cliente canceló la visita', 'Cliente', 'cancelacion');
      emit();
    },

    pluzReschedule(id: string, date: string, slot: string) {
      const a = find(id);
      const f = fit(a, date, slot);
      if (!f.ok) throw new Error(f.dayFour ? 'No se reprograma al día 4: ' + f.reason!.toLowerCase() + '. El técnico mantiene la visita programada.' : 'Horario no disponible: ' + f.reason!.toLowerCase() + '.');
      const prev = a.date ? fd(a.date) + ' · ' + a.slot : 'sin fecha';
      a.date = date; a.slot = slot; a.status = 'Reprogramada'; a.arrived = false; a.needsConfirm = true;
      chat(a, 'pluz', MSG.reprogramadoPluz(a), { quick: true });
      log(a, 'reprogramada', 'Pluz reprogramó: ' + prev + ' → ' + fd(date) + ' · ' + slot + (f.dayFour ? ' (día 4, cabe en la ruta)' : ''), 'Pluz', 'reprogramacion');
      autoAssign(a);
      emit();
    },

    /* El contratista reprograma una cita dentro de la ruta de una cuadrilla (con validación de ruta). */
    reprogramToCrew(id: string, date: string, slot: string, crew: string) {
      const a = find(id);
      const n = dayN(a, date);
      if (n < 1 || n > 4) throw new Error('Fuera del plazo: sería el día ' + n + ' desde la solicitud.');
      const f = fit(a, date, slot, { crew });
      if (!f.ok) throw new Error('No se reprograma: ' + f.reason!.toLowerCase() + '.');
      const prev = a.date ? fd(a.date) + ' · ' + a.slot + (a.crew ? ' · Cuadrilla ' + a.crew : '') : 'sin fecha';
      a.crew = crew; a.date = date; a.slot = slot; a.status = 'Reprogramada'; a.arrived = false; a.needsConfirm = true;
      a.assign = { mode: f.role === 'zona' ? 'zona' : 'manual', home: f.home!, detour: f.detour };
      chat(a, 'pluz', MSG.reprogramadoPluz(a), { quick: true });
      log(a, 'reprogramada', 'Contratista reprogramó: ' + prev + ' → ' + fd(date) + ' · ' + slot + ' · Cuadrilla ' + crew + (f.dayFour ? ' (día 4, cabe en la ruta)' : '') + ' · +' + Math.round(f.detour!) + ' min de ruta', CONTRACTORS[a.contractor], 'reprogramacion');
      emit();
    },

    pluzCancel(id: string) {
      const a = find(id);
      a.status = 'Cancelada';
      chat(a, 'pluz', MSG.cancelada());
      log(a, 'cancelada', 'Pluz canceló la cita', 'Pluz', 'cancelacion');
      emit();
    },

    resend(id: string) {
      const a = find(id);
      if (a.status === 'Pendiente de contacto') return actions.startContact(id);
      a.attempts++;
      chat(a, 'pluz', MSG.reenvio(a), { link: true, quick: !['Confirmada', 'Recordada', 'En camino'].includes(a.status) });
      log(a, 'whatsapp', 'WhatsApp reenviado (intento ' + a.attempts + ')', 'Pluz', null);
      emit();
    },

    reminder(id: string) {
      const a = find(id);
      if (!['Confirmada', 'Reprogramada'].includes(a.status)) throw new Error('Solo se recuerdan citas confirmadas o reprogramadas.');
      a.status = 'Recordada';
      chat(a, 'pluz', MSG.recordatorio(a));
      log(a, 'recordatorio', 'Recordatorio de visita enviado', 'Pluz', null);
      emit();
    },

    validateAddress(id: string) {
      const a = find(id);
      a.addressValid = true;
      log(a, 'direccion', 'Dirección validada por Pluz', 'Pluz', null);
      emit();
    },

    assignCrew(id: string, crew: string): FitResult | null | undefined {
      const a = find(id);
      if (crew === 'auto') {
        const f = autoAssign(a, true);
        log(a, 'asignacion', f && f.ok ? 'Asignación automática restablecida: Cuadrilla ' + a.crew + ' (' + zoneName(a.contractor, a.crew!) + (f.role === 'apoyo' ? ', apoyo' : '') + ')' : 'Asignación automática: sin cuadrilla disponible', CONTRACTORS[a.contractor], 'asignacion');
        emit();
        return f;
      }
      if (crew && a.date && a.slot) {
        const taken = crewStops(a.contractor, crew, a.date, a.id).filter((s) => s.slot === a.slot).length;
        if (taken >= CREW_SLOT_CAPACITY) throw new Error('La Cuadrilla ' + crew + ' ya tiene ' + taken + ' visitas en ' + a.slot + '.');
      }
      a.crew = crew || null;
      a.assign = { mode: crew ? 'manual' : 'sin', home: homeCrew(a).crew, reason: crew ? '' : 'Desasignada por el contratista' };
      log(a, 'asignacion', crew ? 'Asignación manual a Cuadrilla ' + crew + ' (' + zoneName(a.contractor, crew) + ')' : 'Cuadrilla desasignada', CONTRACTORS[a.contractor], 'asignacion');
      emit();
      return undefined;
    },

    onTheWay(id: string) {
      const a = find(id);
      const r = route(a.contractor, a.crew!, a.date!);
      const lg = r.legs.find((l) => l.stop.id === a.id);
      const eta = lg ? hm(lg.arrive) : '—';
      a.status = 'En camino'; a.eta = eta;
      chat(a, 'pluz', MSG.enCamino(a, eta));
      log(a, 'camino', 'Técnico en camino · llegada estimada ' + eta, 'Técnico · Cuadrilla ' + a.crew, 'campo');
      emit();
    },

    arrived(id: string) {
      const a = find(id);
      a.arrived = true;
      chat(a, 'pluz', MSG.llego());
      log(a, 'llego', 'Técnico llegó al predio', 'Técnico · Cuadrilla ' + a.crew, 'campo');
      emit();
    },

    saveResult(id: string, outcome: string, comment?: string) {
      const a = find(id);
      if (!outcome) throw new Error('Elige el resultado de la visita.');
      const label = ({ presente: 'cliente presente', representante: 'atendió un representante', ausente: 'cliente ausente' } as Record<string, string>)[outcome];
      a.status = outcome === 'ausente' ? 'Cliente ausente' : 'Realizada';
      a.result = outcome; a.comment = comment || '';
      chat(a, 'pluz', outcome === 'ausente' ? MSG.ausente() : MSG.realizada(), outcome === 'ausente' ? { link: true } : {});
      log(a, 'resultado', 'Resultado: ' + label + (comment ? ' · "' + comment + '"' : ''), 'Técnico · Cuadrilla ' + a.crew, 'campo');
      emit();
    },

    createQuick(f: QuickForm, opt: QuickOption, mode: 'confirmar' | 'ofrecer'): Appt {
      const n = 1041 + st.appts.length;
      const token = randomToken();
      const a: Appt = {
        id: 'FT-2026-' + n, name: f.name.trim(), phone: f.phone.trim(), zone: f.zone, address: f.address, node: f.node, pt: f.pt,
        status: 'Pendiente de contacto', contractor: opt.contractor, crew: null, requested: today, date: opt.date, slot: opt.slot,
        attempts: 0, addressValid: true, dni: f.dni.trim(), token, history: [], chat: [], representative: null, comment: '', arrived: false, quick: true
      };
      st.appts.push(a);
      log(a, 'registrada', 'Solicitud registrada (agendamiento rápido)', 'Pluz', null);
      a.attempts = 1;
      chat(a, 'pluz', MSG.saludo(a));
      if (mode === 'confirmar') {
        a.status = 'Confirmada';
        log(a, 'whatsapp', 'WhatsApp enviado con el enlace personal', 'Pluz', null);
        log(a, 'confirmo', 'Cliente confirmó en línea · ' + fd(a.date!) + ' · ' + a.slot + ' (agendamiento rápido)', 'Cliente', 'confirmacion');
        chat(a, 'pluz', MSG.confirmado(a), { link: true });
        autoAssign(a);
      } else {
        a.status = 'Franja ofrecida'; a.needsConfirm = true;
        chat(a, 'pluz', MSG.oferta(a), { quick: true });
        log(a, 'whatsapp', 'WhatsApp enviado · franja ofrecida: ' + fd(a.date!) + ' · ' + a.slot, 'Pluz', 'contacto');
      }
      emit();
      return a;
    }
  };

  /* Opciones de agendamiento rápido: recorre contratistas, días y franjas y ordena
   * por fecha más próxima y menor impacto en las rutas. */
  function quickOptions(f: { node: number }, contractor: ContractorId | null): QuickOption[] {
    const tmp = { id: '__nuevo__', node: f.node, requested: today, contractor: contractor || 'A', crew: null, date: null, slot: null, status: 'Pendiente de contacto' } as unknown as Appt;
    const out: QuickOption[] = [];
    for (const c of contractor ? [contractor] : (Object.keys(CONTRACTORS) as ContractorId[])) {
      tmp.contractor = c;
      for (const d of allowedDates(tmp, false)) {
        for (const slot of slotsFor(d.date)) {
          const ft = fit(tmp, d.date, slot, { contractor: c });
          if (ft.ok) out.push({ contractor: c, date: d.date, slot, crew: ft.crew!, role: ft.role!, detour: ft.detour!, n: d.n });
        }
      }
    }
    out.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.detour - y.detour));
    const perDay: Record<string, number> = {};
    return out.filter((o) => (perDay[o.date] = (perDay[o.date] || 0) + 1) <= 2).slice(0, 6);
  }

  /* ---------- Carga de los datos de ejemplo ---------- */
  function seed() {
    SEED.forEach((r) => {
      const [n, name, phone, zone, address, pt, status, contractor, crew, reqOff, dateOff, slot, attempts, addressValid, dni, token] = r;
      const requested = addDays(today, reqOff);
      const date = dateOff === null ? null : dateOff === 0 ? today : nextWorkday(today, dateOff);
      const slots = date ? slotsFor(date) : [];
      const a: Appt = {
        id: 'FT-2026-' + n, name, phone, zone, address, pt, node: D.graph.snap(pt[0], pt[1]), status, contractor, crew, requested, date,
        slot: date ? (slots.includes(slot!) ? slot : slots[0]) : null, attempts, addressValid, dni, token,
        history: [], chat: [], representative: null, comment: '', arrived: false, needsConfirm: status === 'Franja ofrecida'
      };
      const h = (kind: string, text: string, actor: string, d: string, t: string) => a.history.push({ kind, text, actor, at: lima(d, t) });
      h('registrada', 'Solicitud registrada', 'Pluz', requested, '08:40');
      if (status !== 'Pendiente de contacto') {
        h('whatsapp', 'WhatsApp enviado · franja ofrecida', 'Pluz', requested, '09:15');
        a.chat.push({ from: 'pluz', text: MSG.saludo(a), at: lima(requested, '09:15') });
        a.chat.push({ from: 'pluz', text: MSG.oferta(a), at: lima(requested, '09:15'), quick: status === 'Franja ofrecida' });
      } else {
        h('whatsapp', 'Intento de contacto 1 · sin respuesta', 'Pluz', requested, '09:20');
        h('whatsapp', 'Intento de contacto 2 · sin respuesta', 'Pluz', addDays(requested, 1), '10:05');
      }
      if (['Confirmada', 'Recordada', 'En camino', 'Realizada', 'Cliente ausente', 'Reprogramada'].includes(status)) {
        h('confirmo', 'Cliente confirmó la visita (vía WhatsApp)', 'Cliente', requested, '10:30');
        a.chat.push({ from: 'cliente', text: 'Confirmo', at: lima(requested, '10:30') });
        a.chat.push({ from: 'pluz', text: MSG.confirmado(a), at: lima(requested, '10:31'), link: true });
      }
      if (status === 'Reprogramada') {
        h('reprogramada', 'Cliente reprogramó al ' + fd(a.date!) + ' · ' + a.slot + ' (vía link único)', 'Cliente', today, '07:10');
        a.chat.push({ from: 'pluz', text: MSG.reprogramado(a), at: lima(today, '07:10'), link: true });
      }
      if (status === 'Cancelada') {
        h('cancelada', 'Cliente canceló la visita (vía WhatsApp)', 'Cliente', requested, '11:00');
        a.chat.push({ from: 'cliente', text: 'Ya no necesito la visita, gracias.', at: lima(requested, '11:00') });
        a.chat.push({ from: 'pluz', text: MSG.cancelada(), at: lima(requested, '11:01') });
      }
      if (status === 'Recordada') {
        h('recordatorio', 'Recordatorio de visita enviado', 'Pluz', a.date!, '07:00');
        a.chat.push({ from: 'pluz', text: MSG.recordatorio(a), at: lima(a.date!, '07:00') });
      }
      if (['En camino', 'Realizada', 'Cliente ausente'].includes(status)) {
        h('recordatorio', 'Recordatorio de visita enviado', 'Pluz', a.date!, '07:00');
        a.chat.push({ from: 'pluz', text: MSG.recordatorio(a), at: lima(a.date!, '07:00') });
        const t0 = status === 'En camino' ? '09:52' : '07:55';
        h('camino', 'Técnico en camino', 'Técnico · Cuadrilla ' + crew, a.date!, t0);
        a.chat.push({ from: 'pluz', text: MSG.enCamino(a, status === 'En camino' ? '10:15' : '08:20'), at: lima(a.date!, t0) });
      }
      if (status === 'Realizada') {
        a.arrived = true; a.result = 'presente';
        h('llego', 'Técnico llegó al predio', 'Técnico · Cuadrilla ' + crew, a.date!, '08:18');
        h('resultado', 'Resultado: cliente presente', 'Técnico · Cuadrilla ' + crew, a.date!, '08:50');
        a.chat.push({ from: 'pluz', text: MSG.realizada(), at: lima(a.date!, '08:50') });
      }
      if (status === 'Cliente ausente') {
        a.arrived = true; a.result = 'ausente';
        h('llego', 'Técnico llegó al predio', 'Técnico · Cuadrilla ' + crew, a.date!, '08:24');
        h('resultado', 'Resultado: cliente ausente · "Se tocó la puerta y se llamó dos veces"', 'Técnico · Cuadrilla ' + crew, a.date!, '08:40');
        a.chat.push({ from: 'pluz', text: MSG.ausente(), at: lima(a.date!, '08:40'), link: true });
      }
      st.appts.push(a);
    });
    // Asignación automática por zona de todas las citas agendadas (las ya atendidas primero).
    const ORDER: Status[] = ['Realizada', 'Cliente ausente', 'En camino'];
    const scheduled = st.appts.filter((a) => a.date && a.slot && (['Confirmada', 'Recordada', 'Reprogramada', 'En camino', 'Realizada', 'Cliente ausente'] as Status[]).includes(a.status));
    scheduled.forEach((a) => { a.crew = null; });
    scheduled
      .sort((x, y) => (x.date! < y.date! ? -1 : x.date! > y.date! ? 1 : (Number(ORDER.includes(y.status)) - Number(ORDER.includes(x.status))) || (x.slot! < y.slot! ? -1 : x.slot! > y.slot! ? 1 : 0)))
      .forEach((a) => {
        const f = autoAssign(a, true);
        const z = (c: string) => 'Cuadrilla ' + c + ' (' + zoneName(a.contractor, c) + ')';
        const text = f && f.ok
          ? (f.role === 'zona' ? 'Asignada automáticamente a ' + z(f.crew!) + ' por zona' : 'Asignada automáticamente a ' + z(f.crew!) + ' como apoyo: ' + z(f.home!) + ' — ' + f.homeReason!.toLowerCase() + ' · +' + Math.round(f.detour!) + ' min de ruta')
          : 'Sin cuadrilla disponible: ' + (f ? f.reason : '');
        a.history.push({ kind: 'asignacion', text, actor: 'Sistema', at: lima(a.requested, '16:00') });
      });
    // Cambios recientes ya vistos por el contratista (sin marca "Nuevo").
    const seedChanges: [string, string, string, string][] = [
      ['FT-2026-1043', 'campo', 'Técnico en camino · llegada estimada 10:15', 'Técnico · Cuadrilla 2'],
      ['FT-2026-1048', 'campo', 'Resultado: cliente ausente', 'Técnico · Cuadrilla 3'],
      ['FT-2026-1046', 'reprogramacion', 'Cliente reprogramó su visita (vía link único)', 'Cliente'],
      ['FT-2026-1042', 'confirmacion', 'Cliente confirmó la visita (vía WhatsApp)', 'Cliente'],
      ['FT-2026-1047', 'cancelacion', 'Cliente canceló la visita (vía WhatsApp)', 'Cliente']
    ];
    seedChanges.reverse().forEach(([id, kind, text, actor]) => {
      const a = find(id);
      const hh = [...a.history].reverse().find((x) => x.text.startsWith(text.split(' (')[0].split(' ·')[0])) || a.history[a.history.length - 1];
      st.seq++;
      st.changes.unshift({ seq: st.seq, id, contractor: a.contractor, kind, text, actor, at: hh.at });
    });
    st.changes.sort((x, y) => (x.at < y.at ? 1 : -1));
    st.lastSeen = { A: st.seq, B: st.seq };
  }
  if (opts.seed !== false) seed();

  /* ---------- Sincronización con la base de datos (fase 2) ----------
   * No cambian las reglas: solo reemplazan o agregan citas y cambios que llegan de otro
   * dispositivo, y avisan a la interfaz. */
  function hydrate(appts: Appt[], changes: Change[], lastSeen?: Partial<Record<ContractorId, number>>) {
    st.appts = appts;
    st.changes = changes.slice().sort((x, y) => (x.at < y.at ? 1 : -1));
    st.seq = st.changes.reduce((m, c) => Math.max(m, c.seq), 0);
    st.lastSeen = { A: lastSeen?.A ?? st.seq, B: lastSeen?.B ?? st.seq };
    emit();
  }
  function upsertAppt(a: Appt) {
    const i = st.appts.findIndex((x) => x.id === a.id);
    if (i >= 0) st.appts[i] = a; else st.appts.push(a);
  }
  /* Agrega un cambio que llegó de otro dispositivo (sin duplicar). */
  function addChange(c: Omit<Change, 'seq'> & { seq?: number }): boolean {
    const dup = st.changes.some((x) => x.id === c.id && x.kind === c.kind && x.at === c.at && x.text === c.text);
    if (dup) return false;
    st.seq = Math.max(st.seq + 1, c.seq ?? 0);
    st.changes.unshift({ ...c, seq: st.seq } as Change);
    st.changes.sort((x, y) => (x.at < y.at ? 1 : -1));
    return true;
  }

  return {
    state: st,
    today,
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    getVersion: () => st.version,
    emit,
    MSG, hm, dayText, linkFor, find, byToken, isClosed, deadline, remaining, atRisk, dayN,
    options, toStop, crewStops, route, crewPlan, homeCrew, zoneName,
    fit, autoAssign, allowedDates, availability, firstAvailable, nearestOptions, quickOptions,
    actions,
    hydrate, upsertAppt, addChange, chat, log,
    /* Marca como vistos los cambios del contratista. */
    markSeen(c: ContractorId) { st.lastSeen[c] = st.seq; emit(); },
    setRouteCfg(c: ContractorId, patch: Partial<RouteCfg>) { st.routeCfg[c] = { ...st.routeCfg[c], ...patch }; emit(); },
    setRouteCond(c: ContractorId, k: string, v: boolean) { st.routeCfg[c] = { ...st.routeCfg[c], cond: { ...st.routeCfg[c].cond, [k]: v } }; emit(); }
  };
}
