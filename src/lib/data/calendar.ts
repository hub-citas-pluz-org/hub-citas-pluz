/* Fechas, días hábiles y franjas horarias. Zona horaria: America/Lima.
 * Traducción de js/data.js sin cambios de lógica. Las fechas son textos AAAA-MM-DD. */

export const SLOTS = ['08:00–10:00', '10:00–12:00', '12:00–14:00', '14:00–16:00', '16:00–18:00'] as const;
export type Slot = string;

export function addDays(date: string, n: number): string {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const dow = (date: string): number => new Date(date + 'T12:00:00Z').getUTCDay();
export const diffDays = (a: string, b: string): number =>
  Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);

export function nextWorkday(date: string, n: number): string {
  let d = date;
  let c = 0;
  while (c < n) { d = addDays(d, 1); if (dow(d) !== 0) c++; }
  return d;
}

/* Lunes a viernes 08:00–18:00, sábado 08:00–14:00, domingo sin visitas. */
export function slotsFor(date: string): string[] {
  const w = dow(date);
  if (w === 0) return [];
  if (w === 6) return SLOTS.slice(0, 3);
  return SLOTS.slice();
}

export function slotWindow(slot: string): [number, number] {
  const toMin = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const [a, b] = slot.split('–');
  return [toMin(a), toMin(b)];
}

/* Fecha de hoy en Lima. */
export function limaDate(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/* Día de trabajo del sistema: hoy en Lima (si es domingo, el lunes siguiente). */
export function workingToday(now: Date): string {
  let today = limaDate(now);
  if (dow(today) === 0) today = addDays(today, 1);
  return today;
}
