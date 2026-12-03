/* Paridad de las reglas de agenda (js/store.js): asignación por zona, capacidad, día 4,
 * disponibilidad y acciones. Se compara en varias fechas (día hábil, sábado y domingo). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LINK_BASE, loadLegacy, loadNew, norm, plain } from './helpers/legacy';
import { CREWS } from '../../src/lib/data/constants';

const FECHAS = [
  ['miércoles', '2026-12-02T15:00:00Z'],
  ['viernes', '2026-12-04T13:00:00Z'],
  ['sábado', '2026-12-05T14:00:00Z'],
  ['domingo (pasa al lunes)', '2026-12-06T16:00:00Z']
] as const;

afterEach(() => vi.useRealTimers());

function setup(iso: string) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(iso));
  const L = loadLegacy();
  const N = loadNew();
  return { L, N };
}

const snapshot = (st: { appts: unknown; changes: unknown; seq: unknown; lastSeen: unknown }) => ({ appts: st.appts, changes: st.changes, seq: st.seq, lastSeen: st.lastSeen });

describe.each(FECHAS)('Reglas de agenda · %s', (_label, iso) => {
  it('carga las 34 citas y asigna las mismas cuadrillas por zona', () => {
    const { L, N } = setup(iso);
    expect(N.store.state.appts).toHaveLength(34);
    // Los enlaces dependen del sitio; se comparan aparte.
    expect(plain(snapshot(N.store.state))).toEqual(norm(snapshot(L.store)));
    expect(N.store.linkFor(N.store.find('FT-2026-1041'))).toBe(LINK_BASE + 'c8Kx2Q');
  });

  it('misma disponibilidad (días 1 a 4, franjas, cupos y motivos) para cada cita', () => {
    const { L, N } = setup(iso);
    for (const a of N.store.state.appts) {
      expect(plain(N.store.availability(a, true))).toEqual(norm(L.store.availability(L.store.find(a.id), true)));
    }
  }, 300000);

  it('mismas rutas por cuadrilla y día', () => {
    const { L, N } = setup(iso);
    const days = [...new Set(N.store.state.appts.map((a) => a.date).filter(Boolean))] as string[];
    for (const k of ['A', 'B'] as const) for (const c of CREWS) for (const d of days) {
      expect(plain(N.store.route(k, c, d))).toEqual(norm(L.store.route(k, c, d)));
    }
  }, 300000);

  it('agendamiento rápido: mismas opciones sugeridas', () => {
    const { L, N } = setup(iso);
    for (const z of ['Santa Anita', 'Ate', 'La Molina'] as const) {
      for (const entry of N.data.ADDRESS_BOOK[z]) {
        for (const c of [null, 'A', 'B'] as const) {
          expect(plain(N.store.quickOptions({ node: entry[3] }, c))).toEqual(norm(L.store.quickOptions({ node: entry[3] }, c)));
        }
      }
    }
  }, 300000);

  it('misma secuencia de acciones produce el mismo estado (incluidos los errores)', () => {
    const { L, N } = setup(iso);
    const run = (fn: () => unknown) => { try { fn(); return null; } catch (e) { return (e as Error).message; } };
    const steps: [string, (s: typeof N.store.actions | Legacy) => unknown][] = [
      ['confirmar 1041', (s) => s.confirm('FT-2026-1041')],
      ['contactar 1044', (s) => s.startContact('FT-2026-1044')],
      ['cambiar 1044', (s) => s.askChange('FT-2026-1044')],
      ['representante 1074', (s) => s.representative('FT-2026-1074', 'Rosa Huerta (hermana)')],
      ['recordatorio 1042', (s) => s.reminder('FT-2026-1042')],
      ['reenviar 1041', (s) => s.resend('FT-2026-1041')],
      ['validar dirección 1041', (s) => s.validateAddress('FT-2026-1041')],
      ['asignar manual 1049', (s) => s.assignCrew('FT-2026-1049', '3')],
      ['asignar auto 1049', (s) => s.assignCrew('FT-2026-1049', 'auto')],
      ['desasignar 1051', (s) => s.assignCrew('FT-2026-1051', '')],
      ['en camino 1042', (s) => s.onTheWay('FT-2026-1042')],
      ['llegó 1042', (s) => s.arrived('FT-2026-1042')],
      ['resultado 1042', (s) => s.saveResult('FT-2026-1042', 'presente', 'Medidor en el muro')],
      ['cancelar 1069', (s) => s.clientCancel('FT-2026-1069')],
      ['cancelar Pluz 1061', (s) => s.pluzCancel('FT-2026-1061')]
    ];
    for (const [, step] of steps) {
      expect(run(() => step(N.store.actions))).toEqual(run(() => step(L.store.actions)));
      expect(plain(snapshot(N.store.state))).toEqual(norm(snapshot(L.store)));
    }
    // Reprogramaciones: se prueban todas las franjas de los días permitidos (incluye el día 4).
    for (const id of ['FT-2026-1048', 'FT-2026-1046', 'FT-2026-1070', 'FT-2026-1043']) {
      const a = N.store.find(id);
      for (const d of N.store.allowedDates(a, true)) {
        for (const slot of ['08:00–10:00', '10:00–12:00', '12:00–14:00', '14:00–16:00', '16:00–18:00']) {
          expect(run(() => N.store.actions.pluzReschedule(id, d.date, slot))).toEqual(norm(run(() => L.store.actions.pluzReschedule(id, d.date, slot))));
          for (const crew of CREWS) {
            expect(run(() => N.store.actions.reprogramToCrew(id, d.date, slot, crew))).toEqual(norm(run(() => L.store.actions.reprogramToCrew(id, d.date, slot, crew))));
          }
          expect(run(() => N.store.actions.clientPick(id, d.date, slot))).toEqual(norm(run(() => L.store.actions.clientPick(id, d.date, slot))));
        }
      }
      expect(plain(snapshot(N.store.state))).toEqual(norm(snapshot(L.store)));
    }
    // Agendamiento rápido (el token es aleatorio: se iguala antes de comparar).
    const entry = N.data.ADDRESS_BOOK['Ate'][2];
    const opt = N.store.quickOptions({ node: entry[3] }, null)[0];
    if (opt) {
      const f = { name: 'Andrea Quispe', phone: '987 654 321', dni: '44556677', zone: 'Ate' as const, address: entry[0], node: entry[3], pt: [entry[1], entry[2]] as [number, number] };
      const na = N.store.actions.createQuick(f, opt, 'confirmar');
      const la = L.store.actions.createQuick(f, opt, 'confirmar');
      la.token = na.token;
      expect(plain(snapshot(N.store.state))).toEqual(norm(snapshot(L.store)));
    }
  }, 600000);
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Legacy = any;
