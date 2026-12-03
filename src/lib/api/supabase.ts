/* Adaptador de Supabase. Usa solo la URL del proyecto y la clave pública (anon): los permisos
 * los aplica la base de datos (RLS y funciones RPC). La clave service_role NUNCA va aquí. */
import { createClient, type PostgrestError, type SupabaseClient } from '@supabase/supabase-js';
import type { Account } from '../../app/accounts';
import type { ContractorId } from '../data/constants';
import { ErrorDatos, type CodigoError, type DataAdapter, type Diff, type Tablero, type VistaCliente } from './types';

interface Perfil { email: string; rol: Account['role']; nombre: string; contratista?: ContractorId; cuadrilla?: string }

const CODIGOS: Record<string, CodigoError> = { '40001': 'conflicto', '42501': 'permiso', P0001: 'regla', P0002: 'no_existe' };

function traducir(e: PostgrestError | Error | null | undefined): ErrorDatos {
  if (!e) return new ErrorDatos('Error desconocido.', 'red');
  const code = (e as PostgrestError).code;
  if (code && CODIGOS[code]) return new ErrorDatos(e.message, CODIGOS[code]);
  if (code === 'PGRST301' || /JWT/i.test(e.message)) return new ErrorDatos('Tu sesión terminó. Vuelve a ingresar.', 'permiso');
  return new ErrorDatos('No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.', 'red');
}

const ERRORES_CLIENTE: Record<string, ErrorDatos> = {
  enlace_no_valido: new ErrorDatos('Enlace no válido.', 'no_existe'),
  demasiados_intentos: new ErrorDatos('Demasiados intentos. Espera unos minutos y vuelve a intentarlo.', 'limite')
};
function revisarCliente<T>(r: T | { error: string }): T {
  if (r && typeof r === 'object' && 'error' in r && typeof r.error === 'string') throw ERRORES_CLIENTE[r.error] ?? new ErrorDatos(r.error, 'regla');
  return r as T;
}

const cuentaDe = (p: Perfil): Account => ({ user: p.email, role: p.rol, name: p.nombre, contractor: p.contratista, crew: p.cuadrilla });

export function crearAdaptadorSupabase(url: string, anonKey: string): DataAdapter {
  const sb: SupabaseClient = createClient(url, anonKey, {
    // La sesión vive solo en memoria, como en el modo sin servidor: al recargar se vuelve a ingresar.
    auth: { persistSession: false, autoRefreshToken: true }
  });

  async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw traducir(error);
    return data as T;
  }

  const sinRegistros = (d: Diff) => ({ citas: d.citas, eventos: d.eventos, mensajes: d.mensajes, cambios: d.cambios });

  /* Tiempo real: ante cualquier cambio visible para el rol se vuelve a pedir el tablero (agrupado). */
  function escucharTablas(fn: () => void): () => void {
    let t: ReturnType<typeof setTimeout> | undefined;
    const aviso = () => { clearTimeout(t); t = setTimeout(fn, 250); };
    const ch = sb.channel('tablero-' + Math.random().toString(36).slice(2));
    for (const table of ['solicitudes', 'eventos', 'cambios']) ch.on('postgres_changes', { event: '*', schema: 'public', table }, aviso);
    ch.subscribe();
    return () => { clearTimeout(t); void sb.removeChannel(ch); };
  }

  return {
    modo: 'supabase',
    async iniciarSesion(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (error) {
        if (error.status === 400 || /invalid/i.test(error.message)) throw new ErrorDatos('Usuario o contraseña incorrectos.', 'credenciales');
        throw new ErrorDatos('No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.', 'red');
      }
      const p = await rpc<Perfil | null>('mi_perfil');
      if (!p) {
        await sb.auth.signOut();
        throw new ErrorDatos('Tu usuario no tiene un perfil asignado. Pide al administrador que lo registre.', 'permiso');
      }
      const token = (await sb.auth.getSession()).data.session?.access_token;
      if (token) sb.realtime.setAuth(token);
      return cuentaDe(p);
    },
    async cerrarSesion() { await sb.auth.signOut(); },
    tablero: () => rpc<Tablero>('obtener_tablero'),
    async guardar(d) { await rpc('guardar_cambios', { p: sinRegistros(d) }); },
    crear: (n) => rpc<{ id: string; token: string }>('crear_solicitud', {
      p: { provisional: n.provisional, cita: n.cita, eventos: n.eventos, mensajes: n.mensajes, cambios: n.cambios }
    }),
    revelarDni: (id) => rpc<string>('revelar_dni', { p_id: id }),
    async marcarVistos(c) { await rpc('marcar_vistos', { p_contratista: c }); },
    escuchar: escucharTablas,
    cliente: {
      async obtener(token) { return revisarCliente(await rpc<VistaCliente | { error: string }>('cliente_obtener', { p_token: token })); },
      async guardar(token, d) { revisarCliente(await rpc<{ ok: true } | { error: string }>('cliente_guardar', { p_token: token, p: sinRegistros(d) })); },
      async borrarDatos(token) { revisarCliente(await rpc<{ ok: true } | { error: string }>('borrar_mis_datos', { p_token: token })); },
      /* El cliente no tiene cuenta (no recibe tiempo real): se consulta cada 15 s con la pestaña visible. */
      escuchar(_token, fn) {
        const id = setInterval(() => { if (document.visibilityState === 'visible') fn(); }, 15000);
        return () => clearInterval(id);
      }
    }
  };
}
