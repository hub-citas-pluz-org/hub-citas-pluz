/* Espacio del técnico (pensado para celular, 390 px). No muestra DNI ni documentos.
 * La cuadrilla viene de la cuenta con la que inició sesión. */
import { useRef } from 'react';
import { useHub } from '../../app/domain';
import { useLogout } from '../../app/Shell';
import { useSession } from '../../app/session';
import { setTech, useUi } from '../../app/ui-state';
import { MapLegend } from '../../components/domain/Legend';
import { Button } from '../../components/ui/Button';
import { Chip, Tag } from '../../components/ui/Chip';
import { Empty } from '../../components/ui/Empty';
import { Field } from '../../components/ui/Field';
import { Icon, type IconName } from '../../components/ui/Icon';
import { Logo } from '../../components/ui/Logo';
import { toast } from '../../components/ui/Toast';
import { UserMenu } from '../../components/ui/UserMenu';
import { CONTRACTORS } from '../../lib/data/constants';
import { MapView, type MapHandle } from '../../lib/geo/MapView';
import { altColor } from '../../lib/geo/map-layers';
import type { Leg, RouteResult } from '../../lib/routing/engine';
import type { ApptStop } from '../../lib/rules/types';
import { cap, dateLong, metersText } from '../../lib/utils/format';
import { useAsync } from '../../lib/utils/use-async';
import { ShareLocation } from './ShareLocation';

const CAN_GO = ['Confirmada', 'Recordada', 'Reprogramada'];
const DONE = ['Realizada', 'Cliente ausente'];

export default function TecnicoApp() {
  const { store } = useHub();
  const account = useSession((s) => s.account)!;
  const logout = useLogout();
  const T = useUi((s) => s.tech);
  const contractor = account.contractor ?? 'A', crew = account.crew ?? '1';
  const r = store.route(contractor, crew, store.today);
  const open = T.open ? r.legs.find((l) => l.stop.id === T.open) : undefined;
  const pending = r.legs.filter((l) => !DONE.includes(l.stop.a.status)).length;
  return (
    <div className="tech-page">
      <div className="tech-frame">
        <ShareLocation contractor={contractor} crew={crew} />
        <header className="tech-head">
          <div className="tech-top"><Logo sub="Espacio técnico" /><UserMenu name={account.name} detail={account.user} onLogout={logout} /></div>
          <h1>Ruta de hoy</h1>
          <p className="tech-date">{cap(dateLong(store.today))} · <strong>{r.legs.length} {r.legs.length === 1 ? 'visita' : 'visitas'}</strong>{r.legs.length ? ` · ${pending} por atender` : ''}</p>
          <p className="small tech-crew-label">{CONTRACTORS[contractor]} · Cuadrilla {crew} · {store.zoneName(contractor, crew)}</p>
          {open ? null : (
            <div className="seg" role="tablist" aria-label="Vista">
              <button type="button" role="tab" className={'seg-btn' + (T.tab === 'lista' ? ' is-on' : '')} aria-selected={T.tab === 'lista'} onClick={() => setTech({ tab: 'lista' })}><Icon name="list" />Lista</button>
              <button type="button" role="tab" className={'seg-btn' + (T.tab === 'mapa' ? ' is-on' : '')} aria-selected={T.tab === 'mapa'} onClick={() => setTech({ tab: 'mapa' })}><Icon name="map" />Mapa</button>
            </div>
          )}
        </header>
        <main id="main" className="tech-body" tabIndex={-1}>
          {open ? <Detail l={open} r={r} contractor={contractor} /> : T.tab === 'mapa' ? <MapTab r={r} contractor={contractor} crew={crew} /> : <ListTab r={r} contractor={contractor} />}
        </main>
      </div>
    </div>
  );
}

const openVisit = (id: string) => { setTech({ open: id, howto: false, alt: 0 }); window.scrollTo(0, 0); };

function ListTab({ r, contractor }: { r: RouteResult<ApptStop>; contractor: 'A' | 'B' }) {
  const { store, data } = useHub();
  const cfg = store.state.routeCfg[contractor];
  if (!r.legs.length) return <Empty title="Sin visitas asignadas hoy" text="Cuando el contratista te asigne una cita, aparecerá aquí al instante." icon="route" />;
  return (
    <>
      <p className="muted small tech-note"><Icon name="route" />Orden de ruta optimizado con tráfico. Salida de {data.PLACES[cfg.start].label} a las {store.hm(cfg.depart)}; fin en {data.PLACES[cfg.end].label} ≈ {store.hm(r.finish)}.</p>
      <ol className="visit-list">
        {r.legs.map((l, i) => {
          const a = l.stop.a, done = DONE.includes(a.status);
          return (
            <li key={a.id}>
              <button type="button" className={'visit-card' + (done ? ' is-done' : '')} onClick={() => openVisit(a.id)} aria-label={`Visita ${i + 1}: ${a.address}, ${a.zone}, ${a.slot}, ${a.status}`}>
                <span className="visit-num">{i + 1}</span>
                <span className="visit-main">
                  <span className="visit-slot"><Icon name="clock" />{a.slot}</span>
                  <span className="visit-addr">{a.address}</span>
                  <span className="muted small">{a.zone}{done ? '' : ` · llegada estimada ${store.hm(l.arrive)}`}</span>
                  <span><Chip status={a.status} />{a.arrived && a.status === 'En camino' ? <> <Tag tone="blue">En el predio</Tag></> : null}</span>
                </span>
                <Icon name="chevron" />
              </button>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function MapTab({ r, contractor, crew }: { r: RouteResult<ApptStop>; contractor: 'A' | 'B'; crew: string }) {
  const { store, data, routing } = useHub();
  const mapRef = useRef<MapHandle>(null);
  if (!r.legs.length) return <Empty title="Sin ruta para hoy" text="No tienes visitas asignadas." icon="map" />;
  const cfg = store.state.routeCfg[contractor];
  const o = store.options(contractor);
  const done = new Set(r.legs.filter((l) => DONE.includes(l.stop.a.status)).map((l) => l.stop.id));
  return (
    <>
      <div className="tech-map-wrap">
        <MapView ref={mapRef} D={data} R={routing} height="60vh" label="Mapa de la ruta de hoy" sig={['tech', contractor, crew, r.legs.map((l) => l.stop.id).join(','), cfg.start, cfg.end].join('|')}
          draw={(c) => c.route(o, r, cfg.cond, { doneIds: done })} />
      </div>
      <Button variant="primary" block icon="play" onClick={() => mapRef.current?.animate()}>Simular mi recorrido</Button>
      <MapLegend traffic={false} />
      <ol className="eta-list">
        <li><span className="itin-mark">A</span>{data.PLACES[cfg.start].label} · salida {store.hm(cfg.depart)}</li>
        {r.legs.map((l, i) => <li key={l.stop.id}><span className="itin-num">{i + 1}</span><button type="button" className="link-btn" onClick={() => openVisit(l.stop.id)}>{l.stop.a.address}</button> · {l.stop.slot} · llega {store.hm(l.arrive)}</li>)}
        <li><span className="itin-mark">B</span>{data.PLACES[cfg.end].label} · {store.hm(r.finish)}</li>
      </ol>
    </>
  );
}

function HowTo({ l, i, contractor }: { l: Leg<ApptStop>; i: number; contractor: 'A' | 'B' }) {
  const { store, data, routing, worker } = useHub();
  const altSel = useUi((s) => s.tech.alt);
  const cfg = store.state.routeCfg[contractor];
  const a = l.stop.a;
  const key = ['how', a.id, l.from, l.depart, JSON.stringify(cfg.cond)].join('|');
  const alts = useAsync(key, () => worker.alternatives(l.from, l.stop.n, l.depart, cfg.cond));
  const list = alts.key === key ? alts.value : null;
  const sel = list && altSel < list.length ? altSel : 0;
  const dKey = list && list[sel] ? key + '|' + sel : 'none';
  const dirs = useAsync(dKey, async () => (list && list[sel] ? worker.directions(list[sel].steps) : null));
  const fromName = Object.values(data.PLACES).find((p) => p.node === l.from);
  return (
    <section className="howto" aria-label="Cómo llegar">
      <h2 className="sub-title"><Icon name="nav" />Cómo llegar</h2>
      <p className="small muted">Desde {fromName ? fromName.label : 'la visita anterior'} · salida {store.hm(l.depart)} · tráfico estimado a esa hora.</p>
      {list ? (
        <>
          <div className="tech-map-wrap">
            <MapView D={data} R={routing} height="46vh" label={'Cómo llegar a ' + a.address} sig={['how', a.id, l.from].join('|')}
              draw={(c) => {
                c.alts(list, sel, (k) => setTech({ alt: k }));
                c.pin(c.ll(l.from), fromName ? 'A' : '●', 'pin-ab', { tip: fromName ? fromName.label : 'Visita anterior', z: 600 });
                c.pin(c.ll(l.stop.n), String(i + 1), 'pin-stop is-focus', { tip: a.address, z: 700 });
              }} />
          </div>
          <div className="alt-list">
            {list.map((p, k) => (
              <button key={k} type="button" className={'alt' + (sel === k ? ' is-on' : '')} aria-pressed={sel === k} onClick={() => setTech({ alt: k })}>
                <span className="alt-swatch" style={{ background: altColor(k, sel) }} aria-hidden="true" />
                <span className="alt-main"><strong>{k === 0 ? 'Más rápida' : 'Alternativa ' + k} · {Math.round(p.minutes)} min</strong><span className="small">{p.km.toFixed(1)} km · por {p.via.join(' y ')}</span></span>
                <span className="alt-side"><Tag tone={p.level.key === 'fluido' ? 'green' : p.level.key === 'moderado' ? 'amber' : 'red'}>{p.level.label}</Tag></span>
              </button>
            ))}
          </div>
          <h3 className="sub-title"><Icon name="nav" />Indicaciones</h3>
          <ol className="dirs">{(dirs.key === dKey && dirs.value ? dirs.value : []).map((d, k) => <li key={k}><Icon name={d.icon} /><span>{d.text}</span>{d.m ? <span className="muted small">{metersText(d.m)}</span> : null}</li>)}</ol>
        </>
      ) : <div className="loading" role="status"><span className="spinner" aria-hidden="true" /><p>Buscando caminos…</p></div>}
    </section>
  );
}

function Detail({ l, r, contractor }: { l: Leg<ApptStop>; r: RouteResult<ApptStop>; contractor: 'A' | 'B' }) {
  const { store } = useHub();
  const T = useUi((s) => s.tech);
  const a = l.stop.a, i = r.legs.indexOf(l);
  const done = DONE.includes(a.status);
  const res = T.result[a.id] || '';
  const run = (fn: () => void, ok: string) => { try { fn(); toast(ok); } catch (e) { toast((e as Error).message, 'error'); } };
  const onWay = a.status === 'En camino';
  return (
    <>
      <Button size="sm" className="back-btn" icon="back" onClick={() => setTech({ open: null, howto: false })}>Volver a la ruta</Button>
      <article className="visit-detail">
        <p className="muted small">Visita {i + 1} de {r.legs.length} · {a.id}</p>
        <h2>{a.address}</h2>
        <p>{a.zone} · <strong>{a.slot}</strong></p>
        <p><Chip status={a.status} />{a.arrived && onWay ? <> <Tag tone="blue">En el predio</Tag></> : null}</p>
        <dl className="dl dl-compact">
          <div className="dl-row"><dt>Cliente</dt><dd>{a.name}</dd></div>
          <div className="dl-row"><dt>Teléfono</dt><dd className="mono">{a.phone}</dd></div>
          {a.representative ? <div className="dl-row"><dt>Representante</dt><dd>{a.representative}</dd></div> : null}
          {done ? null : <div className="dl-row"><dt>Llegada estimada</dt><dd>{store.hm(l.arrive)} ({Math.round(l.travel)} min de viaje)</dd></div>}
        </dl>
        {a.status === 'Franja ofrecida' ? <p className="note small"><Icon name="info" /><span>El cliente aún no confirma esta franja.</span></p> : null}
        <div className="action-grid">
          <a className="btn btn-ghost" href={'tel:+51' + a.phone.replace(/\D/g, '')}><Icon name="phone" /><span>Llamar</span></a>
          <Button icon="nav" on={T.howto} aria-expanded={T.howto} onClick={() => setTech({ howto: !T.howto, alt: 0 })}>Cómo llegar</Button>
          <Button variant="primary" icon="route" disabled={!CAN_GO.includes(a.status)} onClick={() => run(() => store.actions.onTheWay(a.id), 'Estado «En camino». El cliente recibió la hora estimada; Pluz y el contratista lo ven.')}>Voy en camino</Button>
          <Button variant="primary" icon="arrive" disabled={!(onWay && !a.arrived)} onClick={() => run(() => store.actions.arrived(a.id), 'Llegada registrada.')}>Llegué</Button>
        </div>
        {T.howto ? <HowTo l={l} i={i} contractor={contractor} /> : null}
        <section className="result" aria-labelledby="res-title">
          <h2 id="res-title" className="sub-title"><Icon name="flag" />Resultado de la visita</h2>
          {done ? (
            <><p><Chip status={a.status} />{a.comment ? <><br /><span className="small">Comentario: {a.comment}</span></> : null}</p><p className="muted small">Resultado guardado. Pluz y el contratista ya lo ven.</p></>
          ) : (
            <>
              <fieldset className="radio-cards" disabled={!onWay}>
                <legend className="sr-only">Resultado</legend>
                {([['presente', 'Cliente presente', 'user'], ['representante', 'Representante', 'team'], ['ausente', 'Cliente ausente', 'x']] as [string, string, IconName][]).map(([k, label, ic]) => (
                  <label key={k} className={'radio-card' + (res === k ? ' is-on' : '')}>
                    <input type="radio" name={'res-' + a.id} value={k} checked={res === k} onChange={() => setTech({ result: { ...T.result, [a.id]: k } })} />
                    <Icon name={ic} /><span>{label}</span>
                  </label>
                ))}
              </fieldset>
              <Field label="Comentario (opcional)">
                <textarea id="tech-comment" className="input" rows={3} disabled={!onWay} placeholder="Ej.: medidor en el muro lateral" value={T.comment[a.id] || ''} onChange={(e) => setTech({ comment: { ...T.comment, [a.id]: e.target.value } })} />
              </Field>
              {onWay ? null : <p className="muted small">Marca «Voy en camino» para registrar el resultado.</p>}
              <Button variant="primary" block icon="check" disabled={!onWay || !res} onClick={() => run(() => store.actions.saveResult(a.id, res, (T.comment[a.id] || '').trim()), 'Resultado guardado.')}>Guardar</Button>
            </>
          )}
        </section>
      </article>
    </>
  );
}
