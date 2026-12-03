/* Archivo de calendario (.ics) con dos alarmas: 24 horas y 2 horas antes de la visita.
 * Funciona en Google Calendar, Outlook y el calendario del celular, sin permisos especiales. */
import { slotWindow } from '../data/calendar';
import type { Appt } from '../rules/types';

const pad = (n: number) => String(n).padStart(2, '0');
/* Lima es UTC−5 todo el año (sin horario de verano). */
function utc(date: string, minutes: number) {
  const d = new Date(date + 'T00:00:00-05:00');
  d.setUTCMinutes(d.getUTCMinutes() + minutes);
  return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + '00Z';
}
const escIcs = (s: string) => s.replace(/[\\;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");

export function icsFor(a: Appt, link: string): string {
  if (!a.date || !a.slot) throw new Error('La cita aún no tiene fecha.');
  const [s, e] = slotWindow(a.slot);
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Agentica//Hub de citas//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    'UID:' + a.id + '@hubcitas',
    'DTSTAMP:' + now,
    'DTSTART:' + utc(a.date, s),
    'DTEND:' + utc(a.date, e),
    'SUMMARY:' + escIcs('Visita técnica ' + a.id),
    'LOCATION:' + escIcs(a.address + ', ' + a.zone),
    'DESCRIPTION:' + escIcs('Debe haber una persona mayor de edad en el predio.' + (a.visitCode ? ' Código de visita: ' + a.visitCode + '.' : '') + ' Gestiona tu cita: ' + link),
    'BEGIN:VALARM', 'TRIGGER:-PT24H', 'ACTION:DISPLAY', 'DESCRIPTION:' + escIcs('Mañana es tu visita técnica (' + a.slot + ')'), 'END:VALARM',
    'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:' + escIcs('En 2 horas llega el técnico (' + a.slot + ')'), 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'
  ].join('\r\n');
}

export function download(name: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const el = document.createElement('a');
  el.href = url; el.download = name;
  document.body.appendChild(el); el.click(); el.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const downloadIcs = (a: Appt, link: string) => download('visita-' + a.id + '.ics', icsFor(a, link), 'text/calendar;charset=utf-8');
