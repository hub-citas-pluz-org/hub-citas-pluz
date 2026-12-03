/* Exportación a Excel (exceljs, se carga solo al exportar) y CSV. El DNI siempre sale
 * enmascarado; cada exportación queda registrada. */
import type { Backend } from '../../lib/backend';
import { download } from '../../lib/notifications/ics';
import type { Appt, FunnelEvent } from '../../lib/rules/types';
import { CONTRACTORS } from '../../lib/data/constants';
import { countBy, errorsByField, funnel, kpis, pct } from './metrics';

const mask = (dni: string) => (dni ? '****' + dni.slice(-4) : '');
const row = (a: Appt) => ({
  Solicitud: a.id, Cliente: a.name, DNI: mask(a.dni), Celular: a.phone, Distrito: a.zone, Direccion: a.address,
  Estado: a.status, Contratista: CONTRACTORS[a.contractor], Cuadrilla: a.crew ?? '', Solicitada: a.requested, Fecha: a.date ?? '', Franja: a.slot ?? '',
  Origen: a.origin ?? 'pluz', Campana: a.campaign ?? '', Recibe: a.receiver?.type ?? '', Verificada: a.verified ? 'Sí' : 'No',
  Motivo: a.failReason ?? (a.result === 'ausente' ? 'Cliente ausente' : ''), Comentario: a.comment
});

export async function exportExcel(appts: Appt[], events: FunnelEvent[], backend: Backend) {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Hub de citas'; wb.created = new Date();
  const head = (ws: import('exceljs').Worksheet) => { ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }; ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF162D59' } }; ws.views = [{ state: 'frozen', ySplit: 1 }]; };

  const k = kpis(appts), f = funnel(events);
  const r = wb.addWorksheet('Resumen');
  r.columns = [{ header: 'Indicador', key: 'k', width: 42 }, { header: 'Valor', key: 'v', width: 16 }];
  [
    ['Solicitudes', k.total], ['Presencia verificada con código', k.verified + ' (' + pct(k.verifiedRate) + ')'], ['Visitas fallidas', k.failed + ' (' + pct(k.failedRate) + ')'],
    ['Agendadas por el cliente (QR o enlace)', k.byClient + ' (' + pct(k.byClientRate) + ')'], ['Dentro del plazo de 3 días', k.inTime + ' (' + pct(k.inTimeRate) + ')'],
    ['Formularios iniciados', f.started], ['Formularios completados', f.done + ' (' + pct(f.rate) + ')'], ['Abandonos', f.abandoned]
  ].forEach(([kk, v]) => r.addRow({ k: kk, v }));
  r.addRow({}); r.addRow({ k: 'Errores por campo' }).font = { bold: true };
  errorsByField(events).forEach(([kk, v]) => r.addRow({ k: kk, v }));
  r.addRow({}); r.addRow({ k: 'Solicitudes por campaña' }).font = { bold: true };
  countBy(appts.filter((a) => a.origin && a.origin !== 'pluz'), (a) => a.campaign).forEach(([kk, v]) => r.addRow({ k: kk, v }));
  head(r);

  const c = wb.addWorksheet('Citas');
  const rows = appts.map(row);
  c.columns = Object.keys(rows[0] ?? row(appts[0])).map((h) => ({ header: h, key: h, width: Math.max(10, h.length + 4) }));
  rows.forEach((x) => c.addRow(x));
  c.autoFilter = { from: 'A1', to: { row: 1, column: c.columns.length } };
  head(c);

  const resp = wb.addWorksheet('Respuestas');
  resp.columns = ['Solicitud', 'Origen', 'Campana', 'Recibe', 'Recordatorios', 'Canales', 'Consentimiento'].map((h) => ({ header: h, key: h, width: 18 }));
  appts.filter((a) => a.origin === 'qr' || a.origin === 'link').forEach((a) => resp.addRow({
    Solicitud: a.id, Origen: a.origin, Campana: a.campaign, Recibe: a.receiver?.type, Recordatorios: a.consent?.reminders ? 'Sí' : 'No', Canales: (a.channels ?? []).join(', '), Consentimiento: a.consent?.version + ' · ' + (a.consent?.at ?? '')
  }));
  head(resp);

  const e = wb.addWorksheet('Eventos');
  e.columns = ['Fecha', 'Sesion', 'Origen', 'Campana', 'Paso', 'Tipo', 'Campo', 'Detalle'].map((h) => ({ header: h, key: h, width: 18 }));
  events.forEach((x) => e.addRow({ Fecha: x.at, Sesion: x.session.slice(0, 8), Origen: x.origin, Campana: x.campaign, Paso: x.step, Tipo: x.type, Campo: x.field ?? '', Detalle: x.detail ?? '' }));
  head(e);

  const buf = await wb.xlsx.writeBuffer();
  download('hub-citas-' + new Date().toISOString().slice(0, 10) + '.xlsx', buf, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  void backend.logExport('Excel · ' + appts.length + ' citas · ' + events.length + ' eventos').catch(() => {});
}

export function exportCsv(appts: Appt[], backend: Backend) {
  const rows = appts.map(row);
  const cols = Object.keys(rows[0] ?? {});
  const q = (v: unknown) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const csv = '﻿' + [cols.join(';'), ...rows.map((r) => cols.map((c) => q((r as Record<string, unknown>)[c])).join(';'))].join('\r\n');
  download('hub-citas-' + new Date().toISOString().slice(0, 10) + '.csv', csv, 'text/csv;charset=utf-8');
  void backend.logExport('CSV · ' + appts.length + ' citas').catch(() => {});
}
