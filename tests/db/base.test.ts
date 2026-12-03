/* Pruebas de la base de datos real (PostgreSQL 16 con un simulador mínimo de Supabase).
 * Se ejecutan solo si HUB_DB_TEST=1 y las variables PGHOST/PGPORT/PGUSER apuntan a un servidor
 * de pruebas: crean desde cero la base «hubtest_vitest», aplican las migraciones y la semilla.
 *   HUB_DB_TEST=1 PGHOST=/var/tmp/pgtest PGPORT=54329 PGUSER=postgres npx vitest run tests/db */
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { TRANSICIONES } from '../../src/lib/rules/transitions';

const DB = 'hubtest_vitest';
const activo = process.env.HUB_DB_TEST === '1';

function psql(sql: string): string {
  try {
    return execFileSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-d', DB], { input: sql, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
  } catch (e) {
    throw new Error(String((e as { stderr?: string }).stderr || e), { cause: e });
  }
}

type Quien = 'anon' | string;
/** Ejecuta SQL como un usuario de la app (anon o un correo con perfil) dentro de una transacción. */
function como(quien: Quien, sql: string, { guardar = false } = {}): string {
  const rol = quien === 'anon' ? 'anon' : 'authenticated';
  const claims = quien === 'anon' ? { role: 'anon' } : { role: 'authenticated', email: quien };
  return psql(`begin;\nset local role ${rol};\nset local request.jwt.claims = '${JSON.stringify(claims)}';\n${sql}\n${guardar ? 'commit' : 'rollback'};`);
}
const json = <T = unknown>(s: string): T => JSON.parse(s) as T;
const uno = (sql: string) => psql(sql);

const PLUZ = 'pluz@hubcitas.test';
const CA = 'contratista.a@hubcitas.test';
const TA1 = 'tecnico.a1@hubcitas.test';

type Cita = { id: string; contractor: string; crew?: string; date?: string; dni: string; phone: string; status: string; history: unknown[]; chat: unknown[]; token: string; version: number };

describe.skipIf(!activo)('Base de datos (Supabase)', () => {
  beforeAll(() => {
    execFileSync('bash', ['tests/db/aplicar.sh', DB], { stdio: 'pipe' });
    const archivo = join(mkdtempSync(join(tmpdir(), 'semilla-')), 'seed.sql');
    execFileSync('npx', ['jiti', 'tools/generar-semilla.ts', '', archivo], { stdio: 'pipe' });
    execFileSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', DB, '-f', archivo], { stdio: 'pipe' });
  }, 180000);

  it('la máquina de estados de la base es la misma que la de la app', () => {
    const sql = uno("select desde || '→' || hacia from privado.transiciones order by 1").split('\n').sort();
    expect(sql).toEqual(TRANSICIONES.map(([a, b]) => a + '→' + b).sort());
  });

  it('la semilla carga las 34 citas con el DNI cifrado', () => {
    expect(uno('select count(*) from solicitudes where semilla')).toBe('34');
    expect(uno("select count(*) from personas where dni_cifrado is null or encode(dni_cifrado, 'escape') ~ '^[0-9]{8}$'")).toBe('0');
  });

  describe('público sin sesión (anon)', () => {
    it('no puede leer ninguna tabla', () => {
      for (const t of ['solicitudes', 'personas', 'direcciones', 'mensajes', 'perfiles', 'v_solicitudes_contratista'])
        expect(() => como('anon', `select count(*) from public.${t};`)).toThrow(/permission denied/);
    });
    it('no puede usar las funciones del personal ni las internas', () => {
      expect(() => como('anon', 'select public.obtener_tablero();')).toThrow(/permission denied/);
      expect(() => como('anon', "select public.revelar_dni('FT-2026-1041');")).toThrow(/permission denied/);
      expect(() => como('anon', "select privado.descifrar_dni(''::bytea);")).toThrow(/permission denied/);
    });
  });

  describe('contratista', () => {
    it('no puede leer el DNI, ni siquiera consultando la tabla directamente', () => {
      expect(() => como(CA, 'select dni_cifrado from public.personas;')).toThrow(/permission denied/);
      expect(como(CA, 'select count(*) from public.personas;')).toBe('0');
      expect(() => como(CA, "select public.revelar_dni('FT-2026-1041');")).toThrow(/Solo Pluz/);
      expect(() => como(CA, "select privado.descifrar_dni(''::bytea);")).toThrow(/permission denied/);
    });
    it('solo ve las solicitudes de su empresa', () => {
      expect(Number(como(CA, "select count(*) from public.solicitudes where contratista_id = 'A';"))).toBeGreaterThan(0);
      expect(como(CA, "select count(*) from public.solicitudes where contratista_id <> 'A';")).toBe('0');
      const t = json<{ citas: Cita[]; cambios: { contractor: string }[] }>(como(CA, 'select public.obtener_tablero();'));
      expect(t.citas.length).toBeGreaterThan(0);
      expect(t.citas.every((c) => c.contractor === 'A' && c.dni === '' && c.token === '' && c.chat.length === 0)).toBe(true);
      expect(t.citas.every((c) => /^9\*\* \*\*\* \d{3}$/.test(c.phone))).toBe(true);
      expect(t.cambios.every((c) => c.contractor === 'A')).toBe(true);
    });
    it('la vista del contratista no tiene columnas de DNI', () => {
      const cols = uno("select string_agg(column_name, ',') from information_schema.columns where table_name = 'v_solicitudes_contratista'");
      expect(cols).not.toMatch(/dni/);
    });
  });

  describe('técnico', () => {
    it('solo ve su cuadrilla y el día de hoy, con el celular para llamar', () => {
      const t = json<{ hoy: string; citas: Cita[] }>(como(TA1, 'select public.obtener_tablero();'));
      expect(t.citas.length).toBeGreaterThan(0);
      expect(t.citas.every((c) => c.contractor === 'A' && c.crew === '1' && c.date === t.hoy && c.dni === '')).toBe(true);
      expect(t.citas.every((c) => /^9\d{2} \d{3} \d{3}$/.test(c.phone))).toBe(true);
    });
  });

  describe('Pluz', () => {
    it('ve todo con el DNI enmascarado y al revelarlo queda registrado', () => {
      const t = json<{ citas: Cita[] }>(como(PLUZ, 'select public.obtener_tablero();'));
      expect(t.citas).toHaveLength(34);
      expect(t.citas.every((c) => /^\*{4}\d{4}$/.test(c.dni))).toBe(true);
      const id = t.citas[0].id;
      const salida = como(PLUZ, `select public.revelar_dni('${id}');\nselect count(*) from public.auditoria_dni where solicitud_id = '${id}';`).split('\n');
      expect(salida[0]).toMatch(/^\d{8}$/);
      expect(salida[0].slice(-4)).toBe(t.citas[0].dni.slice(-4));
      expect(salida[1]).toBe('1');
    });
  });

  describe('reglas de agenda en el servidor', () => {
    const insertar = (franja: string, extra = '') =>
      `insert into public.solicitudes (token, origen, estado, distrito, contratista_id, cuadrilla_id, fecha, franja, solicitada_en${extra ? ', ' + extra.split('=')[0] : ''})
       values (privado.token_nuevo(10), 'pluz', 'Confirmada', 'Ate', 'B', 'B3', privado.hoy_lima() + 1, '${franja}', privado.hoy_lima()${extra ? ', ' + extra.split('=')[1] : ''});`;
    const lunes = () => uno("select extract(isodow from privado.hoy_lima() + 1) between 1 and 6");

    it('rechaza cambios de estado que no existen', () => {
      const id = uno("select id from solicitudes where estado = 'Cancelada' limit 1");
      expect(() => uno(`update solicitudes set estado = 'Realizada' where id = '${id}'`)).toThrow(/No se puede pasar de «Cancelada» a «Realizada»/);
      const id2 = uno("select id from solicitudes where estado = 'Realizada' limit 1");
      expect(() => uno(`update solicitudes set estado = 'Pendiente de contacto' where id = '${id2}'`)).toThrow(/No se puede pasar/);
    });

    it('máximo 2 visitas por cuadrilla y franja', () => {
      if (lunes() !== 't') return;
      expect(() => uno(`begin; ${insertar('08:00–10:00')} ${insertar('08:00–10:00')} ${insertar('08:00–10:00')} rollback;`)).toThrow(/ya tiene 2 visitas/);
    });

    it('máximo 5 visitas por cuadrilla y día', () => {
      if (lunes() !== 't') return;
      const ya = Number(uno("select count(*) from solicitudes where cuadrilla_id = 'B3' and fecha = privado.hoy_lima() + 1 and privado.estado_en_ruta(estado)"));
      const franjas = uno('select array_to_string(privado.franjas(privado.hoy_lima() + 1), \',\')').split(',');
      const sql = Array.from({ length: 6 - ya }, (_, i) => insertar(franjas[i % franjas.length])).join('\n');
      expect(() => uno(`begin; ${sql} rollback;`)).toThrow(/(ya tiene 5 visitas ese día|ya tiene 2 visitas)/);
    });

    it('plazo: sin fechas pasadas, ni el mismo día de la solicitud, ni después del día 4', () => {
      const base = `insert into public.solicitudes (token, origen, estado, distrito, contratista_id, fecha, franja, solicitada_en) values (privado.token_nuevo(10), 'pluz', 'Confirmada', 'Ate', 'B', `;
      expect(() => uno(base + "privado.hoy_lima() - 1, '08:00–10:00', privado.hoy_lima() - 2);")).toThrow(/fecha pasada/);
      expect(() => uno(base + "privado.hoy_lima(), '08:00–10:00', privado.hoy_lima());")).toThrow(/Fuera del plazo: sería el día 0/);
      expect(() => uno(base + "privado.hoy_lima() + 6, '08:00–10:00', privado.hoy_lima());")).toThrow(/(Fuera del plazo|no existe ese día)/);
    });

    it('el día 4 solo si ya hay una ruta ese día', () => {
      const vacio = uno(`select d from generate_series(privado.hoy_lima() + 4, privado.hoy_lima() + 4, interval '1 day') d
        where extract(isodow from d) between 1 and 6`);
      if (!vacio) return;
      expect(() => uno(`insert into public.solicitudes (token, origen, estado, distrito, contratista_id, cuadrilla_id, fecha, franja, solicitada_en)
        values (privado.token_nuevo(10), 'pluz', 'Confirmada', 'Ate', 'B', 'B3', privado.hoy_lima() + 4, '08:00–10:00', privado.hoy_lima());`)).toThrow(/día 4/);
    });
  });

  describe('guardar_cambios: cada rol solo toca lo suyo', () => {
    const cita = (sql: string) => uno(`select id || '|' || version from solicitudes where ${sql} order by id limit 1`).split('|');
    const guardar = (quien: string, id: string, version: string | number, campos: object) =>
      como(quien, `select public.guardar_cambios('${JSON.stringify({ citas: [{ id, version: Number(version), campos }] })}'::jsonb);`);

    it('el contratista no puede cambiar campos de Pluz ni cerrar visitas', () => {
      const [id, v] = cita("contratista_id = 'A' and estado = 'Confirmada'");
      expect(() => guardar(CA, id, v, { comment: 'x' })).toThrow(/no puede cambiar el dato «comment»/);
      expect(() => guardar(CA, id, v, { status: 'Cancelada' })).toThrow(/no puede pasar la cita a «Cancelada»/);
      expect(guardar(CA, id, v, { needsConfirm: true })).toContain('"ok": true');
    });
    it('el contratista no puede tocar solicitudes de la otra empresa', () => {
      const [id, v] = cita("contratista_id = 'B' and estado = 'Confirmada'");
      expect(() => guardar(CA, id, v, { needsConfirm: true })).toThrow(/No tienes permiso/);
    });
    it('rechaza una versión vieja (dos personas editando a la vez)', () => {
      const [id, v] = cita("estado = 'Confirmada'");
      expect(() => guardar(PLUZ, id, Number(v) - 1, { needsConfirm: true })).toThrow(/Otra persona actualizó esta cita/);
    });
    it('el técnico solo cambia el estado de visitas de hoy de su cuadrilla', () => {
      const [id, v] = cita("cuadrilla_id = 'A2' and fecha = privado.hoy_lima() and estado in ('Confirmada', 'Recordada')");
      expect(() => guardar(TA1, id, v, { status: 'En camino' })).toThrow(/No tienes permiso/);
    });
    it('los registros no pueden apuntar a solicitudes ajenas', () => {
      const ajena = cita("contratista_id = 'B'")[0];
      expect(() => como(CA, `select public.guardar_cambios('${JSON.stringify({ eventos: [{ id: ajena, kind: 'nota', text: 'x', actor: 'A' }] })}'::jsonb);`)).toThrow(/otra solicitud/);
    });
  });

  describe('cliente con enlace (sin cuenta)', () => {
    const token = () => uno("select token from solicitudes where estado = 'Franja ofrecida' and datos_borrados_en is null order by id limit 1");

    it('ve solo su cita, sin historial interno ni DNI', () => {
      const r = json<{ cita: Cita; ocupacion: Record<string, unknown>[] }>(como('anon', `select public.cliente_obtener('${token()}');`));
      expect(r.cita.history).toEqual([]);
      expect(r.cita.dni).toBe('');
      expect(r.ocupacion.every((o) => Object.keys(o).sort().join() === 'crew,date,node,slot,status')).toBe(true);
    });

    it('un enlace falso responde sin datos y tras 10 intentos bloquea la IP', () => {
      const claims = (ip: string) => `set local request.headers = '{"x-forwarded-for":"${ip}"}';`;
      const intento = (t: string) => json<{ error?: string }>(como('anon', `${claims('203.0.113.9')}\nselect public.cliente_obtener('${t}');`, { guardar: true }));
      for (let i = 0; i < 10; i++) expect(intento('Falso' + i + 'xyz').error).toBe('enlace_no_valido');
      expect(intento(token()).error).toBe('demasiados_intentos');
      expect(json<{ error?: string }>(como('anon', `${claims('203.0.113.10')}\nselect public.cliente_obtener('${token()}');`)).error).toBeUndefined();
    });

    it('no puede marcar la visita como realizada', () => {
      const t = token();
      const [id, v] = uno(`select id || '|' || version from solicitudes where token = '${t}'`).split('|');
      const p = (campos: object) => `select public.cliente_guardar('${t}', '${JSON.stringify({ citas: [{ id, version: Number(v), campos }] })}'::jsonb);`;
      expect(() => como('anon', p({ status: 'Realizada' }))).toThrow(/no puede pasar la cita a «Realizada»/);
      expect(() => como('anon', p({ comment: 'x' }))).toThrow(/no puede cambiar el dato/);
      expect(() => como('anon', p({ arrived: true }))).toThrow(/no permitido/);
    });

    it('«Borrar mis datos» cancela la visita, avisa al contratista y elimina los datos personales', () => {
      const t = token();
      const id = uno(`select id from solicitudes where token = '${t}'`);
      expect(como('anon', `select public.borrar_mis_datos('${t}');`, { guardar: true })).toContain('"ok": true');
      expect(uno(`select estado || '|' || (persona_id is null) || '|' || (datos_borrados_en is not null) from solicitudes where id = '${id}'`)).toBe('Cancelada|true|true');
      expect(uno(`select coalesce(texto, '') || coalesce(lat::text, '') from direcciones where solicitud_id = '${id}'`)).toBe('');
      expect(uno(`select count(*) from mensajes where solicitud_id = '${id}'`)).toBe('0');
      expect(uno(`select count(*) from cambios where solicitud_id = '${id}' and tipo = 'cancelacion'`)).toBe('1');
      expect(json<{ error?: string }>(como('anon', `select public.cliente_obtener('${t}');`)).error).toBe('enlace_no_valido');
    });

    it('el borrado automático elimina los datos vencidos (7 días)', () => {
      const n = uno(`begin; select set_config('hub.sin_validar', 'on', true);
        update solicitudes set fecha = privado.hoy_lima() - 8 where id = (select id from solicitudes where estado = 'Realizada' and datos_borrados_en is null order by id limit 1);
        select privado.borrar_datos_vencidos(7); rollback;`).split('\n').pop();
      expect(Number(n)).toBeGreaterThanOrEqual(1);
    });
  });
});
