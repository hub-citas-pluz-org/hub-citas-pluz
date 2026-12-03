/* Genera supabase/seed.sql con las 34 citas inventadas, tal como las arma el sistema
 * (asignación por zona, historial y conversación), con fechas relativas al día indicado.
 *
 * Uso:  npx jiti tools/generar-semilla.ts [AAAA-MM-DD] [archivo]
 * Sin fecha usa el día de trabajo de hoy en Lima. Solo contiene datos ficticios. */
import { writeFileSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createGraph, type GeoData } from '../src/lib/data/graph';
import { createDomainData } from '../src/lib/data/domain';
import { workingToday } from '../src/lib/data/calendar';
import { CONTRACTORS, CREW_ZONES, CREWS } from '../src/lib/data/constants';
import { createRouting } from '../src/lib/routing/engine';
import { createStore } from '../src/lib/rules/store';

const fecha = process.argv[2] || workingToday(new Date());
const salida = process.argv[3] || 'supabase/seed.sql';
if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new Error('Fecha no válida: ' + fecha);

const geo = JSON.parse(readFileSync(new URL('../src/lib/data/geo-data.json', import.meta.url), 'utf8')) as GeoData;
const now = new Date(fecha + 'T15:00:00Z');
const graph = createGraph(geo);
const data = createDomainData(geo, now, graph);
if (data.today !== fecha) throw new Error('El ' + fecha + ' es domingo: usa el lunes ' + data.today + '.');
const store = createStore(data, createRouting(graph), { now: () => now });
const st = store.state;

const q = (v: unknown): string => {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (typeof v === 'object') return q(JSON.stringify(v)) + '::jsonb';
  return "'" + String(v).replaceAll("'", "''") + "'";
};
const uuid = (s: string) => { const h = createHash('sha256').update('persona:' + s).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; };
const PERFILES: [string, string, string, string | null, string | null][] = [
  ['pluz@hubcitas.test', 'pluz', 'Ejecutivo comercial', null, null],
  ['contratista.a@hubcitas.test', 'contratista', 'Planificación A', 'A', null],
  ['contratista.b@hubcitas.test', 'contratista', 'Planificación B', 'B', null],
  ...(['A', 'B'] as const).flatMap((c) => CREWS.map((n) => [`tecnico.${c.toLowerCase()}${n}@hubcitas.test`, 'tecnico', `Técnico ${c}${n}`, c, c + n] as [string, string, string, string, string]))
];

const L: string[] = [];
L.push('-- Generado por tools/generar-semilla.ts para el ' + fecha + '. Solo datos inventados.');
L.push('-- Se puede volver a cargar: borra y reemplaza únicamente las solicitudes marcadas como semilla.');
L.push('begin;');
L.push("select set_config('hub.sin_validar', 'on', true);");
L.push('');
L.push('-- Catálogos');
for (const [id, nombre] of Object.entries(CONTRACTORS)) L.push(`insert into public.contratistas (id, nombre) values (${q(id)}, ${q(nombre)}) on conflict (id) do update set nombre = excluded.nombre;`);
for (const c of ['A', 'B'] as const) for (const n of CREWS) {
  const z = CREW_ZONES[c][n];
  L.push(`insert into public.cuadrillas (id, contratista_id, numero, zona_nombre, centro_lat, centro_lng) values (${q(c + n)}, ${q(c)}, ${q(n)}, ${q(z.name)}, ${z.center[0]}, ${z.center[1]}) on conflict (id) do update set zona_nombre = excluded.zona_nombre, centro_lat = excluded.centro_lat, centro_lng = excluded.centro_lng;`);
}
L.push('');
L.push('-- Perfiles del personal (el usuario se crea en Supabase Auth con el mismo correo).');
for (const [email, rol, nombre, c, k] of PERFILES) L.push(`insert into public.perfiles (email, rol, nombre, contratista_id, cuadrilla_id) values (${q(email)}, ${q(rol)}, ${q(nombre)}, ${q(c)}, ${q(k)}) on conflict (email) do nothing;`);
L.push('');
L.push('-- Limpieza de la semilla anterior');
L.push('delete from public.personas where id in (select persona_id from public.solicitudes where semilla);');
L.push('delete from public.solicitudes where semilla;');
L.push('');
L.push('-- Solicitudes');
for (const a of st.appts) {
  const pid = uuid(a.id);
  L.push(`insert into public.personas (id, nombre, dni_cifrado, dni_ultimos4, celular) values (${q(pid)}, ${q(a.name)}, privado.cifrar_dni(${q(a.dni)}), ${q(a.dni.slice(-4))}, ${q(a.phone)});`);
  L.push(`insert into public.solicitudes (id, token, persona_id, origen, estado, distrito, contratista_id, cuadrilla_id, modo_asignacion, asignacion, fecha, franja, solicitada_en, requiere_confirmacion, intentos, representante, comentario, llegada, eta, resultado, rapida, semilla) values (${[
    a.id, a.token, pid, 'pluz', a.status, a.zone, a.contractor, a.crew ? a.contractor + a.crew : null, a.assign?.mode ?? null
  ].map(q).join(', ')}, ${a.assign ? q(a.assign) : 'null'}, ${q(a.date)}, ${q(a.slot)}, ${q(a.requested)}, ${q(!!a.needsConfirm)}, ${a.attempts}, ${q(a.representative)}, ${q(a.comment || '')}, ${q(!!a.arrived)}, ${q(a.eta ?? null)}, ${q(a.result ?? null)}, ${q(!!a.quick)}, true);`);
  L.push(`insert into public.direcciones (solicitud_id, texto, lat, lng, nodo, distrito_detectado, origen_pin, estado_validacion) values (${q(a.id)}, ${q(a.address)}, ${a.pt[0]}, ${a.pt[1]}, ${a.node}, ${q(a.zone)}, 'manual', ${q(a.addressValid ? 'ok' : 'por_validar')});`);
  for (const h of a.history) L.push(`insert into public.eventos (solicitud_id, tipo, actor, texto, creado_en) values (${[a.id, h.kind, h.actor, h.text, h.at].map(q).join(', ')});`);
  for (const m of a.chat) {
    const datos = Object.fromEntries(Object.entries({ link: m.link, quick: m.quick, options: m.options }).filter(([, v]) => v !== undefined));
    L.push(`insert into public.mensajes (solicitud_id, de, texto, datos, creado_en) values (${[a.id, m.from, m.text].map(q).join(', ')}, ${q(datos)}, ${q(m.at)});`);
  }
}
L.push('');
L.push('-- Cambios recientes del contratista (ya vistos)');
for (const c of [...st.changes].sort((x, y) => x.seq - y.seq)) L.push(`insert into public.cambios (solicitud_id, contratista_id, tipo, actor, texto, creado_en) values (${[c.id, c.contractor, c.kind, c.actor, c.text, c.at].map(q).join(', ')});`);
L.push("insert into public.vistos_contratista (contratista_id, seq) select c, coalesce((select max(seq) from public.cambios), 0) from unnest(array['A', 'B']) c on conflict (contratista_id) do update set seq = excluded.seq;");
L.push("select setval('public.solicitudes_numero', greatest((select max(substr(id, 9)::integer) from public.solicitudes) + 1, nextval('public.solicitudes_numero')), false);");
L.push("select set_config('hub.sin_validar', 'off', true);");
L.push('commit;');
writeFileSync(salida, L.join('\n') + '\n');
console.warn(`Semilla del ${fecha}: ${st.appts.length} solicitudes → ${salida}`);
