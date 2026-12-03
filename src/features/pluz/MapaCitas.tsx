import { useHub } from '../../app/domain';
import { PageHead } from '../../app/Shell';
import { setUi, useUi } from '../../app/ui-state';
import { Button } from '../../components/ui/Button';
import { Field, Select } from '../../components/ui/Field';
import { Icon, iconSvg } from '../../components/ui/Icon';
import { CONTRACTORS, STATUSES } from '../../lib/data/constants';
import { MapView } from '../../lib/geo/MapView';
import type { Appt } from '../../lib/rules/types';
import { dayLabel, esc, initials } from '../../lib/utils/format';
import { STATUS_COLORS } from '../../lib/utils/status';
import { openDetail } from './Resumen';

export function MapaCitas() {
  const { store, data, routing } = useHub();
  const full = useUi((s) => s.mapFull) === 'pluz';
  const day = useUi((s) => s.pluzMapDay) ?? store.today;
  const st = store.state;
  const days = [...new Set(st.appts.map((a) => a.date).filter(Boolean))].sort() as string[];
  const list = st.appts.filter((a) => day === 'todas' || a.date === day || (day === 'sin' && !a.date));
  const popFor = (a: Appt) => `<div class="pop"><p class="pop-k">${esc(a.id)} · ${esc(a.zone)}</p><p class="pop-t">${esc(a.name)}</p><p>${esc(a.address)}</p><p>${a.date ? esc(dayLabel(a.date, store.today)) + ' · <b>' + esc(a.slot) + '</b>' : 'Sin franja'}</p><p>${esc(a.status)} · ${CONTRACTORS[a.contractor]}${a.crew ? ' · Cuadrilla ' + esc(a.crew) : ''}</p><button class="btn btn-ghost btn-sm" data-map-act="open" data-id="${esc(a.id)}">Ver detalle</button></div>`;
  return (
    <>
      <PageHead title="Mapa de citas" />
      <div className="toolbar">
        <Field label="Día"><Select id="pm-day" options={[['todas', 'Todas las citas'], ...days.map((d) => [d, dayLabel(d, store.today)] as [string, string]), ['sin', 'Sin fecha']]} value={day} onChange={(v) => setUi({ pluzMapDay: v })} /></Field>
        <p className="muted small">{list.length} citas en el mapa</p>
      </div>
      <section className={'card map-card' + (full ? ' is-full' : '')}>
        <div className="map-head">
          <h2 className="card-title"><Icon name="map" />Lima Norte, Lima Centro y Callao</h2>
          <Button size="sm" icon={full ? 'x' : 'expand'} onClick={() => setUi({ mapFull: full ? null : 'pluz' })}>{full ? 'Salir de pantalla completa' : 'Pantalla completa'}</Button>
        </div>
        <MapView D={data} R={routing} height={full ? 'calc(100vh - 150px)' : '68vh'} label="Mapa de citas" sig={'pluz|' + day + '|' + list.length}
          onAction={(act, id) => { if (act === 'open') openDetail(id); }}
          draw={(c) => {
            c.districts();
            for (const [k, p] of Object.entries(data.PLACES)) if (k !== 'almacen') c.pin(c.ll(p.node), iconSvg('building'), 'pin-place', { popup: `<div class="pop"><p class="pop-t">${esc(p.label)}</p><p>${esc(p.address)}, ${esc(p.zone)}</p></div>`, z: 100, title: p.label });
            list.forEach((a) => c.pin(c.ll(a.node), esc(initials(a.name)), 'pin-status', { popup: popFor(a), tip: a.name.split(' ')[0] + (a.slot ? ' · ' + a.slot.slice(0, 5) : ''), z: 400, title: a.name, color: STATUS_COLORS[a.status].fg }));
          }} />
        <div className="map-legend">
          {STATUSES.map((s) => <span key={s}><i className="lg-dot" style={{ background: STATUS_COLORS[s].fg }} />{s}</span>)}
          <span><i className="lg-dot lg-place" />Base o sede</span><span><i className="lg-zone" />Límite de distrito</span>
        </div>
      </section>
    </>
  );
}
