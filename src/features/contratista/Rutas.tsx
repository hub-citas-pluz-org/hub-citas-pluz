/* Rutas del contratista: optimización sobre la red vial real. Los cálculos pesados
 * (orden de visitas, rutas alternativas e indicaciones) corren en el Web Worker. */
import { useRef } from 'react';
import { useHub } from '../../app/domain';
import { PageHead } from '../../app/Shell';
import { setLab, setUi, useUi, type LabState } from '../../app/ui-state';
import { AssignTag } from '../../components/domain/AssignTag';
import { MapLegend } from '../../components/domain/Legend';
import { Button } from '../../components/ui/Button';
import { Chip, Tag } from '../../components/ui/Chip';
import { Empty } from '../../components/ui/Empty';
import { Field, Select } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { toast } from '../../components/ui/Toast';
import { slotsFor, slotWindow } from '../../lib/data/calendar';
import { CREW_ZONES, CREWS, type ContractorId } from '../../lib/data/constants';
import { INCIDENTS } from '../../lib/data/graph';
import { MapView, type MapHandle } from '../../lib/geo/MapView';
import { altColor, CREW_COLORS } from '../../lib/geo/map-layers';
import type { Alternative, Direction, RouteOpts, RouteResult, StopBase, TrafficLevel } from '../../lib/routing/engine';
import type { HubStore } from '../../lib/rules/store';
import type { Appt, FitResult, RouteCfg } from '../../lib/rules/types';
import { dayLabel, metersText } from '../../lib/utils/format';
import { useAsync } from '../../lib/utils/use-async';
import { mine, workdays } from './common';
import { toRoute, useContractor } from './ContratistaApp';

type LabStop = StopBase & { a?: Appt };
const TIMES: [string, string][] = [];

function labStops(store: HubStore, data: ReturnType<typeof useHub>['data'], c: ContractorId, L: LabState, crew?: string): LabStop[] {
  if (L.scenario === 'ampliado') return data.LAB.map(([label, node, slot, address, zone], i) => ({ id: 'lab' + i, n: node, win: slotWindow(slot), label, slot, address: address + ', ' + zone }));
  return store.crewStops(c, crew || L.crew, L.day!);
}

const lvTag = (lv: TrafficLevel) => <Tag tone={lv.key === 'fluido' ? 'green' : lv.key === 'moderado' ? 'amber' : 'red'}>{'Tráfico ' + lv.label.toLowerCase()}</Tag>;

export function Rutas() {
  const { store } = useHub();
  const c = useContractor();
  const L = useUi((s) => s.lab);
  const cfg = store.state.routeCfg[c];
  if (!TIMES.length) for (let m = 420; m <= 600; m += 15) TIMES.push([String(m), store.hm(m)]);
  const { data } = useHub();
  const places = Object.entries(data.PLACES).map(([k, p]) => [k, p.label + ' · ' + p.address + ' (' + p.zone + ')'] as [string, string]);
  const cfgSet = (patch: Partial<RouteCfg>) => { store.setRouteCfg(c, patch); setLab({ leg: null }); };
  return (
    <>
      <PageHead title="Rutas" sub="Mapa real de Lima Norte, Lima Centro y Callao. El motorizado sale del punto A, visita cada vivienda dentro de su franja y termina en el punto B, por las calles reales y con el tráfico estimado de cada hora." />
      <div className="card route-controls">
        <div className="seg seg-inline" role="tablist" aria-label="Vista de rutas">
          <button type="button" role="tab" className={'seg-btn' + (L.view === 'una' ? ' is-on' : '')} aria-selected={L.view === 'una'} onClick={() => { setLab({ view: 'una', leg: null }); setUi({ mapFull: null }); }}><Icon name="route" />Una cuadrilla</button>
          <button type="button" role="tab" className={'seg-btn' + (L.view === 'todas' ? ' is-on' : '')} aria-selected={L.view === 'todas'} onClick={() => { setLab({ view: 'todas', leg: null }); setUi({ mapFull: null }); }}><Icon name="team" />Todas las cuadrillas</button>
        </div>
        {L.view === 'una' ? <Field label="Escenario"><Select id="lab-sc" options={[['hub', 'Citas de la agenda (cuadrilla y día)'], ['ampliado', 'Escenario ampliado: 12 viviendas']]} value={L.scenario} onChange={(v) => setLab({ scenario: v as LabState['scenario'], leg: null })} /></Field> : null}
        {L.view === 'todas' || L.scenario === 'hub' ? <Field label="Día"><Select id="lab-day" options={workdays(store.today).map((d) => [d, dayLabel(d, store.today)] as [string, string])} value={L.day!} onChange={(v) => setLab({ day: v, leg: null })} /></Field> : null}
        {L.view === 'una' && L.scenario === 'hub' ? <Field label="Cuadrilla"><Select id="lab-crew" options={CREWS.map((k) => [k, 'Cuadrilla ' + k + ' · ' + store.zoneName(c, k)] as [string, string])} value={L.crew} onChange={(v) => setLab({ crew: v, leg: null })} /></Field> : null}
        <Field label="Punto A (salida)"><Select id="lab-a" options={places} value={cfg.start} onChange={(v) => cfgSet({ start: v as RouteCfg['start'] })} /></Field>
        <Field label="Punto B (llegada)"><Select id="lab-b" options={places} value={cfg.end} onChange={(v) => cfgSet({ end: v as RouteCfg['end'] })} /></Field>
        <Field label="Hora de salida"><Select id="lab-dep" options={TIMES} value={String(cfg.depart)} onChange={(v) => cfgSet({ depart: +v })} /></Field>
        <Field label="Tiempo por visita"><Select id="lab-svc" options={[['20', '20 min'], ['30', '30 min'], ['45', '45 min']]} value={String(cfg.service)} onChange={(v) => cfgSet({ service: +v })} /></Field>
        <fieldset className="field cond-set"><legend className="field-label">Condiciones del tráfico (cambian la ruta al instante)</legend>
          <label className="check"><input type="checkbox" checked={!!cfg.cond.lluvia} onChange={(e) => store.setRouteCond(c, 'lluvia', e.target.checked)} /><span>Lluvia (+20 % en todas las vías)</span></label>
          {INCIDENTS.map((i) => <label key={i.id} className="check"><input type="checkbox" checked={!!cfg.cond[i.id]} onChange={(e) => store.setRouteCond(c, i.id, e.target.checked)} /><span>{i.label}</span></label>)}
        </fieldset>
      </div>
      {L.view === 'todas' ? <AllCrews /> : <OneCrew />}
    </>
  );
}

function MapCard({ k, title, mapTime, children, anim, alt, crews, onAnim }: { k: string; title: string; mapTime: number; children: React.ReactNode; anim?: boolean; alt?: boolean; crews?: string[]; onAnim?: () => void }) {
  const { store } = useHub();
  const full = useUi((s) => s.mapFull) === k;
  const traffic = useUi((s) => s.lab.traffic);
  return (
    <section className={'card map-card' + (full ? ' is-full' : '')}>
      <div className="map-head">
        <h2 className="card-title"><Icon name="map" />{title}</h2>
        <div className="btn-row">
          <Tag>Tráfico estimado a las {store.hm(mapTime)}</Tag>
          {anim ? <Button variant="primary" size="sm" icon="play" onClick={onAnim}>Simular recorrido</Button> : null}
          <Button size="sm" icon="eye" onClick={() => setLab({ traffic: !traffic })}>{traffic ? 'Ocultar tráfico' : 'Ver tráfico'}</Button>
          <Button size="sm" icon={full ? 'x' : 'expand'} onClick={() => setUi({ mapFull: full ? null : k })}>{full ? 'Salir de pantalla completa' : 'Pantalla completa'}</Button>
        </div>
      </div>
      {children}
      <MapLegend traffic={traffic} alt={alt} crews={crews} />
    </section>
  );
}

interface Eval { a: Appt | null; n?: number; v?: FitResult & { same?: boolean } }
function evaluate(store: HubStore, c: ContractorId, L: LabState): Eval {
  const a = L.scenario === 'hub' && L.evalId ? store.find(L.evalId) : null;
  if (!a || !L.evalSlot) return { a };
  const n = store.dayN(a, L.day!);
  if (a.date === L.day && a.slot === L.evalSlot && a.crew === L.crew) return { a, n, v: { ok: false, same: true, reason: 'Es su horario actual en esta ruta' } };
  const v = n < 1 ? { ok: false, reason: 'La solicitud se registra después de ese día' }
    : n > 4 ? { ok: false, reason: 'Fuera del plazo: sería el día ' + n + ' desde la solicitud (máximo día 3, o día 4 si cabe en la ruta)' }
      : store.fit(a, L.day!, L.evalSlot, { contractor: c, crew: L.crew });
  return { a, n, v };
}

function OneCrew() {
  const { store, data, routing, worker, version } = useHub();
  const c = useContractor();
  const L = useUi((s) => s.lab);
  const full = useUi((s) => s.mapFull) === 'lab';
  const mapRef = useRef<MapHandle>(null);
  const cfg = store.state.routeCfg[c];
  const o: RouteOpts = store.options(c);
  const EV = evaluate(store, c, L);
  const currentStops = labStops(store, data, c, L);
  const okEval = !!(EV.v && EV.v.ok && EV.a);
  const stops: LabStop[] = okEval ? currentStops.filter((s) => s.id !== EV.a!.id).concat([store.toStop(EV.a!, L.evalSlot!)]) : currentStops;
  const key = [version, c, L.scenario, L.day, L.crew, JSON.stringify(cfg), okEval ? EV.a!.id + L.evalSlot : ''].join('|');
  const res = useAsync(key, async () => {
    const [opt, base, current] = await Promise.all([worker.optimize(stops, o), worker.baseline(stops, o), okEval ? worker.optimize(currentStops, o) : Promise.resolve(null)]);
    return { opt, base, current };
  });
  const r = res.value;
  const legsAll = r ? r.opt.legs.map((l) => ({ from: l.from, to: l.stop.n, depart: l.depart, travel: l.travel, km: l.km, name: l.stop.label }))
    .concat([{ from: r.opt.endLeg.from, to: r.opt.endLeg.to, depart: r.opt.endLeg.depart, travel: r.opt.endLeg.travel, km: r.opt.endLeg.km, name: placeName(data, r.opt.endLeg.to) || 'Punto B' }]) : [];
  const focus = r && L.leg !== null && L.leg < legsAll.length ? legsAll[L.leg] : null;
  const altKey = focus ? [key, L.leg].join('|') : 'none';
  const altRes = useAsync(altKey, async () => (focus ? worker.alternatives(focus.from, focus.to, focus.depart, cfg.cond) : null));
  const alts = altRes.key === altKey ? altRes.value : null;
  const altSel = alts && L.alt < alts.length ? L.alt : 0;
  const dirKey = alts && alts[altSel] ? altKey + '|' + altSel : 'none';
  const dirRes = useAsync(dirKey, async () => (alts && alts[altSel] ? worker.directions(alts[altSel].steps) : null));
  const dirs: Direction[] | null = dirRes.key === dirKey ? dirRes.value : null;

  if (!stops.length) {
    return (
      <>
        <MapCard k="lab" title="Mapa" mapTime={cfg.depart}>
          <MapView D={data} R={routing} height="62vh" label="Mapa sin visitas" sig="empty" draw={(ctx) => { ctx.districts(); if (L.traffic) ctx.traffic(cfg.depart, cfg.cond); ctx.districtBounds(); }} />
          <div className="map-empty"><Empty title="Sin visitas para esta cuadrilla y día" text="Asigna citas en la Agenda o elige «Escenario ampliado: 12 viviendas» para ver la optimización completa." icon="route" /></div>
        </MapCard>
        <EvalCard EV={EV} current={null} opt={null} />
      </>
    );
  }
  if (!r || res.key !== key) return <div className="loading" role="status"><span className="spinner" aria-hidden="true" /><p>Calculando la mejor ruta…</p></div>;
  const { opt, base, current } = r;
  const mapTime = focus ? focus.depart : cfg.depart;
  const done = new Set(stops.filter((s) => s.a && ['Realizada', 'Cliente ausente'].includes(s.a.status)).map((s) => s.id));
  const sig = [c, L.scenario, L.day, L.crew, cfg.start, cfg.end, L.leg, okEval ? EV.a!.id + L.evalSlot : ''].join('|');
  const save = (a: number, b: number, unit = '') => { const d = b - a; return Math.abs(d) < 0.5 ? <span className="muted small">igual que sin optimizar</span> : d > 0 ? <span className="text-green small">{Math.round(d * 10) / 10}{unit} menos que sin optimizar</span> : <span className="text-amber small">{Math.round(-d * 10) / 10}{unit} más (gana en puntualidad)</span>; };
  const ms = res.ms;
  const start = data.PLACES[cfg.start], end = data.PLACES[cfg.end];
  return (
    <>
      <div className="metric-grid">
        <div className="card metric"><span className="metric-label">Visitas en la ruta</span><span className="metric-num">{opt.legs.length}</span><span className="muted small">calculado en {ms < 1 ? '<1' : Math.round(ms)} ms</span></div>
        <div className="card metric"><span className="metric-label">Tiempo de manejo</span><span className="metric-num">{Math.round(opt.travel)} min</span>{save(opt.travel, base.travel, ' min')}</div>
        <div className="card metric"><span className="metric-label">Distancia</span><span className="metric-num">{opt.km.toFixed(1)} km</span>{save(opt.km, base.km, ' km')}</div>
        <div className="card metric"><span className="metric-label">Llega al punto B</span><span className="metric-num">{store.hm(opt.finish)}</span><span className="muted small">sin optimizar: {store.hm(base.finish)}</span></div>
        <div className="card metric"><span className="metric-label">Fuera de franja</span><span className={'metric-num' + (opt.lateCount ? ' text-red' : '')}>{opt.lateCount}</span><span className="muted small">sin optimizar: {base.lateCount}</span></div>
      </div>
      <MapCard k="lab" title="Mapa de la ruta" mapTime={mapTime} anim alt={!!alts} onAnim={() => mapRef.current?.animate()}>
        <MapView ref={mapRef} D={data} R={routing} height={full ? 'calc(100vh - 150px)' : '70vh'} label="Mapa de la ruta optimizada" sig={sig}
          draw={(ctx) => {
            ctx.districts();
            if (L.traffic) ctx.traffic(mapTime, cfg.cond);
            if (L.scenario === 'hub') ctx.zone(CREW_ZONES[c][L.crew], CREW_COLORS[CREWS.indexOf(L.crew as (typeof CREWS)[number])], 'Zona de la Cuadrilla ' + L.crew, true);
            ctx.route(o, opt, cfg.cond, { focusLeg: L.leg, doneIds: done, newId: okEval ? EV.a!.id : null, onLeg: (i) => setLab({ leg: i, alt: 0 }) });
            if (alts) ctx.alts(alts, altSel, (i) => setLab({ alt: i }));
          }} />
      </MapCard>
      <p className="muted small map-hint"><Icon name="info" />Toca una parada para ver sus datos, una línea para elegir ese tramo o «Simular recorrido» para ver al motorizado avanzar por las calles con la hora estimada.</p>
      <EvalCard EV={EV} current={current} opt={opt} />
      <div className="route-layout">
        <section className="card itinerary">
          <h2 className="card-title"><Icon name="route" />Itinerario optimizado</h2>
          <p className="muted small">Toca un tramo para ver en el mapa las rutas alternativas y las indicaciones.</p>
          <ol className="itin">
            <li className="itin-ab"><span className="itin-mark">A</span><div><strong>{start.label}</strong><p className="muted small">{start.address}, {start.zone} · salida {store.hm(cfg.depart)}</p></div></li>
            {legsAll.map((lg, i) => {
              const isEnd = i === opt.legs.length, l = opt.legs[i];
              return [
                <li key={'leg' + i}><button type="button" className={'itin-leg' + (L.leg === i ? ' is-on' : '')} aria-pressed={L.leg === i} onClick={() => setLab({ leg: L.leg === i ? null : i, alt: 0 })}><Icon name="nav" /><span>Tramo {i + 1}: {Math.round(lg.travel)} min · {lg.km.toFixed(1)} km</span><Icon name="chevron" /></button></li>,
                isEnd ? <li key="b" className="itin-ab"><span className="itin-mark itin-b">B</span><div><strong>{end.label}</strong><p className="muted small">{end.address}, {end.zone} · llegada {store.hm(opt.finish)}</p></div></li>
                  : <li key={'st' + i} className={'itin-stop' + (done.has(l.stop.id) ? ' is-done' : '')}><span className={'itin-num' + (l.late > 0.5 ? ' is-late' : '')}>{i + 1}</span><div><strong>{l.stop.label}</strong> {l.stop.a ? <><Chip status={l.stop.a.status} /> <AssignTag a={l.stop.a} /></> : null}
                    <p className="muted small">{l.stop.a ? l.stop.a.address + ', ' + l.stop.a.zone : l.stop.address || ''}</p>
                    <p className="small">Franja {l.stop.slot} · llega <strong>{store.hm(l.arrive)}</strong>{l.wait > 0.5 ? ` · espera ${Math.round(l.wait)} min` : ''} · atención {store.hm(l.start)}–{store.hm(l.finish)}</p>
                    {l.late > 0.5 ? <p className="small text-red"><Icon name="alert" />Llega {Math.round(l.late)} min tarde a su franja</p> : null}</div></li>
              ];
            })}
          </ol>
        </section>
        <section className="card alts">
          {focus ? (
            <>
              <div className="map-head"><h2 className="card-title"><Icon name="layers" />Tramo {L.leg! + 1}: rutas para el mismo destino</h2><Button size="sm" icon="x" onClick={() => setLab({ leg: null })}>Cerrar</Button></div>
              <p className="muted small">De {placeName(data, focus.from) || (opt.legs[L.leg! - 1] ? opt.legs[L.leg! - 1].stop.label : 'la parada anterior')} a {focus.name}, saliendo a las {store.hm(focus.depart)}. Se comparan caminos distintos con el tráfico de esa hora y se elige el más rápido.</p>
              {alts ? <div className="alt-list">{alts.map((p: Alternative, i: number) => (
                <button key={i} type="button" className={'alt' + (altSel === i ? ' is-on' : '')} aria-pressed={altSel === i} onClick={() => setLab({ alt: i })}>
                  <span className="alt-swatch" style={{ background: altColor(i, altSel) }} aria-hidden="true" />
                  <span className="alt-main"><strong>{i === 0 ? 'Recomendada' : 'Alternativa ' + i} · {Math.round(p.minutes)} min</strong><span className="small">{p.km.toFixed(1)} km · por {p.via.join(' y ')}</span></span>
                  <span className="alt-side">{lvTag(p.level)}{i ? <span className="small muted">+{Math.round(p.minutes - alts[0].minutes)} min</span> : null}</span>
                </button>))}</div> : <p className="muted small">Buscando caminos…</p>}
              {dirs ? <><h3 className="sub-title"><Icon name="nav" />Indicaciones · {altSel === 0 ? 'recomendada' : 'alternativa ' + altSel}</h3>
                <ol className="dirs">{dirs.map((d, i) => <li key={i}><Icon name={d.icon} /><span>{d.text}</span>{d.m ? <span className="muted small">{metersText(d.m)}</span> : null}</li>)}</ol></> : null}
            </>
          ) : <><h2 className="card-title"><Icon name="layers" />Rutas alternativas</h2><Empty title="Elige un tramo" text="Toca un tramo del itinerario o una línea del mapa para comparar caminos y ver las indicaciones giro a giro." icon="nav" /></>}
        </section>
      </div>
      <Method ms={ms} n={stops.length} />
    </>
  );
}

const placeName = (data: ReturnType<typeof useHub>['data'], n: number) => Object.values(data.PLACES).find((x) => x.node === n)?.label ?? null;

function EvalCard({ EV, current, opt }: { EV: Eval; current: RouteResult<LabStop> | null; opt: RouteResult<LabStop> | null }) {
  const { store } = useHub();
  const c = useContractor();
  const L = useUi((s) => s.lab);
  if (L.scenario !== 'hub') return null;
  const cands = mine(store, c).filter((a) => !['Cancelada', 'Realizada', 'En camino'].includes(a.status)).sort((x, y) => x.name.localeCompare(y.name))
    .map((a) => [a.id, `${a.name} · ${a.status} · ${a.date ? dayLabel(a.date, store.today) + ' ' + a.slot : 'sin fecha'}${a.crew ? ' · Cuadrilla ' + a.crew : ''}`] as [string, string]);
  const clear = () => setLab({ evalId: null, evalSlot: null });
  const apply = () => {
    const a = store.find(L.evalId!);
    try {
      store.actions.reprogramToCrew(L.evalId!, L.day!, L.evalSlot!, L.crew);
      toast(a.name + ' reprogramada a ' + dayLabel(L.day!, store.today) + ' · ' + L.evalSlot + ' (Cuadrilla ' + L.crew + '). Se avisó al cliente por WhatsApp.');
      clear();
    } catch (e) { toast((e as Error).message, 'error'); }
  };
  const v = EV.v, d4 = EV.n === 4;
  return (
    <section className="card eval-card" aria-labelledby="eval-title">
      <h2 id="eval-title" className="card-title"><Icon name="calendar" />Evaluar reprogramación en esta ruta</h2>
      <p className="muted small">Elige una cita y una franja de <strong>{dayLabel(L.day!, store.today)}</strong> para ver si cabe en la ruta de la <strong>Cuadrilla {L.crew}</strong>. Regla: la visita va del día 1 al 3 desde la solicitud; el día 4 solo si cae dentro del recorrido ya programado, sin retrasar a nadie y con un desvío de 25 min como máximo.</p>
      <div className="eval-row">
        <Field label="Cita"><Select id="ev-id" options={[['', 'Elige una cita…'], ...cands]} value={L.evalId || ''} onChange={(x) => setLab({ evalId: x || null, leg: null })} /></Field>
        <Field label="Nueva franja"><Select id="ev-slot" options={[['', 'Elige una franja…'], ...slotsFor(L.day!)]} value={L.evalSlot || ''} onChange={(x) => setLab({ evalSlot: x || null, leg: null })} /></Field>
      </div>
      {v ? (v.ok ? (
        <>
          <div className="verdict is-ok"><Icon name="check" /><div><strong>Sí cabe en la ruta</strong>{v.role === 'apoyo' ? ' (como apoyo: no es la zona de esta cuadrilla)' : ''} · día {EV.n} desde la solicitud{d4 ? ' (excepción del día 4: cae dentro del recorrido)' : ''}.<br />Desvío: <strong>+{Math.round(v.detour!)} min</strong> de manejo · llegaría a las <strong>{store.hm(v.eta!)}</strong>{v.start! - v.eta! > 1 ? <> y atendería desde las <strong>{store.hm(v.start!)}</strong></> : null} · nadie llega tarde. En el mapa la visita aparece con el pin azul.</div></div>
          <div className="btn-row"><Button variant="primary" icon="calendar" onClick={apply}>Aplicar reprogramación</Button><Button icon="x" onClick={clear}>Limpiar</Button></div>
        </>
      ) : (
        <>
          <div className={'verdict' + (v.same ? '' : ' is-no')}><Icon name={v.same ? 'info' : 'alert'} /><div><strong>{v.same ? 'Sin cambios' : 'No se reprograma'}</strong>: {(v.reason || '').charAt(0).toLowerCase() + (v.reason || '').slice(1)}.{d4 && !v.same ? ' El técnico mantiene la visita ya programada.' : ''}</div></div>
          <div className="btn-row"><Button icon="x" onClick={clear}>Limpiar</Button></div>
        </>
      )) : null}
      {v && v.ok && current && opt ? <p className="small muted">Ruta actual: {Math.round(current.travel)} min · {current.km.toFixed(1)} km · llega a B {store.hm(current.finish)} → con la visita: {Math.round(opt.travel)} min · {opt.km.toFixed(1)} km · llega a B {store.hm(opt.finish)}.</p> : null}
    </section>
  );
}

function AllCrews() {
  const { store, data, routing, worker, version } = useHub();
  const c = useContractor();
  const L = useUi((s) => s.lab);
  const full = useUi((s) => s.mapFull) === 'lab-all';
  const cfg = store.state.routeCfg[c];
  const o = store.options(c);
  const key = ['todas', version, c, L.day, JSON.stringify(cfg)].join('|');
  const res = useAsync(key, () => Promise.all(CREWS.map(async (k) => { const stops = labStops(store, data, c, { ...L, scenario: 'hub' }, k); return { crew: k, stops, r: await worker.optimize(stops, o) }; })));
  if (!res.value || res.key !== key) return <div className="loading" role="status"><span className="spinner" aria-hidden="true" /><p>Calculando las rutas…</p></div>;
  const routes = res.value;
  const any = routes.some((x) => x.stops.length);
  const sig = ['todas', c, L.day, cfg.start, cfg.end].join('|');
  return (
    <>
      <MapCard k="lab-all" title={'Rutas de todas las cuadrillas · ' + dayLabel(L.day!, store.today)} mapTime={cfg.depart} crews={CREWS.map((k) => 'Cuadrilla ' + k)}>
        <MapView D={data} R={routing} height={full ? 'calc(100vh - 150px)' : '70vh'} label="Rutas de todas las cuadrillas" sig={sig}
          draw={(ctx) => {
            ctx.districts();
            if (L.traffic) ctx.traffic(cfg.depart, cfg.cond);
            CREWS.forEach((k, i) => ctx.zone(CREW_ZONES[c][k], CREW_COLORS[i], 'Cuadrilla ' + k));
            routes.forEach((x, i) => { if (x.stops.length) ctx.route(o, x.r, cfg.cond, { color: CREW_COLORS[i], pinColor: CREW_COLORS[i], tips: false, onLeg: () => toRoute(x.crew, true) }); });
            if (!any) ctx.districtBounds();
          }} />
      </MapCard>
      <div className="crew-grid">
        {routes.map((x, i) => (
          <section key={x.crew} className="card crew-card">
            <h3 className="card-title"><span className="crew-dot" style={{ background: CREW_COLORS[i] }} />Cuadrilla {x.crew}</h3>
            {x.stops.length ? <><p><strong>{x.r.legs.length}</strong> visitas · {Math.round(x.r.travel)} min · {x.r.km.toFixed(1)} km</p><p className="muted small">Salida {store.hm(cfg.depart)} · llega a B {store.hm(x.r.finish)}</p>
              <ol className="crew-order">{x.r.legs.map((l) => <li key={l.stop.id}>{l.stop.label} <span className="muted small">{l.stop.slot} · llega {store.hm(l.arrive)}</span></li>)}</ol></> : <p className="muted">Sin visitas asignadas.</p>}
            <Button size="sm" icon="map" onClick={() => toRoute(x.crew, true)}>Ver esta ruta</Button>
          </section>
        ))}
      </div>
    </>
  );
}

function Method({ ms, n }: { ms: number; n: number }) {
  const { data } = useHub();
  return (
    <details className="card method">
      <summary><Icon name="info" />Cómo funciona el sistema de rutas</summary>
      <ul className="small">
        <li><strong>Calles reales:</strong> {data.graph.nodes.length.toLocaleString('es-PE')} intersecciones y {data.graph.edges.length.toLocaleString('es-PE')} tramos de las avenidas y calles principales de los 23 distritos de cobertura tomados de OpenStreetMap, con nombre, tipo de vía y sentido de circulación (se respetan las calles de un solo sentido).</li>
        <li><strong>Tráfico:</strong> el tiempo de cada tramo es su tiempo a flujo libre multiplicado por un factor que cambia con la hora (horas punta 7:00–9:00 y 17:30–19:30, y mediodía), el tipo de vía (las avenidas se congestionan más que las calles) y eventos como lluvia, obras o accidentes.</li>
        <li><strong>Camino más rápido entre dos puntos:</strong> Dijkstra dependiente del tiempo; cada tramo se evalúa a la hora en que el motorizado pasa por él.</li>
        <li><strong>Rutas alternativas:</strong> tras encontrar la más rápida se encarecen sus tramos y se vuelve a buscar; se descartan las que repiten más del 72 % del recorrido.</li>
        <li><strong>Orden de visitas de A a B:</strong> programación dinámica (Held–Karp) con ventanas horarias. Primero minimiza la llegada fuera de franja, luego la hora de llegada a B y luego el tiempo de manejo ({n} visitas, {Math.round(ms)} ms).</li>
        <li><strong>Reprogramaciones:</strong> antes de aceptar un horario se inserta la visita en la ruta y se verifica que nadie llegue tarde. El día 4 solo se acepta si cae dentro del recorrido ya programado y el desvío no supera 25 min.</li>
        <li><strong>Datos del mapa:</strong> el tráfico es un modelo estimado por hora y tipo de vía; el mapa base es de OpenFreeMap con datos de OpenStreetMap.</li>
      </ul>
    </details>
  );
}
