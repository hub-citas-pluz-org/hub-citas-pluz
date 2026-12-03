/* Capa de datos en modo memoria: permisos por rol, datos ocultos, reglas del servidor,
 * versión (dos personas a la vez), solicitudes nuevas y sincronización entre pestañas. */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadNew } from './helpers/legacy';
import { crearAdaptadorMemoria, type BaseMemoria } from '../../src/lib/api/memoria';
import { crearDb } from '../../src/lib/api/servidor-memoria';
import { cargarInicial, conectar } from '../../src/lib/api/conectar';
import { ErrorDatos, type DataAdapter } from '../../src/lib/api/types';
import { createStore } from '../../src/lib/rules/store';

const PASS = 'Prueba2026!';
let N: ReturnType<typeof loadNew>;
let base: BaseMemoria;
let canal = 0;

beforeAll(() => {
  N = loadNew();
  base = {
    hoy: N.data.today,
    semilla: () => { const s = createStore(N.data, N.routing).state; return crearDb(s.appts, s.changes, s.seq, s.lastSeen); }
  };
});

/* Cada "navegador" comparte un canal: dos adaptadores con el mismo canal son dos pestañas. */
const nuevoCanal = () => 'prueba-' + ++canal;
const pestaña = (c: string) => crearAdaptadorMemoria(async () => base, { canal: c });
async function ingresar(api: DataAdapter, user: string) { await api.iniciarSesion(user, PASS); return api; }
async function tienda(api: DataAdapter, errores: string[] = [], token?: string) {
  const store = createStore(N.data, N.routing, { initial: await cargarInicial(api, token) });
  const conexion = conectar(store, api, { token, alError: (m) => errores.push(m) });
  return { store, conexion, errores };
}
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));
const esperar = (cond: () => boolean, ms = 2000) => new Promise<number>((ok, mal) => {
  const t0 = Date.now();
  const id = setInterval(() => { if (cond()) { clearInterval(id); ok(Date.now() - t0); } else if (Date.now() - t0 > ms) { clearInterval(id); mal(new Error('tiempo agotado')); } }, 20);
});

describe('qué ve cada rol', () => {
  it('Pluz ve las 34 solicitudes con el DNI enmascarado y el celular parcial', async () => {
    const t = await (await ingresar(pestaña(nuevoCanal()), 'pluz@hubcitas.test')).tablero();
    expect(t.citas).toHaveLength(34);
    expect(t.citas.every((c) => /^\*{4}\d{4}$/.test(c.dni))).toBe(true);
    expect(t.citas.every((c) => /^9\*\* \*\*\* \d{3}$/.test(c.phone))).toBe(true);
  });

  it('el contratista solo ve su empresa, sin DNI, sin enlace y sin conversación', async () => {
    const t = await (await ingresar(pestaña(nuevoCanal()), 'contratista.a@hubcitas.test')).tablero();
    expect(t.citas.length).toBeGreaterThan(0);
    expect(t.citas.every((c) => c.contractor === 'A' && c.dni === '' && c.token === '' && c.chat.length === 0)).toBe(true);
    expect(t.cambios.every((c) => c.contractor === 'A')).toBe(true);
    expect(JSON.stringify(t)).not.toMatch(/\b\d{8}\b/);
  });

  it('el técnico solo ve su cuadrilla hoy, con el celular completo para llamar', async () => {
    const t = await (await ingresar(pestaña(nuevoCanal()), 'tecnico.a1@hubcitas.test')).tablero();
    expect(t.citas.length).toBeGreaterThan(0);
    expect(t.citas.every((c) => c.contractor === 'A' && c.crew === '1' && c.date === t.hoy && c.dni === '')).toBe(true);
    expect(t.citas.every((c) => /^9\d{2} \d{3} \d{3}$/.test(c.phone))).toBe(true);
  });

  it('solo Pluz puede revelar el DNI', async () => {
    const c = nuevoCanal();
    const pluz = await ingresar(pestaña(c), 'pluz@hubcitas.test');
    const id = (await pluz.tablero()).citas[0].id;
    expect(await pluz.revelarDni(id)).toMatch(/^\d{8}$/);
    const contra = await ingresar(pestaña(c), 'contratista.a@hubcitas.test');
    await expect(contra.revelarDni(id)).rejects.toThrow(/Solo Pluz/);
  });

  it('usuario o contraseña incorrectos', async () => {
    await expect(pestaña(nuevoCanal()).iniciarSesion('pluz@hubcitas.test', 'otra')).rejects.toThrow(/incorrectos/);
  });
});

describe('reglas en el servidor', () => {
  it('rechaza estados imposibles, campos de otro rol y solicitudes ajenas', async () => {
    const c = nuevoCanal();
    const pluz = await ingresar(pestaña(c), 'pluz@hubcitas.test');
    const t = await pluz.tablero();
    const cancelada = t.citas.find((x) => x.status === 'Cancelada')!;
    const vacio = { eventos: [], mensajes: [], cambios: [], nuevas: [] };
    await expect(pluz.guardar({ ...vacio, citas: [{ id: cancelada.id, version: cancelada.version, campos: { status: 'Realizada' } }] }))
      .rejects.toThrow(/No se puede pasar de «Cancelada» a «Realizada»/);

    const contra = await ingresar(pestaña(c), 'contratista.a@hubcitas.test');
    const propia = (await contra.tablero()).citas.find((x) => x.status === 'Confirmada')!;
    await expect(contra.guardar({ ...vacio, citas: [{ id: propia.id, version: propia.version, campos: { comment: 'x' } }] })).rejects.toThrow(/no puede cambiar el dato «comment»/);
    await expect(contra.guardar({ ...vacio, citas: [{ id: propia.id, version: propia.version, campos: { status: 'Cancelada' } }] })).rejects.toThrow(/no puede pasar la cita a «Cancelada»/);
    const ajena = t.citas.find((x) => x.contractor === 'B')!;
    await expect(contra.guardar({ ...vacio, citas: [{ id: ajena.id, version: ajena.version, campos: { needsConfirm: true } }] })).rejects.toThrow(/No tienes permiso/);
  });

  it('capacidad: máximo 2 visitas por cuadrilla y franja', async () => {
    const pluz = await ingresar(pestaña(nuevoCanal()), 'pluz@hubcitas.test');
    const t = await pluz.tablero();
    const llena = t.citas.find((a) => a.crew && a.date && t.citas.filter((b) => b.contractor === a.contractor && b.crew === a.crew && b.date === a.date && b.slot === a.slot && ['Confirmada', 'Recordada', 'Reprogramada', 'En camino', 'Realizada', 'Cliente ausente', 'Franja ofrecida'].includes(b.status)).length >= 2)!;
    const otra = t.citas.find((b) => b.contractor === llena.contractor && b.id !== llena.id && b.status === 'Confirmada' && b.date === llena.date && b.slot !== llena.slot)!;
    if (!otra) return;
    await expect(pluz.guardar({ citas: [{ id: otra.id, version: otra.version, campos: { crew: llena.crew, slot: llena.slot } }], eventos: [], mensajes: [], cambios: [], nuevas: [] }))
      .rejects.toThrow(/ya tiene 2 visitas/);
  });
});

describe('acciones conectadas al servidor', () => {
  it('un cambio en una pestaña aparece en otra en menos de 2 segundos', async () => {
    const c = nuevoCanal();
    const p1 = await tienda(await ingresar(pestaña(c), 'pluz@hubcitas.test'));
    const p2 = await tienda(await ingresar(pestaña(c), 'contratista.a@hubcitas.test'));
    const a = p1.store.state.appts.find((x) => x.status === 'Confirmada' && x.contractor === 'A')!;
    p1.store.actions.reminder(a.id);
    const ms = await esperar(() => p2.store.find(a.id)?.status === 'Recordada');
    expect(ms).toBeLessThan(2000);
    expect(p1.errores).toEqual([]);
    expect(p2.store.find(a.id).history.at(-1)!.text).toBe('Recordatorio de visita enviado');
    p1.conexion.cerrar(); p2.conexion.cerrar();
  });

  it('si dos personas cambian la misma cita a la vez, la segunda recibe un aviso y se recarga', async () => {
    const c = nuevoCanal();
    const p1 = await tienda(await ingresar(pestaña(c), 'pluz@hubcitas.test'));
    const p2 = await tienda(await ingresar(pestaña(c), 'pluz@hubcitas.test'));
    p2.conexion.cerrar(); // sin tiempo real: queda con la versión vieja
    const a = p1.store.state.appts.find((x) => x.status === 'Confirmada')!;
    p1.store.actions.reminder(a.id);
    await p1.conexion.pendientes();
    await pausa(100); // el aviso entre pestañas llega al instante, pero no en el mismo ciclo
    p2.store.actions.pluzCancel(a.id);
    await p2.conexion.pendientes();
    expect(p2.errores[0]).toMatch(/Otra persona actualizó esta cita/);
    p1.conexion.cerrar();
  });

  it('una acción rechazada por el servidor se deshace en pantalla', async () => {
    const c = nuevoCanal();
    const t = await tienda(await ingresar(pestaña(c), 'tecnico.a1@hubcitas.test'));
    const a = t.store.state.appts.find((x) => ['Confirmada', 'Recordada'].includes(x.status))!;
    // Un técnico no puede cancelar: el servidor lo rechaza y se recarga el estado real.
    t.store.actions.pluzCancel(a.id);
    expect(t.store.find(a.id).status).toBe('Cancelada');
    await t.conexion.pendientes();
    await esperar(() => t.store.find(a.id).status !== 'Cancelada');
    expect(t.errores[0]).toMatch(/no puede pasar la cita a «Cancelada»/);
    t.conexion.cerrar();
  });

  it('el agendamiento rápido recibe el número y el enlace definitivos del servidor', async () => {
    const c = nuevoCanal();
    const t = await tienda(await ingresar(pestaña(c), 'pluz@hubcitas.test'));
    const node = t.store.state.appts[0].node;
    const o = t.store.quickOptions({ node }, null)[0];
    const a = t.store.actions.createQuick({ name: 'Cliente Nuevo', phone: '987 654 321', dni: '12345678', zone: 'Ate', address: 'Av. Prueba 123', node, pt: [-12.04, -76.94] }, o, 'confirmar');
    const provisional = a.id;
    await t.conexion.pendientes();
    const servidor = await ingresar(pestaña(c), 'pluz@hubcitas.test');
    const nueva = (await servidor.tablero()).citas.find((x) => x.name === 'Cliente Nuevo')!;
    expect(nueva.status).toBe('Confirmada');
    expect(t.store.find(nueva.id)).toBeTruthy();
    expect(t.store.find(nueva.id).token).toBe(nueva.token);
    expect(nueva.chat.some((m) => m.text.includes(nueva.id))).toBe(true);
    expect(nueva.id === provisional || !nueva.chat.some((m) => m.text.includes(provisional))).toBe(true);
    expect(await servidor.revelarDni(nueva.id)).toBe('12345678');
    t.conexion.cerrar();
  });
});

describe('cliente con enlace', () => {
  it('ve su cita sin historial interno y confirma desde su enlace', async () => {
    const c = nuevoCanal();
    const pluz = await tienda(await ingresar(pestaña(c), 'pluz@hubcitas.test'));
    const ofrecida = pluz.store.state.appts.find((x) => x.status === 'Franja ofrecida')!;
    const api = pestaña(c);
    const v = await api.cliente.obtener(ofrecida.token);
    expect(v.cita.history).toEqual([]);
    expect(v.cita.dni).toBe('');
    const cli = await tienda(api, [], ofrecida.token);
    cli.store.actions.confirm(ofrecida.id, 'link único');
    await cli.conexion.pendientes();
    expect(cli.errores).toEqual([]);
    await esperar(() => pluz.store.find(ofrecida.id).status === 'Confirmada');
    pluz.conexion.cerrar(); cli.conexion.cerrar();
  });

  it('enlaces falsos: tras 10 intentos se bloquea', async () => {
    const api = pestaña(nuevoCanal());
    for (let i = 0; i < 10; i++) await expect(api.cliente.obtener('Falso' + i + 'xyz')).rejects.toThrow(/Enlace no válido/);
    await expect(api.cliente.obtener('c8Kx2Q')).rejects.toThrow(/Demasiados intentos/);
  });

  it('«Borrar mis datos» cancela y elimina los datos personales', async () => {
    const c = nuevoCanal();
    const pluz = await ingresar(pestaña(c), 'pluz@hubcitas.test');
    const a = (await pluz.tablero()).citas.find((x) => x.status === 'Confirmada')!;
    await pestaña(c).cliente.borrarDatos(a.token);
    await pausa(100);
    const despues = (await pluz.tablero()).citas.find((x) => x.id === a.id)!;
    expect(despues.status).toBe('Cancelada');
    expect(despues.name).toBe('Datos borrados');
    expect(despues.chat).toEqual([]);
    await expect(pluz.revelarDni(a.id)).rejects.toBeInstanceOf(ErrorDatos);
    await expect(pestaña(c).cliente.obtener(a.token)).rejects.toThrow(/Enlace no válido/);
  });
});
