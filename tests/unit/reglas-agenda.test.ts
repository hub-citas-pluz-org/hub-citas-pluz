/* Reglas de negocio que DEBEN conservarse (PROMPT.md, sección 2), probadas directamente. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { slotsFor, workingToday } from '../../src/lib/data/calendar';
import { CREW_DAY_CAPACITY, CREW_SLOT_CAPACITY } from '../../src/lib/data/constants';
import { loadNew } from './helpers/legacy';

let N: ReturnType<typeof loadNew>;
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-02T15:00:00Z')); // miércoles en Lima
  N = loadNew();
});
afterAll(() => vi.useRealTimers());

describe('Franjas horarias', () => {
  it('lunes a viernes 08:00–18:00 en bloques de 2 h', () => {
    expect(slotsFor('2026-12-02')).toEqual(['08:00–10:00', '10:00–12:00', '12:00–14:00', '14:00–16:00', '16:00–18:00']);
  });
  it('sábado 08:00–14:00', () => {
    expect(slotsFor('2026-12-05')).toEqual(['08:00–10:00', '10:00–12:00', '12:00–14:00']);
  });
  it('domingo sin visitas', () => {
    expect(slotsFor('2026-12-06')).toEqual([]);
  });
  it('si hoy es domingo en Lima, se trabaja con el lunes', () => {
    expect(workingToday(new Date('2026-12-06T18:00:00Z'))).toBe('2026-12-07');
    // 23:30 del sábado en Lima sigue siendo sábado aunque en UTC ya sea domingo.
    expect(workingToday(new Date('2026-12-06T04:30:00Z'))).toBe('2026-12-05');
  });
});

describe('Plazo de visita', () => {
  it('solo ofrece los días 1 a 3, y el día 4 aparte', () => {
    const a = N.store.find('FT-2026-1041');
    const days = N.store.allowedDates(a, true);
    expect(days.every((d) => d.n >= 1 && d.n <= 4)).toBe(true);
    expect(days.filter((d) => d.dayFour).every((d) => d.n === 4)).toBe(true);
    expect(N.store.allowedDates(a, false).some((d) => d.n === 4)).toBe(false);
  });

  it('el día 4 nunca se acepta si la cuadrilla no tiene ruta ese día', () => {
    const a = N.store.find('FT-2026-1048'); // cliente ausente
    for (const d of N.store.availability(a, true).filter((x) => x.dayFour)) {
      for (const s of d.slots) {
        if (s.ok) {
          expect(N.store.crewStops(a.contractor, s.crew!, d.date, a.id).length).toBeGreaterThan(0);
          expect(s.detour!).toBeLessThanOrEqual(25);
        }
      }
    }
  });
});

describe('Capacidad y asignación por zona', () => {
  it(`nunca más de ${CREW_SLOT_CAPACITY} visitas por cuadrilla y franja ni ${CREW_DAY_CAPACITY} por día`, () => {
    const st = N.store.state;
    const days = [...new Set(st.appts.map((a) => a.date).filter(Boolean))] as string[];
    for (const k of ['A', 'B'] as const) for (const c of ['1', '2', '3']) for (const d of days) {
      const stops = N.store.crewStops(k, c, d);
      expect(stops.length).toBeLessThanOrEqual(CREW_DAY_CAPACITY);
      for (const s of slotsFor(d)) expect(stops.filter((x) => x.slot === s).length).toBeLessThanOrEqual(CREW_SLOT_CAPACITY);
    }
  });

  it('el apoyo solo viene de una cuadrilla con zona a 5 km o menos y desvío de 20 min o menos', () => {
    for (const a of N.store.state.appts.filter((x) => x.assign?.mode === 'apoyo')) {
      const plan = N.store.crewPlan(a);
      const helper = plan.find((p) => p.crew === a.crew)!;
      expect(helper.km).toBeLessThanOrEqual(5);
      expect(a.assign!.detour!).toBeLessThanOrEqual(20);
    }
  });

  it('los textos usan "más cercana" y no "vecina"', () => {
    const all = JSON.stringify(N.store.state.appts) + JSON.stringify(N.store.state.changes);
    expect(all.includes('vecina')).toBe(false);
  });
});
