/* Cálculos de Reportes (embudo, errores, distribuciones y KPIs). Funciones puras: se prueban
 * en tests/unit/reportes.test.ts. */
import type { Appt, FunnelEvent } from '../../lib/rules/types';

export const FUNNEL_STEPS: [string, string][] = [
  ['inicio', 'Abrió el formulario'], ['name', 'Aceptó y empezó'], ['dni', 'Nombre'], ['phone', 'DNI'], ['otp', 'Celular'],
  ['address', 'Celular verificado'], ['slot', 'Dirección'], ['receiver', 'Horario'], ['summary', 'Resumen'], ['fin', 'Cita registrada']
];

export function funnel(events: FunnelEvent[], filter: { campaign?: string; origin?: string } = {}) {
  const ev = events.filter((e) => (!filter.campaign || e.campaign === filter.campaign) && (!filter.origin || e.origin === filter.origin));
  const bySession = new Map<string, Set<string>>();
  for (const e of ev) {
    const s = bySession.get(e.session) ?? new Set<string>();
    s.add(e.type === 'fin' ? 'fin' : e.step);
    bySession.set(e.session, s);
  }
  const sessions = [...bySession.values()];
  const steps = FUNNEL_STEPS.map(([k, label], i) => {
    // Un paso cuenta si la sesión llegó a él o a cualquiera posterior.
    const later = FUNNEL_STEPS.slice(i).map((x) => x[0]);
    const n = sessions.filter((s) => later.some((k2) => s.has(k2)) || (k === 'summary' && s.has('channels'))).length;
    return { key: k, label, n };
  });
  const started = steps[0].n || 0;
  const done = steps[steps.length - 1].n;
  return { steps, started, done, rate: started ? done / started : 0, abandoned: ev.filter((e) => e.type === 'abandono').length };
}

export function errorsByField(events: FunnelEvent[]) {
  const m = new Map<string, number>();
  events.filter((e) => e.type === 'error' && e.field).forEach((e) => m.set(e.field!, (m.get(e.field!) ?? 0) + 1));
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

export function countBy<T>(list: T[], key: (x: T) => string | undefined | null) {
  const m = new Map<string, number>();
  list.forEach((x) => { const k = key(x) || 'Sin dato'; m.set(k, (m.get(k) ?? 0) + 1); });
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

const DONE = ['Realizada'];
const FAILED = ['Cliente ausente', 'No realizada'];

export function kpis(appts: Appt[]) {
  const live = appts.filter((a) => !a.flags?.datosBorrados || a.status === 'Realizada');
  const done = live.filter((a) => DONE.includes(a.status));
  const verified = done.filter((a) => a.verified).length;
  const failed = live.filter((a) => FAILED.includes(a.status)).length;
  const closed = done.length + failed;
  const byClient = live.filter((a) => a.origin === 'qr' || a.origin === 'link').length;
  const withDate = live.filter((a) => a.date && a.status !== 'Cancelada');
  const inTime = withDate.filter((a) => (Date.parse(a.date!) - Date.parse(a.requested)) / 86_400_000 <= 3).length;
  return {
    verified, done: done.length, verifiedRate: done.length ? verified / done.length : 0,
    failed, failedRate: closed ? failed / closed : 0,
    byClient, byClientRate: live.length ? byClient / live.length : 0,
    inTime, inTimeRate: withDate.length ? inTime / withDate.length : 0,
    total: live.length
  };
}

export const pct = (x: number) => Math.round(x * 100) + '%';
