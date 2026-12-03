/* Mapa interactivo con MapLibre GL + OpenFreeMap (vectorial, sin clave) y botón Mapa / Satélite
 * (Esri World Imagery con capa de calles). Si el mapa base no carga, dibuja la red vial propia.
 * Se conserva el encuadre mientras no cambie `sig` (igual que en la versión anterior). */
import * as maplibregl from 'maplibre-gl';
import type * as GeoJSON from 'geojson';
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import type { DomainData } from '../data/domain';
import type { LatLng } from '../data/graph';
import type { Routing } from '../routing/engine';
import { hm } from '../rules/store';
import { DrawCtx, OV_LAYERS, ensureOverlay, motoElement, toLngLat, writeOverlay, type Segment, type Timeline } from './map-layers';

// Vite no copia el worker interno de MapLibre por sí solo: se le indica su dirección.
maplibregl.setWorkerUrl(maplibreWorkerUrl);

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
const ATTR_VEC = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> · © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> · Datos © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">colaboradores de OpenStreetMap</a>';
const ATTR_SAT = 'Imágenes © Esri, Maxar, Earthstar Geographics · Calles © colaboradores de OpenStreetMap';

type Base = 'mapa' | 'satelite';
let currentBase: Base = 'mapa';
const baseListeners = new Set<(b: Base) => void>();
function setBase(b: Base) { currentBase = b; baseListeners.forEach((f) => f(b)); }

function satelliteStyle(): maplibregl.StyleSpecification {
  return {
    version: 8,
    sources: {
      sat: { type: 'raster', tiles: [ESRI + 'World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19, attribution: ATTR_SAT },
      calles: { type: 'raster', tiles: [ESRI + 'Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19 },
      lugares: { type: 'raster', tiles: [ESRI + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19 }
    },
    layers: [
      { id: 'sat', type: 'raster', source: 'sat' },
      { id: 'calles', type: 'raster', source: 'calles', paint: { 'raster-opacity': 0.9 } },
      { id: 'lugares', type: 'raster', source: 'lugares' }
    ]
  };
}

/* Mapa base propio: la red vial de OpenStreetMap que ya usa el motor de rutas. */
function localStyle(D: DomainData): maplibregl.StyleSpecification {
  const N = D.graph.nodes;
  const features: GeoJSON.Feature[] = D.graph.edges.map((e) => ({
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: [[N[e.a].lng, N[e.a].lat], ...e.geom.map((p) => [p[1], p[0]]), [N[e.b].lng, N[e.b].lat]] },
    properties: { cls: e.cls }
  }));
  return {
    version: 8,
    sources: { red: { type: 'geojson', data: { type: 'FeatureCollection', features }, attribution: 'Calles © colaboradores de OpenStreetMap' } },
    layers: [
      { id: 'fondo', type: 'background', paint: { 'background-color': '#EEF2F7' } },
      { id: 'red', type: 'line', source: 'red', paint: { 'line-color': ['case', ['<=', ['get', 'cls'], 2], '#B9C2D0', '#D3DAE5'], 'line-width': ['case', ['<=', ['get', 'cls'], 1], 4, ['<=', ['get', 'cls'], 2], 3, 1.5] } }
    ]
  };
}

const webgl = (() => {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
})();

export interface MapHandle {
  animate: (seconds?: number) => void;
}

export interface MapViewProps {
  D: DomainData;
  R: Routing;
  sig: string;
  draw: (ctx: DrawCtx) => void;
  height?: string;
  label?: string;
  wheel?: boolean;
  maxZoom?: number;
  switcher?: boolean;
  onAction?: (action: string, id: string) => void;
  /* Clic en el mapa (por ejemplo, para mover el pin de una dirección). */
  onMapClick?: (lat: number, lng: number) => void;
  ref?: Ref<MapHandle>;
}

export function MapView({ D, R, sig, draw, height = '520px', label = 'Mapa', wheel = true, maxZoom = 16, switcher = true, onAction, onMapClick, ref }: MapViewProps) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);
  const fittedSig = useRef<string | null>(null);
  const sigRef = useRef(sig);
  const ctxRef = useRef<DrawCtx | null>(null);
  const drawRef = useRef(draw);
  const actionRef = useRef(onAction);
  const clickRef = useRef(onMapClick);
  const anim = useRef<{ raf: number; marker: maplibregl.Marker } | null>(null);
  const [base, setBaseState] = useState<Base>(currentBase);
  const [animText, setAnimText] = useState<{ t: string; label: string } | null>(null);
  const fallbackRef = useRef(false);
  // `isStyleLoaded()` sigue en falso mientras cargan las fuentes; basta con que el estilo esté listo.
  const styleReady = useRef(false);

  useEffect(() => { drawRef.current = draw; actionRef.current = onAction; clickRef.current = onMapClick; sigRef.current = sig; });

  function stopAnim() {
    if (anim.current) { cancelAnimationFrame(anim.current.raf); anim.current.marker.remove(); anim.current = null; }
    setAnimText(null);
  }

  /* Dibuja las capas propias y ajusta el encuadre si cambió la firma. */
  function redraw() {
    const map = mapRef.current;
    if (!map || !styleReady.current) return;
    const fit = fittedSig.current !== sigRef.current;
    if (fit) stopAnim();
    const ctx = new DrawCtx(D, R);
    drawRef.current(ctx);
    ctxRef.current = ctx;
    ensureOverlay(map);
    writeOverlay(map, ctx);
    markers.current.forEach((m) => m.remove());
    markers.current = ctx.markers.sort((a, b) => a.z - b.z).map((m) => {
      const mk = new maplibregl.Marker({ element: m.el, anchor: m.anchor }).setLngLat(toLngLat(m.latlng));
      if (m.popup) {
        const pop = new maplibregl.Popup({ offset: m.anchor === 'bottom' ? 36 : 18, maxWidth: '260px' }).setHTML(m.popup);
        mk.setPopup(pop);
        m.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); mk.togglePopup(); } });
      }
      return mk.addTo(map);
    });
    if (fit && ctx.bounds.length) {
      const b = new maplibregl.LngLatBounds();
      ctx.bounds.forEach((p: LatLng) => b.extend(toLngLat(p)));
      map.fitBounds(b, { padding: 48, maxZoom, animate: false });
    }
    fittedSig.current = sigRef.current;
  }

  /* Crea el mapa una sola vez. */
  useEffect(() => {
    if (!box.current || !webgl) return;
    const map = new maplibregl.Map({
      container: box.current,
      style: currentBase === 'satelite' ? satelliteStyle() : STYLE_URL,
      center: [-76.945, -12.058],
      zoom: 12.5,
      scrollZoom: wheel,
      attributionControl: { compact: true, customAttribution: currentBase === 'mapa' ? ATTR_VEC : undefined },
      cooperativeGestures: false
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right');
    map.on('style.load', () => { styleReady.current = true; redraw(); });
    map.on('click', (e) => clickRef.current?.(e.lngLat.lat, e.lngLat.lng));
    map.on('click', 'ov-line', (e) => {
      const id = e.features?.[0]?.properties?.click;
      if (id != null && ctxRef.current?.clicks[id]) ctxRef.current.clicks[id]();
    });
    map.on('mouseenter', 'ov-line', (e) => { if (e.features?.[0]?.properties?.click != null) map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', 'ov-line', () => { map.getCanvas().style.cursor = ''; });
    // Si el mapa base no carga en 8 s (sin conexión o bloqueado), se usa la red vial propia.
    // Si falla antes (error de red), se cambia de inmediato.
    let loaded = false;
    const switchToLocal = () => { if (loaded || fallbackRef.current) return; fallbackRef.current = true; styleReady.current = false; map.setStyle(localStyle(D), { diff: false }); };
    map.once('load', () => { loaded = true; });
    map.on('error', (e) => { if (!loaded && !fallbackRef.current && /styles|Failed to fetch|AJAXError/.test(String(e.error?.message ?? e.error))) switchToLocal(); });
    const t = setTimeout(switchToLocal, 8000);
    const onBase = (b: Base) => { setBaseState(b); styleReady.current = false; map.setStyle(b === 'satelite' ? satelliteStyle() : fallbackRef.current ? localStyle(D) : STYLE_URL, { diff: false }); };
    baseListeners.add(onBase);
    const el = box.current;
    const onClick = (e: MouseEvent) => {
      const btn = (e.target as HTMLElement).closest('[data-map-act]') as HTMLElement | null;
      if (btn && actionRef.current) actionRef.current(btn.dataset.mapAct!, btn.dataset.id!);
    };
    el.addEventListener('click', onClick);
    return () => {
      clearTimeout(t);
      baseListeners.delete(onBase);
      el.removeEventListener('click', onClick);
      stopAnim();
      map.remove();
      mapRef.current = null;
    };
    // El mapa se crea una vez por montaje; el dibujo se actualiza en el efecto siguiente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Redibuja en cada render; reencuadra solo si cambió la firma. */
  useEffect(() => { redraw(); });

  /* Mantiene el tamaño correcto al cambiar el alto (pantalla completa). */
  useEffect(() => { mapRef.current?.resize(); }, [height]);

  useImperativeHandle(ref, () => ({
    animate(seconds = 28) {
      const map = mapRef.current;
      const tl = ctxRef.current?.timeline;
      if (!map || !tl || !tl.segs.length) return;
      stopAnim();
      const marker = new maplibregl.Marker({ element: motoElement() }).setLngLat(toLngLat(tl.segs[0].coords[0])).addTo(map);
      const start = performance.now();
      anim.current = { raf: 0, marker };
      const step = (now: number) => {
        const T: Timeline = ctxRef.current?.timeline || tl;
        const p = Math.min(1, (now - start) / (seconds * 1000));
        const t = T.t0 + (T.t1 - T.t0) * p;
        let pos: LatLng | null = null;
        let lbl = '';
        for (const s of T.segs) if (t >= s.a && t <= s.b) { pos = posAt(s, s.b > s.a ? (t - s.a) / (s.b - s.a) : 1); lbl = s.label; break; }
        if (!pos) for (const s of T.stays) if (t >= s.a && t <= s.b) { pos = s.pt; lbl = s.label; break; }
        if (pos) marker.setLngLat(toLngLat(pos));
        setAnimText({ t: hm(t), label: p >= 1 ? 'Ruta completada' : lbl });
        if (p < 1 && anim.current) anim.current.raf = requestAnimationFrame(step);
      };
      anim.current.raf = requestAnimationFrame(step);
    }
  }));

  return (
    <div className={'lmap' + (base === 'satelite' ? ' is-sat' : '')} style={{ height }} role="region" aria-label={label}>
      <div ref={box} className="lmap-inner" />
      {!webgl ? <div className="map-msg"><p>Tu navegador no puede mostrar el mapa (WebGL desactivado). El resto de la información sigue disponible.</p></div> : null}
      {switcher && webgl ? (
        <div className="base-switch" role="group" aria-label="Tipo de mapa">
          {(['mapa', 'satelite'] as Base[]).map((k) => (
            <button key={k} type="button" className={base === k ? 'is-on' : ''} aria-pressed={base === k} onClick={() => setBase(k)}>
              <span className={'bs-thumb bs-' + k} />{k === 'mapa' ? 'Mapa' : 'Satélite'}
            </button>
          ))}
        </div>
      ) : null}
      {animText ? <div className="anim-box" aria-live="polite"><strong>{animText.t}</strong><span>{animText.label}</span></div> : null}
    </div>
  );
}

const dist = (p: LatLng, q: LatLng) => { const k = Math.cos((p[0] * Math.PI) / 180); return Math.hypot((q[0] - p[0]) * 111.32, (q[1] - p[1]) * 111.32 * k); };
function posAt(seg: Segment, f: number): LatLng {
  if (!seg.cum) { const cum = [0]; for (let i = 1; i < seg.coords.length; i++) cum.push(cum[i - 1] + dist(seg.coords[i - 1], seg.coords[i])); seg.cum = cum; }
  const cum = seg.cum;
  const tot = cum[cum.length - 1], d = tot * f;
  let i = 1;
  while (i < cum.length - 1 && cum[i] < d) i++;
  const a = seg.coords[i - 1], b = seg.coords[i] || a, s = cum[i] - cum[i - 1] || 1, g = (d - cum[i - 1]) / s;
  return [a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g];
}

export { OV_LAYERS };
