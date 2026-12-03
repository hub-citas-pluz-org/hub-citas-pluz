/* Capas del mapa con MapLibre GL: límites de distrito, tráfico por tramo, ruta optimizada con
 * flechas de sentido, paradas numeradas con hora, puntos A y B, rutas alternativas y zonas.
 * Equivale a js/map.js (que usaba Leaflet), con la misma información en el mapa. */
import * as maplibregl from 'maplibre-gl';
import type * as GeoJSON from 'geojson';
import { iconSvg } from '../../components/ui/Icon';
import type { DomainData } from '../data/domain';
import type { LatLng } from '../data/graph';
import type { CrewZone } from '../data/constants';
import type { Alternative, Cond, RouteOpts, RouteResult, Routing, StopBase } from '../routing/engine';
import type { Appt } from '../rules/types';
import { hm } from '../rules/store';
import { esc } from '../utils/format';

export const LV = { fluido: '#1E9E4A', moderado: '#F29900', denso: '#E3342F' } as const;
export const BLUE = '#1A73E8';
export const BLUE_DARK = '#1557B0';
export const GREY = '#9AA0A6';
export const GREY_DARK = '#70757A';
export const CREW_COLORS = ['#1A73E8', '#9334E6', '#E8710A'];
export const altColor = (i: number, sel: number) => (i === sel ? BLUE : GREY);
/* Posición de la etiqueta de cada distrito: centro de su contorno. */
const centroid = (pts: LatLng[]): LatLng => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];

/* MapLibre usa [lng, lat]; el resto del sistema usa [lat, lng]. */
const xy = (p: LatLng): [number, number] => [p[1], p[0]];

export interface Segment { a: number; b: number; coords: LatLng[]; label: string; cum?: number[] }
export interface Stay { a: number; b: number; pt: LatLng; label: string }
export interface Timeline { t0: number; t1: number; segs: Segment[]; stays: Stay[] }

interface LineFeature { coords: LatLng[]; color: string; width: number; opacity: number; casing?: string; dash?: boolean; arrows?: boolean; click?: number; z: number }
interface FillFeature { ring: LatLng[]; color: string; fillOpacity: number; lineOpacity: number; width: number; dash: boolean }

export interface PinOpts { popup?: string; tip?: string | null; z?: number; title?: string; color?: string | null }

/* Contexto de dibujo: acumula figuras y marcadores; MapView los vuelca al mapa. */
export class DrawCtx {
  lines: LineFeature[] = [];
  fills: FillFeature[] = [];
  markers: { latlng: LatLng; el: HTMLElement; z: number; popup?: string; anchor: 'center' | 'bottom' }[] = [];
  bounds: LatLng[] = [];
  timeline: Timeline | null = null;
  clicks: (() => void)[] = [];
  private zc = 0;

  constructor(public D: DomainData, public R: Routing) {}

  ll = (i: number): LatLng => [this.D.graph.nodes[i].lat, this.D.graph.nodes[i].lng];
  extend(p: LatLng) { this.bounds.push(p); }

  districts() {
    for (const [name, pts] of Object.entries(this.D.graph.districts)) {
      this.fills.push({ ring: pts, color: '#162D59', fillOpacity: 0.035, lineOpacity: 0.55, width: 2, dash: true });
      this.label(centroid(pts), `<span>${esc(name)}</span>`, 'zone-tag');
    }
  }
  districtBounds() {
    Object.values(this.D.graph.districts).forEach((p) => p.forEach((x) => this.extend(x)));
  }
  edgeCoords(i: number): LatLng[] {
    const e = this.D.graph.edges[i];
    return [this.ll(e.a) as LatLng].concat(e.geom, [this.ll(e.b)]);
  }
  traffic(t: number, cond: Cond) {
    this.D.graph.edges.forEach((e, i) => {
      if (e.cls > 2) return;
      const lv = this.R.edgeLevel(e, t, cond).key;
      this.lines.push({ coords: this.edgeCoords(i), color: LV[lv], width: e.cls === 0 ? 4 : e.cls === 1 ? 3.5 : 2.5, opacity: 0.55, z: 1 });
    });
  }
  line(coords: LatLng[], color: string, o: { weight?: number; opacity?: number; casing?: string; arrows?: boolean; onClick?: (() => void) | null; fit?: boolean } = {}) {
    if (coords.length < 2) return;
    const casing = o.casing || (color === BLUE ? BLUE_DARK : color === GREY ? GREY_DARK : '#ffffff');
    let click: number | undefined;
    if (o.onClick) { click = this.clicks.length; this.clicks.push(o.onClick); }
    this.lines.push({ coords, color, width: o.weight || 6, opacity: o.opacity ?? 1, casing, arrows: o.arrows, click, z: 10 + this.zc++ });
    if (o.fit !== false) coords.forEach((c) => this.extend(c));
  }
  pin(latlng: LatLng, html: string, cls: string, o: PinOpts = {}) {
    const drop = / pin-(stop|status|b)\b/.test(' ' + cls);
    const el = document.createElement('div');
    el.className = 'mk' + (drop ? ' mk-drop' : '');
    el.innerHTML = drop
      ? `<div class="gpin ${cls}"${o.color ? ` style="background:${o.color}"` : ''}><span>${html}</span></div>`
      : `<div class="pin ${cls}">${html}</div>`;
    if (o.tip) el.insertAdjacentHTML('beforeend', `<span class="mk-label">${esc(o.tip)}</span>`);
    if (o.title) el.title = o.title;
    if (o.popup) { el.dataset.popup = '1'; el.setAttribute('role', 'button'); el.tabIndex = 0; el.setAttribute('aria-label', o.title || 'Ver detalle'); }
    this.markers.push({ latlng, el, z: o.z || 0, popup: o.popup, anchor: drop ? 'bottom' : 'center' });
    this.extend(latlng);
  }
  label(latlng: LatLng, html: string, cls: string) {
    const el = document.createElement('div');
    el.className = cls;
    el.innerHTML = html;
    el.style.pointerEvents = 'none';
    this.markers.push({ latlng, el, z: -1, anchor: 'center' });
  }
  zone(z: CrewZone, color: string, label: string, fit?: boolean) {
    this.fills.push({ ring: circle(z.center, 1600), color, fillOpacity: 0.07, lineOpacity: 0.55, width: 2, dash: true });
    this.label(z.center, `<span style="color:${color};border-color:${color}">${esc(label)} · ${esc(z.name)}</span>`, 'zone-tag crew-tag');
    if (fit) this.extend(z.center);
  }

  /* Ruta optimizada completa */
  route(o: RouteOpts, res: RouteResult<StopBase & { a?: Appt }>, cond: Cond, x: { color?: string; focusLeg?: number | null; doneIds?: Set<string>; newId?: string | null; onLeg?: ((i: number) => void) | null; tips?: boolean; pinColor?: string } = {}) {
    const color = x.color || BLUE;
    const legs = res.legs.map((l) => ({ from: l.from, to: l.stop.n, t: l.depart, a: l.depart, b: l.arrive, label: 'Hacia ' + l.stop.label }))
      .concat([{ from: res.endLeg.from, to: res.endLeg.to, t: res.endLeg.depart, a: res.endLeg.depart, b: res.endLeg.arrive, label: 'Regreso al punto B' }]);
    const tl: Timeline = { t0: o.depart, t1: res.finish, segs: [], stays: [] };
    legs.forEach((lg, i) => {
      const coords = this.R.pathCoords(lg.from, lg.to, lg.t, cond);
      const focus = x.focusLeg == null || x.focusLeg === i;
      this.line(coords, color, { weight: focus && x.focusLeg != null ? 9 : 7, opacity: focus ? 1 : 0.35, arrows: focus, onClick: x.onLeg ? () => x.onLeg!(i) : null, fit: x.focusLeg == null || focus });
      tl.segs.push({ a: lg.a, b: lg.b, coords, label: lg.label });
    });
    res.legs.forEach((l, i) => {
      const done = x.doneIds && x.doneIds.has(l.stop.id);
      const a = l.stop.a;
      const apoyo = a && a.assign && a.assign.mode === 'apoyo';
      const pop = `<div class="pop"><p class="pop-k">Parada ${i + 1}${a ? ' · ' + esc(a.id) : ''}</p><p class="pop-t">${esc(l.stop.label)}</p>${a ? `<p>${esc(a.address)}, ${esc(a.zone)}</p>` : l.stop.address ? `<p>${esc(l.stop.address)}</p>` : ''}<p>Franja <b>${esc(l.stop.slot)}</b></p><p>Llega ${hm(l.arrive)}${l.wait > 0.5 ? ` · espera ${Math.round(l.wait)} min` : ''}</p><p>Atención ${hm(l.start)}–${hm(l.finish)}</p>${l.late > 0.5 ? `<p class="pop-late">Llega ${Math.round(l.late)} min tarde</p>` : ''}${a ? `<p>${esc(a.status)}${a.crew ? ' · Cuadrilla ' + esc(a.crew) : ''}</p>` : ''}${apoyo ? `<p class="pop-late">Apoyo: la Cuadrilla ${esc(a!.assign!.home)} (su zona) — ${esc((a!.assign!.reason || '').toLowerCase())}</p>` : ''}</div>`;
      const isNew = x.newId === l.stop.id;
      this.pin(this.ll(l.stop.n), `${i + 1}`, `pin-stop ${done ? 'is-done' : ''} ${l.late > 0.5 ? 'is-late' : ''} ${isNew ? 'is-focus' : ''}`, {
        popup: pop,
        tip: x.tips === false ? (apoyo ? 'Apoyo' : null) : (isNew ? 'Reprogramada · ' : apoyo ? 'Apoyo · ' : '') + hm(l.arrive),
        z: isNew ? 900 : 500, title: l.stop.label, color: x.pinColor && !done ? x.pinColor : null
      });
      tl.stays.push({ a: l.arrive, b: l.finish, pt: this.ll(l.stop.n), label: (l.wait > 0.5 ? 'Esperando la franja · ' : 'Atendiendo · ') + l.stop.label });
    });
    const place = (n: number) => Object.values(this.D.PLACES).find((p) => p.node === n);
    const pa = place(o.start), pb = place(o.end);
    this.pin(this.ll(o.start), 'A', 'pin-ab', { popup: `<div class="pop"><p class="pop-k">Punto A · salida ${hm(o.depart)}</p><p class="pop-t">${esc(pa ? pa.label : 'Salida')}</p>${pa ? `<p>${esc(pa.address)}, ${esc(pa.zone)}</p>` : ''}</div>`, tip: x.tips === false ? null : (pa ? pa.label : 'Salida'), z: 600, title: 'Punto A' });
    this.pin(this.ll(o.end), 'B', 'pin-ab pin-b', { popup: `<div class="pop"><p class="pop-k">Punto B · llegada ${hm(res.finish)}</p><p class="pop-t">${esc(pb ? pb.label : 'Llegada')}</p>${pb ? `<p>${esc(pb.address)}, ${esc(pb.zone)}</p>` : ''}</div>`, tip: x.tips === false || o.end === o.start ? null : (pb ? pb.label : 'Llegada'), z: 600, title: 'Punto B' });
    if (!this.timeline) this.timeline = tl;
    return tl;
  }

  /* Rutas alternativas entre dos puntos */
  alts(list: Alternative[], sel: number, onSel?: (i: number) => void) {
    list.forEach((p, i) => { if (i !== sel) this.line(p.coords, GREY, { weight: 6, opacity: 0.95, onClick: onSel ? () => onSel(i) : null }); });
    const p = list[sel];
    if (p) this.line(p.coords, BLUE, { weight: 8, arrows: true });
  }
}

function circle(center: LatLng, radiusM: number, n = 64): LatLng[] {
  const out: LatLng[] = [];
  const dLat = radiusM / 111320;
  const dLng = radiusM / (111320 * Math.cos((center[0] * Math.PI) / 180));
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * 2 * Math.PI;
    out.push([center[0] + dLat * Math.sin(t), center[1] + dLng * Math.cos(t)]);
  }
  return out;
}

/* ---------- Volcado al mapa ---------- */
export const OV_LAYERS = ['ov-fill', 'ov-fill-line', 'ov-casing', 'ov-line', 'ov-arrows'];

export function ensureOverlay(map: maplibregl.Map) {
  if (!map.getSource('ov-fills')) map.addSource('ov-fills', { type: 'geojson', data: empty() });
  if (!map.getSource('ov-lines')) map.addSource('ov-lines', { type: 'geojson', data: empty() });
  if (!map.hasImage('arrow')) map.addImage('arrow', arrowImage(), { pixelRatio: 2 });
  if (!map.getLayer('ov-fill')) map.addLayer({ id: 'ov-fill', type: 'fill', source: 'ov-fills', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['get', 'fillOpacity'] } });
  if (!map.getLayer('ov-fill-line')) map.addLayer({ id: 'ov-fill-line', type: 'line', source: 'ov-fills', paint: { 'line-color': ['get', 'color'], 'line-opacity': ['get', 'lineOpacity'], 'line-width': ['get', 'width'], 'line-dasharray': [3, 3] } });
  if (!map.getLayer('ov-casing')) map.addLayer({ id: 'ov-casing', type: 'line', source: 'ov-lines', filter: ['has', 'casing'], layout: { 'line-join': 'round', 'line-cap': 'round', 'line-sort-key': ['get', 'z'] }, paint: { 'line-color': ['get', 'casing'], 'line-width': ['+', ['get', 'width'], 3], 'line-opacity': ['get', 'opacity'] } });
  if (!map.getLayer('ov-line')) map.addLayer({ id: 'ov-line', type: 'line', source: 'ov-lines', layout: { 'line-join': 'round', 'line-cap': 'round', 'line-sort-key': ['get', 'z'] }, paint: { 'line-color': ['get', 'color'], 'line-width': ['get', 'width'], 'line-opacity': ['get', 'opacity'] } });
  if (!map.getLayer('ov-arrows')) map.addLayer({ id: 'ov-arrows', type: 'symbol', source: 'ov-lines', filter: ['==', ['get', 'arrows'], true], layout: { 'symbol-placement': 'line', 'symbol-spacing': 70, 'icon-image': 'arrow', 'icon-size': 0.9, 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
}

const empty = (): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features: [] });

export function writeOverlay(map: maplibregl.Map, ctx: DrawCtx) {
  const lines: GeoJSON.Feature[] = ctx.lines.map((l) => ({
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: l.coords.map(xy) },
    properties: { color: l.color, width: l.width, opacity: l.opacity, z: l.z, ...(l.casing ? { casing: l.casing } : {}), arrows: !!l.arrows, ...(l.click != null ? { click: l.click } : {}) }
  }));
  const fills: GeoJSON.Feature[] = ctx.fills.map((f) => ({
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [f.ring.map(xy).concat([xy(f.ring[0])])] },
    properties: { color: f.color, fillOpacity: f.fillOpacity, lineOpacity: f.lineOpacity, width: f.width }
  }));
  (map.getSource('ov-lines') as maplibregl.GeoJSONSource).setData({ type: 'FeatureCollection', features: lines });
  (map.getSource('ov-fills') as maplibregl.GeoJSONSource).setData({ type: 'FeatureCollection', features: fills });
}

function arrowImage(): ImageData {
  const s = 28;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#ffffff'; g.lineWidth = 4.8; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(9, 6); g.lineTo(19, 14); g.lineTo(9, 22); g.stroke();
  return g.getImageData(0, 0, s, s);
}

/* Moto para la simulación del recorrido. */
export function motoElement(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'mk';
  el.innerHTML = `<div class="moto">${iconSvg('moto')}</div>`;
  return el;
}

export const toLngLat = xy;
