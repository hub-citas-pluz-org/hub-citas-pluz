/* Formatos de fecha y texto en español (Perú). */
import { diffDays } from '../data/calendar';

const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-PE', Object.assign({ timeZone: 'UTC' }, o)).format(new Date(d + 'T12:00:00Z'));
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const dateLong = (d: string | null) => (d ? fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }) : 'Sin fecha');
export const dateShort = (d: string | null) => (d ? fmt(d, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '') : 'Sin fecha');
export function dayLabel(d: string | null, today: string): string {
  if (!d) return 'Sin fecha';
  const n = diffDays(today, d);
  if (n === 0) return 'Hoy · ' + dateShort(d);
  if (n === 1) return 'Mañana · ' + dateShort(d);
  if (n === -1) return 'Ayer · ' + dateShort(d);
  return cap(dateShort(d));
}
export const stamp = (iso: string) => new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso)).replace(/\./g, '');
export const initials = (n: string) => n.split(' ').map((x) => x[0]).slice(0, 2).join('');
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const metersText = (m: number) => (m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m / 10) * 10 + ' m');
