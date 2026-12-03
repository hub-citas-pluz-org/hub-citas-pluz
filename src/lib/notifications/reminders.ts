/* Recordatorios automáticos. Se calculan en el navegador de Pluz (y en el del cliente con la
 * página abierta): 24 h antes, 2 h antes y "técnico en camino". Cada envío queda marcado en
 * `a.reminders` para no repetirse. Si hay Supabase con la función enviar-push, se envía además
 * una notificación al celular del cliente. */
import { slotWindow } from '../data/calendar';
import type { Backend } from '../backend';
import type { HubStore } from '../rules/store';
import type { Appt } from '../rules/types';

export type ReminderKind = '24h' | '2h';
const ACTIVE = ['Confirmada', 'Reprogramada', 'Recordada'];

/* Minutos que faltan para el inicio de la franja (hora de Lima, UTC−5). */
export function minutesUntil(a: Appt, now = new Date()): number | null {
  if (!a.date || !a.slot) return null;
  const start = new Date(a.date + 'T00:00:00-05:00').getTime() + slotWindow(a.slot)[0] * 60_000;
  return Math.round((start - now.getTime()) / 60_000);
}

/* Qué recordatorio toca ahora, si alguno. */
export function dueReminder(a: Appt, now = new Date()): ReminderKind | null {
  if (!ACTIVE.includes(a.status) || a.consent?.reminders === false || a.flags?.datosBorrados) return null;
  const m = minutesUntil(a, now);
  if (m == null || m < 0) return null;
  if (m <= 150 && !a.reminders?.['2h']) return '2h';
  if (m <= 24 * 60 && !a.reminders?.['24h'] && !a.reminders?.['2h']) return '24h';
  return null;
}

export function runReminders(store: HubStore, backend: Backend, now = new Date()): number {
  let n = 0;
  for (const a of store.state.appts) {
    const k = dueReminder(a, now);
    if (!k) continue;
    a.reminders = { ...a.reminders, [k]: now.toISOString() };
    const text = k === '24h' ? store.MSG.recordatorio(a) : `En unas 2 horas llega el técnico de Pluz (${a.slot}). Recuerda tener a la mano tu código de visita.`;
    store.chat(a, 'pluz', text);
    store.log(a, 'recordatorio', 'Recordatorio automático ' + (k === '24h' ? '24 h' : '2 h') + ' antes', 'Sistema', null);
    if (a.status !== 'Recordada') a.status = 'Recordada';
    if (a.channels?.includes('push')) void backend.sendPush(a.token, 'Tu visita técnica', text);
    n++;
  }
  if (n) store.emit();
  return n;
}

/* Notificación local del navegador (cuando el cliente tiene su página abierta). */
export function localNotify(title: string, body: string) {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    void navigator.serviceWorker?.getRegistration().then((r) => { if (r) void r.showNotification(title, { body, icon: "icon-192.png" }); else new Notification(title, { body }); });
  } catch { /* sin notificaciones */ }
}
