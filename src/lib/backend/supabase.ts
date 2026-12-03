/* Modo en línea: Supabase (PostgreSQL + Auth + Realtime + Edge Functions).
 * Se activa solo si existen VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY. La seguridad la pone la
 * base de datos (RLS y funciones en supabase/migrations); aquí solo se llaman. */
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { Account, Role } from '../../app/accounts';
import type { ContractorId } from '../data/constants';
import type { Appt, Change, FunnelEvent, Incident, IncidentType, Position } from '../rules/types';
import type { Backend, OtpResult, PublicData, StaffData, VerifyResult, Watchers } from './types';

interface CitaRow { id: string; datos: Appt }
interface CambioRow { seq: number; cita_id: string; contratista: ContractorId; tipo: string; texto: string; actor: string; creado: string }
interface IncRow { id: string; tipo: IncidentType; lat: number; lng: number; radio_m: number; nota: string | null; reportado_por: string; creado: string; vence: string; confirmaciones: number }
interface EvRow { sesion: string; origen: 'link' | 'qr'; campana: string; paso: string; tipo: FunnelEvent['type']; campo: string | null; detalle: string | null; cita_id: string | null; creado: string }

const toChange = (r: CambioRow): Change => ({ seq: r.seq, id: r.cita_id, contractor: r.contratista, kind: r.tipo, text: r.texto, actor: r.actor, at: new Date(r.creado).toISOString() });
const toIncident = (r: IncRow): Incident => ({ id: r.id, type: r.tipo, lat: r.lat, lng: r.lng, radius: r.radio_m, note: r.nota ?? undefined, by: r.reportado_por, at: r.creado, expires: r.vence, confirms: r.confirmaciones });
const toEvent = (r: EvRow): FunnelEvent => ({ session: r.sesion, origin: r.origen, campaign: r.campana, step: r.paso, type: r.tipo, field: r.campo ?? undefined, detail: r.detalle ?? undefined, apptId: r.cita_id ?? undefined, at: r.creado });
/* El DNI nunca viaja dentro del documento de la cita. */
const stripDni = (a: Appt): Appt => ({ ...a, dni: '' });
const isDni = (s: string) => /^\d{8}$/.test(s);

function fail(error: { message: string } | null, msg?: string) {
  if (error) throw new Error(msg ?? error.message);
}

export function createSupabaseBackend(url: string, anonKey: string): Backend {
  const sb: SupabaseClient = createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
  const OTP_REAL = import.meta.env.VITE_OTP_REAL === '1';
  let posChannel: RealtimeChannel | null = null;
  const posChan = () => {
    if (!posChannel) { posChannel = sb.channel('posiciones', { config: { broadcast: { self: false } } }); posChannel.subscribe(); }
    return posChannel;
  };

  async function profile(userId: string, email: string): Promise<Account> {
    const { data, error } = await sb.from('perfiles').select('rol, contratista, cuadrilla, nombre').eq('user_id', userId).maybeSingle();
    fail(error);
    if (!data) throw new Error('Tu cuenta no tiene un rol asignado. Pide a Pluz que la configure.');
    return { user: email, role: data.rol as Role, name: data.nombre || email, contractor: data.contratista ?? undefined, crew: data.cuadrilla ?? undefined };
  }

  const backend: Backend = {
    kind: 'supabase',
    async signIn(user, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email: user.trim().toLowerCase(), password });
      if (error || !data.user) throw new Error('Usuario o contraseña incorrectos.');
      return profile(data.user.id, data.user.email ?? user);
    },
    async restore() {
      const { data } = await sb.auth.getSession();
      const u = data.session?.user;
      if (!u) return null;
      try { return await profile(u.id, u.email ?? ''); } catch { return null; }
    },
    async signOut() { await sb.auth.signOut(); },

    async loadStaff(): Promise<StaffData | null> {
      const [citas, cambios, config] = await Promise.all([
        sb.from('citas').select('id, datos').order('id').limit(5000),
        sb.from('cambios').select('*').order('seq', { ascending: false }).limit(800),
        sb.from('config').select('clave, valor')
      ]);
      fail(citas.error); fail(cambios.error); fail(config.error);
      const appts = (citas.data as CitaRow[]).map((r) => r.datos);
      if (!appts.length) return null;
      return {
        appts,
        changes: (cambios.data as CambioRow[]).map(toChange),
        config: Object.fromEntries((config.data ?? []).map((r: { clave: string; valor: unknown }) => [r.clave, r.valor]))
      };
    },
    async saveAppts(list) {
      for (const a of list) {
        const row = { id: a.id, token: a.token, contratista: a.contractor, estado: a.status, datos: stripDni(a) };
        const up = await sb.from('citas').update(row).eq('id', a.id).select('id');
        fail(up.error);
        if (!up.data?.length) { const ins = await sb.from('citas').insert(row); fail(ins.error); }
        if (isDni(a.dni)) { const r = await sb.rpc('guardar_dni', { p_cita: a.id, p_dni: a.dni }); fail(r.error); }
      }
    },
    async saveChanges(list) {
      if (!list.length) return;
      const rows = list.map((c) => ({ cita_id: c.id, contratista: c.contractor, tipo: c.kind, texto: c.text, actor: c.actor, creado: c.at }));
      const { error } = await sb.from('cambios').upsert(rows, { onConflict: 'cita_id,tipo,creado,texto', ignoreDuplicates: true });
      fail(error);
    },
    async saveConfig(key, value) {
      const { error } = await sb.from('config').upsert({ clave: key, valor: value, actualizado: new Date().toISOString() });
      fail(error);
    },
    async revealDni(id) {
      const { data, error } = await sb.rpc('revelar_dni', { p_cita: id });
      fail(error);
      return (data as string) ?? '';
    },
    async maskedDni() {
      const { data, error } = await sb.rpc('dni_enmascarados');
      fail(error);
      return Object.fromEntries(((data as { cita_id: string; ultimos4: string }[]) ?? []).map((r) => [r.cita_id, r.ultimos4]));
    },
    async logExport(detail) { await sb.rpc('registrar_exportacion', { p_detalle: detail }); },

    async loadPublic(token): Promise<PublicData> {
      const occ = await sb.rpc('ocupacion');
      fail(occ.error);
      let own: Appt | null = null;
      if (token) {
        const r = await sb.rpc('cita_publica', { p_token: token });
        fail(r.error);
        own = (r.data as Appt | null) ?? null;
      }
      const occupancy = ((occ.data as Appt[]) ?? []).filter((x) => !own || x.id !== own.id);
      // La ocupación oculta los números reales: se excluye la propia cita por cuadrilla, fecha y franja.
      if (own) {
        const i = occupancy.findIndex((x) => x.contractor === own!.contractor && x.crew === own!.crew && x.date === own!.date && x.slot === own!.slot && x.node === own!.node);
        if (i >= 0) occupancy.splice(i, 1);
      }
      return { own, occupancy };
    },
    async saveOwn(token, a, changes) {
      const { error } = await sb.rpc('cliente_guardar', { p_token: token, p_datos: stripDni(a), p_cambios: changes.map((c) => ({ kind: c.kind, text: c.text, at: c.at })) });
      fail(error);
    },
    async register(a, dni, consent, changes) {
      const { data, error } = await sb.rpc('cliente_registrar', {
        p_datos: stripDni(a), p_dni: dni,
        p_consentimiento: { ...consent, agent: navigator.userAgent },
        p_cambios: changes.map((c) => ({ kind: c.kind, text: c.text, at: c.at }))
      });
      fail(error);
      return data as { id: string; token: string };
    },
    async findOpen(dni, phone) {
      const { data, error } = await sb.rpc('cliente_existente', { p_dni: dni, p_celular: phone });
      fail(error);
      return (data as string | null) ?? null;
    },
    async verifyIdentity(token, last3) {
      const { data, error } = await sb.rpc('cliente_verificar', { p_token: token, p_ultimos3: last3 });
      fail(error);
      return data as VerifyResult;
    },
    async erase(token) { const { error } = await sb.rpc('cliente_borrar', { p_token: token }); fail(error); },
    async sendOtp(phone) {
      if (OTP_REAL) {
        const { error } = await sb.functions.invoke('enviar-otp', { body: { phone } });
        fail(error, 'No pudimos enviar el SMS. Intenta de nuevo en unos minutos.');
        return { simulated: null };
      }
      const { data, error } = await sb.rpc('otp_enviar', { p_celular: phone });
      fail(error);
      return { simulated: (data as string | null) ?? null };
    },
    async verifyOtp(phone, code) {
      const { data, error } = await sb.rpc('otp_verificar', { p_celular: phone, p_codigo: code });
      fail(error);
      return data as OtpResult;
    },
    async logEvent(e) { await sb.rpc('registrar_evento', { p: e }); },
    async savePush(token, sub) { const { error } = await sb.rpc('guardar_push', { p_token: token, p_sub: sub }); fail(error); },
    async sendPush(token, title, body) {
      const { error } = await sb.functions.invoke('enviar-push', { body: { token, title, body } });
      return !error;
    },

    async loadEvents() {
      const { data, error } = await sb.from('eventos_formulario').select('*').order('id').limit(10000);
      fail(error);
      return (data as EvRow[]).map(toEvent);
    },
    async loadIncidents() {
      const { data, error } = await sb.from('incidentes').select('*').gt('vence', new Date().toISOString());
      fail(error);
      return (data as IncRow[]).map(toIncident);
    },
    async saveIncident(i) {
      const { error } = await sb.from('incidentes').upsert({ id: i.id, tipo: i.type, lat: i.lat, lng: i.lng, radio_m: i.radius, nota: i.note ?? null, reportado_por: i.by, creado: i.at, vence: i.expires, confirmaciones: i.confirms });
      fail(error);
    },
    publishPosition(p) { void posChan().send({ type: 'broadcast', event: 'pos', payload: p }); },

    watch(w: Watchers, scope, token) {
      const subs: RealtimeChannel[] = [];
      const pos = posChan();
      if (w.position) pos.on('broadcast', { event: 'pos' }, (m) => w.position!(m.payload as Position));
      let timer: ReturnType<typeof setInterval> | undefined;
      if (scope === 'staff') {
        let ch = sb.channel('hub-datos-' + Math.random().toString(36).slice(2, 8));
        if (w.appt) ch = ch.on('postgres_changes', { event: '*', schema: 'public', table: 'citas' }, (p) => { const row = p.new as CitaRow; if (row?.datos) w.appt!(row.datos); });
        if (w.change) ch = ch.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'cambios' }, (p) => w.change!(toChange(p.new as CambioRow)));
        if (w.config) ch = ch.on('postgres_changes', { event: '*', schema: 'public', table: 'config' }, (p) => { const r = p.new as { clave: string; valor: unknown }; if (r?.clave) w.config!(r.clave, r.valor); });
        if (w.incidents) ch = ch.on('postgres_changes', { event: '*', schema: 'public', table: 'incidentes' }, () => { void backend.loadIncidents().then((l) => w.incidents!(l)); });
        if (w.event) ch = ch.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'eventos_formulario' }, (p) => w.event!(toEvent(p.new as EvRow)));
        subs.push(ch.subscribe());
      } else if (token) {
        // El cliente no tiene sesión: consulta su cita cada 8 s (estado, hora estimada, cambios).
        timer = setInterval(() => {
          void sb.rpc('cita_publica', { p_token: token }).then(({ data }) => { if (data) w.appt?.(data as Appt); });
        }, 8000);
      }
      return () => { subs.forEach((c) => void sb.removeChannel(c)); if (timer) clearInterval(timer); };
    }
  };
  return backend;
}
