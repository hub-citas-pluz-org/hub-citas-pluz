/* Modo local: los datos se guardan en este navegador (localStorage) y se comparten al instante
 * entre las pestañas abiertas con BroadcastChannel. Sirve para usar el hub sin servidor y para
 * las pruebas. Con Supabase configurado se usa el modo en línea (supabase.ts). */
import { authenticate } from '../../app/accounts';
import type { Appt, Change, FunnelEvent, Incident, Position } from '../rules/types';
import type { Backend, OtpResult, PublicData, StaffData, VerifyResult, Watchers } from './types';

const K = { citas: 'hubcitas:citas', config: 'hubcitas:config', eventos: 'hubcitas:eventos', incidentes: 'hubcitas:incidentes', otp: 'hubcitas:otp', intentos: 'hubcitas:intentos', sesion: 'hubcitas:sesion', seq: 'hubcitas:seq' };

type Msg =
  | { t: 'appt'; a: Appt }
  | { t: 'change'; c: Change }
  | { t: 'config'; k: string; v: unknown }
  | { t: 'incidents'; list: Incident[] }
  | { t: 'position'; p: Position }
  | { t: 'event'; e: FunnelEvent };

function read<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}
function write(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* sin espacio o bloqueado: se sigue en memoria */ }
}
const sha = async (s: string) => {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
};

export function createLocalBackend(): Backend {
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('hubcitas') : null;
  const listeners = new Set<(m: Msg) => void>();
  channel?.addEventListener('message', (ev: MessageEvent<Msg>) => listeners.forEach((f) => f(ev.data)));
  const post = (m: Msg) => channel?.postMessage(m);

  const loadCitas = () => read<{ appts: Appt[]; changes: Change[] } | null>(K.citas, null);
  const saveCitas = (d: { appts: Appt[]; changes: Change[] }) => write(K.citas, d);

  function mergeAppts(list: Appt[]) {
    const d = loadCitas() ?? { appts: [], changes: [] };
    for (const a of list) {
      const i = d.appts.findIndex((x) => x.id === a.id);
      if (i >= 0) d.appts[i] = a; else d.appts.push(a);
    }
    saveCitas(d);
  }
  function mergeChanges(list: Change[]) {
    const d = loadCitas() ?? { appts: [], changes: [] };
    for (const c of list) {
      if (!d.changes.some((x) => x.id === c.id && x.kind === c.kind && x.at === c.at && x.text === c.text)) d.changes.push(c);
    }
    saveCitas(d);
  }

  const backend: Backend = {
    kind: 'local',
    async signIn(user, password) {
      const acc = authenticate(user, password);
      if (!acc) throw new Error('Usuario o contraseña incorrectos.');
      try { sessionStorage.setItem(K.sesion, JSON.stringify(acc)); } catch { /* sin almacenamiento */ }
      return acc;
    },
    async restore() {
      try { const v = sessionStorage.getItem(K.sesion); return v ? JSON.parse(v) : null; } catch { return null; }
    },
    async signOut() { try { sessionStorage.removeItem(K.sesion); } catch { /* nada */ } },

    async loadStaff(): Promise<StaffData | null> {
      const d = loadCitas();
      if (!d || !d.appts.length) return null;
      return { appts: d.appts, changes: d.changes, config: read(K.config, {}) };
    },
    async saveAppts(list) { if (!list.length) return; mergeAppts(list); list.forEach((a) => post({ t: 'appt', a })); },
    async saveChanges(list) { if (!list.length) return; mergeChanges(list); list.forEach((c) => post({ t: 'change', c })); },
    async saveConfig(key, value) { const c = read<Record<string, unknown>>(K.config, {}); c[key] = value; write(K.config, c); post({ t: 'config', k: key, v: value }); },
    async revealDni(id) { return loadCitas()?.appts.find((a) => a.id === id)?.dni ?? ''; },
    async maskedDni() { return Object.fromEntries((loadCitas()?.appts ?? []).map((a) => [a.id, a.dni.slice(-4)])); },
    async logExport() { /* en modo local no hay auditoría central */ },

    async loadPublic(token): Promise<PublicData> {
      const d = loadCitas();
      const appts = d?.appts ?? [];
      return { own: token ? appts.find((a) => a.token === token) ?? null : null, occupancy: appts.filter((a) => a.token !== token) };
    },
    async saveOwn(_token, a, changes) { await backend.saveAppts([a]); await backend.saveChanges(changes); },
    async register(a, dni, _consent, changes) {
      const d = loadCitas() ?? { appts: [], changes: [] };
      const seq = Math.max(5000, read<number>(K.seq, 4999) + 1, ...d.appts.map((x) => Number(x.id.replace(/\D/g, '').slice(4)) + 1).filter((n) => n >= 5000));
      write(K.seq, seq);
      const id = 'FT-2026-' + seq;
      const token = Array.from(crypto.getRandomValues(new Uint8Array(8))).map((x) => 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 55]).join('');
      const final = { ...a, id, token, dni };
      await backend.saveAppts([final]);
      await backend.saveChanges(changes.map((c) => ({ ...c, id })));
      return { id, token };
    },
    async findOpen(dni, phone) {
      const a = loadCitas()?.appts.find((x) => x.dni === dni && x.phone === phone && !['Realizada', 'Cancelada', 'No realizada'].includes(x.status));
      return a?.token ?? null;
    },
    async verifyIdentity(token, last3): Promise<VerifyResult> {
      const a = loadCitas()?.appts.find((x) => x.token === token);
      if (!a) return 'no_existe';
      const all = read<Record<string, { n: number; until?: number }>>(K.intentos, {});
      const cur = all[token] ?? { n: 0 };
      if (cur.until && cur.until > Date.now()) return 'bloqueado';
      if (a.dni.slice(-3) === last3) { delete all[token]; write(K.intentos, all); return 'ok'; }
      cur.n += 1;
      if (cur.n >= 3) { cur.n = 0; cur.until = Date.now() + 15 * 60_000; all[token] = cur; write(K.intentos, all); return 'bloqueado'; }
      all[token] = cur; write(K.intentos, all);
      return 'incorrecto';
    },
    async erase(token) {
      const d = loadCitas();
      const a = d?.appts.find((x) => x.token === token);
      if (!a) throw new Error('Enlace no válido.');
      const closed = ['Realizada', 'Cancelada', 'No realizada', 'Cliente ausente'].includes(a.status);
      const anon: Appt = { ...a, name: 'Datos eliminados', phone: '', address: 'Datos eliminados', dni: '', representative: null, receiver: undefined, chat: [], status: closed ? a.status : 'Cancelada', flags: { ...a.flags, datosBorrados: true } };
      await backend.saveAppts([anon]);
    },
    async sendOtp(phone) {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      const all = read<Record<string, { h: string; exp: number; n: number; until?: number }>>(K.otp, {});
      if (all[phone]?.until && all[phone].until! > Date.now()) throw new Error('Demasiados intentos. Espera 15 minutos.');
      all[phone] = { h: await sha(code + phone), exp: Date.now() + 10 * 60_000, n: 0 };
      write(K.otp, all);
      return { simulated: code };
    },
    async verifyOtp(phone, code): Promise<OtpResult> {
      const all = read<Record<string, { h: string; exp: number; n: number; until?: number }>>(K.otp, {});
      const cur = all[phone];
      if (!cur || cur.exp < Date.now()) return 'vencido';
      if (cur.until && cur.until > Date.now()) return 'bloqueado';
      if (cur.h === await sha(code + phone)) { delete all[phone]; write(K.otp, all); return 'ok'; }
      cur.n += 1;
      if (cur.n >= 3) cur.until = Date.now() + 15 * 60_000;
      write(K.otp, all);
      return cur.n >= 3 ? 'bloqueado' : 'incorrecto';
    },
    async logEvent(e) {
      const list = read<FunnelEvent[]>(K.eventos, []);
      list.push(e);
      write(K.eventos, list.slice(-5000));
      post({ t: 'event', e });
    },
    async savePush() { /* las notificaciones del modo local se muestran desde la pestaña abierta */ },
    async sendPush() { return false; },

    async loadEvents() { return read<FunnelEvent[]>(K.eventos, []); },
    async loadIncidents() { return read<Incident[]>(K.incidentes, []).filter((i) => i.expires > new Date().toISOString()); },
    async saveIncident(i) {
      const list = read<Incident[]>(K.incidentes, []).filter((x) => x.expires > new Date().toISOString() && x.id !== i.id);
      list.push(i);
      write(K.incidentes, list);
      post({ t: 'incidents', list });
    },
    publishPosition(p) { post({ t: 'position', p }); },

    watch(w: Watchers) {
      const f = (m: Msg) => {
        if (m.t === 'appt') w.appt?.(m.a);
        else if (m.t === 'change') w.change?.(m.c);
        else if (m.t === 'config') w.config?.(m.k, m.v);
        else if (m.t === 'incidents') w.incidents?.(m.list);
        else if (m.t === 'position') w.position?.(m.p);
        else if (m.t === 'event') w.event?.(m.e);
      };
      listeners.add(f);
      return () => { listeners.delete(f); };
    }
  };
  return backend;
}
