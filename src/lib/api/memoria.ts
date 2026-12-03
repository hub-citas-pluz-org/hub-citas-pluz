/* Adaptador en memoria: funciona sin Supabase ni claves. Simula el servidor en el navegador
 * y sincroniza las pestañas abiertas con BroadcastChannel (no guarda nada en el disco:
 * al cerrar todas las pestañas, vuelve a las citas inventadas). */
import { authenticate, type Account } from '../../app/accounts';
import * as S from './servidor-memoria';
import { ErrorDatos, type DataAdapter, type Diff } from './types';

export interface BaseMemoria {
  hoy: string;
  /* Estado inicial (las 34 citas inventadas). */
  semilla: () => S.DbMemoria;
}

type Mensaje = { t: 'hola'; de: string } | { t: 'db'; de: string; rev: number; db: S.DbMemoria };

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const token = () => {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => abc[b % abc.length]).join('');
};

export function crearAdaptadorMemoria(cargarBase: () => Promise<BaseMemoria>, opciones: { canal?: string; now?: () => Date } = {}): DataAdapter {
  const now = opciones.now ?? (() => new Date());
  const yo = Math.random().toString(36).slice(2);
  const oyentes = new Set<() => void>();
  let cuenta: Account | null = null;
  let db: S.DbMemoria | null = null;
  let rev = 0;
  let hoy = '';
  const canal = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(opciones.canal ?? 'hub-citas') : null;

  const avisar = () => oyentes.forEach((f) => f());
  const publicar = () => { if (db) canal?.postMessage({ t: 'db', de: yo, rev, db } satisfies Mensaje); };

  canal?.addEventListener('message', (e: MessageEvent<Mensaje>) => {
    const m = e.data;
    if (m.t === 'hola' && db) publicar();
    if (m.t === 'db' && (m.rev > rev || (m.rev === rev && m.de > yo))) {
      if (m.rev === rev && db && JSON.stringify(m.db) === JSON.stringify(db)) return;
      db = m.db; rev = m.rev;
      avisar();
    }
  });

  let listo: Promise<S.DbMemoria> | null = null;
  function base(): Promise<S.DbMemoria> {
    if (!listo) {
      listo = (async () => {
        const b = await cargarBase();
        hoy = b.hoy;
        // Si hay otra pestaña abierta, se usa su estado; si no, la semilla.
        canal?.postMessage({ t: 'hola', de: yo } satisfies Mensaje);
        if (canal) await espera(150);
        if (!db) db = b.semilla();
        return db;
      })();
    }
    return listo.then(() => db!);
  }

  /* Ejecuta una operación como transacción: si falla, no cambia nada (salvo el registro de intentos). */
  async function operar<T>(fn: (d: S.DbMemoria) => T, escribe = true): Promise<T> {
    const actual = await base();
    await espera(0);
    try {
      const { db: nuevo, r } = S.transaccion(actual, fn);
      db = nuevo;
      if (escribe) { rev++; publicar(); avisar(); }
      return r;
    } catch (e) {
      if (e instanceof ErrorDatos && (e.codigo === 'no_existe' || e.codigo === 'limite')) {
        const copia = structuredClone(actual);
        try { fn(copia); } catch { /* solo interesa el registro de intentos */ }
        db = { ...actual, intentos: copia.intentos };
      }
      throw e;
    }
  }
  const sesion = () => {
    if (!cuenta) throw new ErrorDatos('Tu sesión terminó. Vuelve a ingresar.', 'permiso');
    return cuenta;
  };

  return {
    modo: 'memoria',
    async iniciarSesion(email, password) {
      await espera(150);
      const a = authenticate(email, password);
      if (!a) throw new ErrorDatos('Usuario o contraseña incorrectos.', 'credenciales');
      cuenta = a;
      return a;
    },
    async cerrarSesion() { cuenta = null; },
    async tablero() { const d = await base(); return S.tablero(d, sesion(), hoy); },
    guardar: (d: Diff) => operar((x) => S.guardarCambios(x, sesion(), d, hoy, now())),
    crear: (n) => operar((x) => S.crearSolicitud(x, sesion(), n, hoy, now(), token())),
    revelarDni: (id) => operar((x) => S.revelarDni(x, sesion(), id, now())),
    marcarVistos: (c) => operar((x) => S.marcarVistos(x, sesion(), c)),
    escuchar(fn) { oyentes.add(fn); return () => { oyentes.delete(fn); }; },
    cliente: {
      obtener: (t) => operar((x) => S.clienteObtener(x, t, hoy, now()), false),
      guardar: (t, d) => operar((x) => S.clienteGuardar(x, t, d, hoy, now())),
      borrarDatos: (t) => operar((x) => S.borrarMisDatos(x, t, now())),
      escuchar(_t, fn) { oyentes.add(fn); return () => { oyentes.delete(fn); }; }
    }
  };
}
