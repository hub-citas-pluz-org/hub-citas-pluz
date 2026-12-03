/* Espacio del contratista (planificador). Aquí nunca se muestra DNI ni documentos del cliente:
 * solo nombre, teléfono, dirección, franja y estado. */
import { useEffect } from 'react';
import { useHub } from '../../app/domain';
import { PageHead, Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { setLab, setUi, useUi } from '../../app/ui-state';
import { AssignTag } from '../../components/domain/AssignTag';
import { Chip, Tag } from '../../components/ui/Chip';
import { Empty } from '../../components/ui/Empty';
import { Field, Select } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { Button } from '../../components/ui/Button';
import { toast } from '../../components/ui/Toast';
import { dow, slotsFor } from '../../lib/data/calendar';
import { CONTRACTORS, CREW_DAY_CAPACITY, CREW_SLOT_CAPACITY, CREWS, SUPPORT_DETOUR, SUPPORT_KM, ZONES, type ContractorId } from '../../lib/data/constants';
import { CREW_COLORS } from '../../lib/geo/map-layers';
import type { Change } from '../../lib/rules/types';
import { dayLabel, stamp } from '../../lib/utils/format';
import { LOCKED, mine, newCount, workdays } from './common';
import { Rutas } from './Rutas';

export function useContractor(): ContractorId {
  return useSession((s) => s.account?.contractor) ?? 'A';
}

export default function ContratistaApp() {
  const { store } = useHub();
  const c = useContractor();
  const page = useUi((s) => s.contraPage);
  const agendaDay = useUi((s) => s.agendaDay);
  const labDay = useUi((s) => s.lab.day);
  useEffect(() => {
    if (!agendaDay) setUi({ agendaDay: store.today });
    if (!labDay) setLab({ day: store.today });
  }, [agendaDay, labDay, store.today]);
  if (!agendaDay || !labDay) return null;
  const n = newCount(store, c);
  const items = [
    { key: 'agenda', label: 'Agenda', icon: 'calendar' as const },
    { key: 'cambios', label: 'Cambios', icon: 'refresh' as const, badge: n || '' },
    { key: 'cuadrillas', label: 'Cuadrillas', icon: 'team' as const },
    { key: 'rutas', label: 'Rutas', icon: 'route' as const }
  ];
  const go = (k: string) => { if (page === 'cambios' && k !== 'cambios') store.markSeen(c); setUi({ contraPage: k }); };
  const body = { agenda: <Agenda />, cambios: <Cambios />, cuadrillas: <Cuadrillas />, rutas: <Rutas /> }[page] ?? <Agenda />;
  return <Shell items={items} current={page} onGo={go} space={CONTRACTORS[c]}>{body}</Shell>;
}

function DayTabs({ current, onPick }: { current: string; onPick: (d: string) => void }) {
  const { store } = useHub();
  const c = useContractor();
  return (
    <div className="day-tabs" role="tablist" aria-label="Día">
      {workdays(store.today).map((d) => {
        const n = mine(store, c).filter((a) => a.date === d && a.status !== 'Pendiente de contacto').length;
        return (
          <button key={d} type="button" role="tab" className={'day-tab' + (current === d ? ' is-on' : '')} aria-selected={current === d} onClick={() => onPick(d)}>
            <span>{dayLabel(d, store.today)}</span><span className="small muted">{dow(d) === 6 ? '08:00–14:00' : '08:00–18:00'} · {n} citas</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Agenda ---------- */
function Agenda() {
  const { store } = useHub();
  const c = useContractor();
  const day = useUi((s) => s.agendaDay)!;
  const zone = useUi((s) => s.agendaZone);
  const list = mine(store, c).filter((a) => a.date === day && a.status !== 'Pendiente de contacto' && (!zone || a.zone === zone));
  const unassigned = list.filter((a) => !a.crew && !LOCKED.includes(a.status)).length;
  const slots = slotsFor(day);
  const assign = (id: string, v: string) => {
    try {
      const f = store.actions.assignCrew(id, v);
      const a = store.find(id);
      if (v === 'auto') toast(a.crew ? 'Asignación automática: Cuadrilla ' + a.crew + (f && f.role === 'apoyo' ? ' (apoyo de la zona más cercana)' : ' (su zona)') + '.' : 'Ninguna cuadrilla puede atenderla sin alejarse: requiere reprogramar.', a.crew ? 'ok' : 'error');
      else toast(v ? 'Asignada manualmente a Cuadrilla ' + v + '. El técnico ya la ve en su ruta.' : 'Cuadrilla desasignada.');
    } catch (e) { toast((e as Error).message, 'error'); }
  };
  return (
    <>
      <PageHead title="Agenda" sub={`${CONTRACTORS[c]} · lunes a viernes 8:00–18:00, sábado 8:00–14:00. La cuadrilla se asigna sola por zona; si está llena, apoya la más cercana sin alejarse. Puedes cambiarla manualmente.`} />
      <DayTabs current={day} onPick={(d) => setUi({ agendaDay: d })} />
      <div className="toolbar">
        <Field label="Zona"><Select id="ag-zone" options={[['', 'Todas las zonas'], ...ZONES]} value={zone} onChange={(v) => setUi({ agendaZone: v })} /></Field>
        <p className="muted small" aria-live="polite">{list.length} citas · {unassigned ? <strong className="text-amber">{unassigned} sin cuadrilla</strong> : 'todas asignadas'}</p>
      </div>
      {slots.map((slot) => {
        const inSlot = list.filter((a) => a.slot === slot);
        if (!inSlot.length) return <section key={slot} className="slot-group is-empty"><h2 className="slot-title"><Icon name="clock" />{slot}</h2><p className="muted small">Sin citas en esta franja.</p></section>;
        return (
          <section key={slot} className="slot-group">
            <h2 className="slot-title"><Icon name="clock" />{slot} <span className="muted small">{inSlot.length} citas</span></h2>
            {ZONES.filter((z) => inSlot.some((a) => a.zone === z)).map((z) => (
              <div key={z}>
                <h3 className="zone-title"><Icon name="pin" />{z}</h3>
                <div className="card table-wrap"><table className="table">
                  <thead><tr><th scope="col">Franja</th><th scope="col">Zona</th><th scope="col">Dirección</th><th scope="col">Nombre</th><th scope="col">Teléfono</th><th scope="col">Estado</th><th scope="col">Cuadrilla</th></tr></thead>
                  <tbody>
                    {inSlot.filter((a) => a.zone === z).map((a) => (
                      <tr key={a.id}>
                        <td className="nowrap">{a.slot}</td><td>{a.zone}</td><td>{a.address}</td>
                        <td><strong>{a.name}</strong>{a.representative ? <><br /><span className="muted small">Representante: {a.representative}</span></> : null}</td>
                        <td className="mono nowrap">{a.phone}</td><td><Chip status={a.status} /></td>
                        <td className="assign-cell">
                          <Select id={'crew-' + a.id} aria-label={'Cuadrilla para ' + a.name} disabled={LOCKED.includes(a.status)} value={a.crew || ''} onChange={(v) => assign(a.id, v)}
                            options={[['', 'Sin asignar'], ['auto', 'Asignar automáticamente'], ...CREWS.map((k) => [k, 'Cuadrilla ' + k + ' · ' + store.zoneName(c, k)] as [string, string])]} />
                          <div><AssignTag a={a} /></div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
              </div>
            ))}
          </section>
        );
      })}
      {!slots.length ? <Empty title="Domingo sin visitas" text="Elige otro día." /> : null}
    </>
  );
}

/* ---------- Cambios ---------- */
const KINDS: [string, string][] = [['todos', 'Todos'], ['confirmacion', 'Confirmaciones'], ['reprogramacion', 'Reprogramaciones'], ['cancelacion', 'Cancelaciones'], ['campo', 'Campo'], ['asignacion', 'Asignaciones'], ['contacto', 'Contacto']];
const KIND_LABEL: Record<string, string> = { confirmacion: 'Confirmación', reprogramacion: 'Reprogramación', cancelacion: 'Cancelación', campo: 'Campo', asignacion: 'Asignación', contacto: 'Contacto' };

function Cambios() {
  const { store } = useHub();
  const c = useContractor();
  const feed = useUi((s) => s.feed);
  const seen = store.state.lastSeen[c];
  const list = store.state.changes.filter((x) => x.contractor === c && (feed === 'todos' || x.kind === feed));
  const fresh = newCount(store, c);
  return (
    <>
      <PageHead title="Cambios" sub="Confirmaciones, reprogramaciones y cancelaciones recientes de tus citas." actions={fresh ? <Button icon="check" onClick={() => store.markSeen(c)}>Marcar como vistos</Button> : null} />
      <div className="chips-row" role="group" aria-label="Filtrar cambios">
        {KINDS.map(([k, l]) => <button key={k} type="button" className={'filter-chip' + (feed === k ? ' is-on' : '')} aria-pressed={feed === k} onClick={() => setUi({ feed: k })}>{l}</button>)}
      </div>
      <div className="card"><ul className="feed">
        {list.length ? list.map((x) => <ChangeItem key={x.seq} c={x} isNew={x.seq > seen} />) : <li><Empty title="Sin cambios" text="No hay movimientos con este filtro." icon="refresh" /></li>}
      </ul></div>
    </>
  );
}

function ChangeItem({ c, isNew }: { c: Change; isNew: boolean }) {
  const { store } = useHub();
  const a = store.find(c.id);
  return (
    <li className={'feed-item' + (isNew ? ' is-new' : '')}>
      <span className={'feed-dot k-' + c.kind} aria-hidden="true" />
      <div className="feed-main">
        <p>{isNew ? <><Tag tone="teal">Nuevo</Tag> </> : null}<span className="kind-label">{KIND_LABEL[c.kind]}</span> · <strong>{a.name}</strong></p>
        <p>{c.text}</p>
        <p className="muted small">{c.actor} · {stamp(c.at)} · {a.id} · {a.zone}{a.date ? ' · ' + dayLabel(a.date, store.today) + ' ' + a.slot : ''}</p>
      </div>
      <div><Chip status={a.status} /></div>
    </li>
  );
}

/* ---------- Cuadrillas ---------- */
export const toRoute = (crew: string, fromRoutes = false) => {
  setUi((s) => ({ contraPage: 'rutas', mapFull: null, lab: { ...s.lab, crew, scenario: 'hub', view: 'una', leg: null, day: fromRoutes ? s.lab.day : s.agendaDay } }));
  window.scrollTo(0, 0);
};

function Cuadrillas() {
  const { store } = useHub();
  const c = useContractor();
  const day = useUi((s) => s.agendaDay)!;
  const slots = slotsFor(day);
  const list = mine(store, c).filter((a) => a.date === day && !['Pendiente de contacto', 'Cancelada'].includes(a.status));
  const cfg = store.state.routeCfg[c];
  return (
    <>
      <PageHead title="Cuadrillas" sub={`Cada cuadrilla trabaja una zona. Capacidad: ${CREW_SLOT_CAPACITY} visitas por franja y ${CREW_DAY_CAPACITY} por día. Si su zona se llena, apoya la cuadrilla más cercana (zona a ${SUPPORT_KM} km o menos y desvío de ${SUPPORT_DETOUR} min o menos).`} />
      <DayTabs current={day} onPick={(d) => setUi({ agendaDay: d })} />
      <div className="card table-wrap"><table className="table table-matrix">
        <thead><tr><th scope="col">Cuadrilla</th>{slots.map((s) => <th key={s} scope="col">{s}</th>)}<th scope="col">Total</th></tr></thead>
        <tbody>
          {CREWS.map((k) => {
            const mineC = list.filter((a) => a.crew === k);
            return (
              <tr key={k}><th scope="row">Cuadrilla {k}<br /><span className="muted small">{store.zoneName(c, k)}</span></th>
                {slots.map((s) => { const n = mineC.filter((a) => a.slot === s).length; return <td key={s}><span className={'cell-count' + (n >= CREW_SLOT_CAPACITY ? ' is-full' : n ? ' is-some' : '')}>{n}</span>{n >= CREW_SLOT_CAPACITY ? <span className="sr-only"> (llena)</span> : null}</td>; })}
                <td><strong>{mineC.length}</strong></td></tr>
            );
          })}
          <tr className="row-muted"><th scope="row">Sin asignar</th>{slots.map((s) => <td key={s}>{list.filter((a) => !a.crew && a.slot === s).length}</td>)}<td><strong>{list.filter((a) => !a.crew).length}</strong></td></tr>
        </tbody>
      </table></div>
      <h2 className="section-title">Rutas del día</h2>
      <div className="crew-grid">
        {CREWS.map((k, i) => {
          const r = store.route(c, k, day);
          const given = r.legs.filter((l) => l.stop.a.assign?.mode === 'apoyo').length;
          const received = list.filter((a) => a.assign?.mode === 'apoyo' && a.assign.home === k).length;
          const load = r.legs.length / CREW_DAY_CAPACITY;
          return (
            <section key={k} className="card crew-card">
              <h3 className="card-title"><span className="crew-dot" style={{ background: CREW_COLORS[i] }} />Cuadrilla {k}</h3>
              <p className="muted small">Zona: <strong>{store.zoneName(c, k)}</strong></p>
              <div className="load" role="img" aria-label={`Carga ${r.legs.length} de ${CREW_DAY_CAPACITY} visitas`}><span style={{ width: Math.min(100, load * 100) + '%' }} className={load >= 1 ? 'is-full' : load >= 0.8 ? 'is-high' : ''} /></div>
              <p className="small">{r.legs.length} de {CREW_DAY_CAPACITY} visitas{load >= 1 ? <> · <strong className="text-red">llena</strong></> : null}{given ? <> · <span className="text-amber">da apoyo en {given}</span></> : null}{received ? ` · recibe apoyo en ${received}` : ''}</p>
              {r.legs.length ? (
                <>
                  <p><strong>{r.legs.length}</strong> visitas · {Math.round(r.travel)} min de manejo · {r.km.toFixed(1)} km</p>
                  <p className="muted small">Salida {store.hm(cfg.depart)} · llegada a B {store.hm(r.finish)}{r.lateCount ? ' · ' + r.lateCount + ' fuera de franja' : ''}</p>
                  <ol className="crew-order">{r.legs.map((l) => <li key={l.stop.id}>{l.stop.label} <span className="muted small">{l.stop.slot}{l.stop.a.assign?.mode === 'apoyo' ? ' · apoyo a Cuadrilla ' + l.stop.a.assign.home : ''}</span></li>)}</ol>
                </>
              ) : <p className="muted">Sin visitas asignadas.</p>}
              <Button size="sm" icon="map" onClick={() => toRoute(k)}>Ver ruta en el mapa</Button>
            </section>
          );
        })}
      </div>
    </>
  );
}
