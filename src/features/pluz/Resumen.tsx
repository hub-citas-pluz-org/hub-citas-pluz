import { useHub } from '../../app/domain';
import { PageHead } from '../../app/Shell';
import { EMPTY_FILTERS, setUi } from '../../app/ui-state';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { Empty } from '../../components/ui/Empty';
import { Icon } from '../../components/ui/Icon';
import { CONTRACTORS, STATUSES } from '../../lib/data/constants';
import type { Change } from '../../lib/rules/types';
import { stamp } from '../../lib/utils/format';

export function FeedItem({ c }: { c: Change }) {
  const { store } = useHub();
  const a = store.find(c.id);
  return (
    <li className="feed-item">
      <span className={'feed-dot k-' + c.kind} aria-hidden="true" />
      <div><p><strong>{a.name}</strong> · {c.text}</p><p className="muted small">{c.actor} · {stamp(c.at)} · {c.id}</p></div>
    </li>
  );
}

export const openDetail = (id: string) => setUi({ selected: id });

export function Resumen() {
  const { store } = useHub();
  const st = store.state;
  const counts = STATUSES.map((s) => [s, st.appts.filter((a) => a.status === s).length] as const);
  const risk = st.appts.filter(store.atRisk);
  const todays = st.appts.filter((a) => a.date === store.today && a.status !== 'Cancelada').sort((x, y) => (x.slot! > y.slot! ? 1 : -1));
  return (
    <>
      <PageHead title="Resumen" sub={`${st.appts.length} solicitudes registradas.`} actions={<Button variant="primary" icon="zap" onClick={() => setUi({ pluzPage: 'rapido' })}>Agendamiento rápido</Button>} />
      <section className={'card risk-card' + (risk.length ? ' is-risk' : '')} aria-labelledby="risk-title">
        <span className="risk-icon"><Icon name="alert" /></span>
        <div className="risk-text">
          <h2 id="risk-title">Citas en riesgo de plazo (3 días)</h2>
          <p className="muted">Sin confirmar y con 1 día o menos para cumplir el plazo de visita.</p>
          {risk.length ? <div className="risk-list">{risk.map((a) => <button key={a.id} className="link-btn" onClick={() => openDetail(a.id)}>{a.id} · {a.name}</button>)}</div> : null}
        </div>
        <div className="risk-num" aria-label={`${risk.length} citas en riesgo`}>{risk.length}</div>
      </section>
      <h2 className="section-title">Citas por estado</h2>
      <div className="stat-grid">
        {counts.map(([s, n]) => (
          <button key={s} className="card stat" onClick={() => setUi({ filters: { ...EMPTY_FILTERS, estado: s }, pluzPage: 'citas' })} aria-label={`${n} citas en estado ${s}. Ver en la tabla`}>
            <span className="stat-num">{n}</span><Chip status={s} />
          </button>
        ))}
      </div>
      <div className="two-col">
        <section className="card">
          <h2 className="card-title"><Icon name="calendar" />Visitas de hoy</h2>
          {todays.length ? (
            <ul className="mini-list">{todays.map((a) => (
              <li key={a.id}><button className="mini-row" onClick={() => openDetail(a.id)}>
                <span className="mini-time">{a.slot}</span>
                <span className="mini-main"><strong>{a.name}</strong><span className="muted">{a.zone} · {CONTRACTORS[a.contractor]}{a.crew ? ' · Cuadrilla ' + a.crew : ''}</span></span>
                <Chip status={a.status} />
              </button></li>
            ))}</ul>
          ) : <Empty title="Sin visitas hoy" text="No hay visitas programadas para hoy." />}
        </section>
        <section className="card">
          <h2 className="card-title"><Icon name="refresh" />Actividad reciente</h2>
          <ul className="feed compact">{st.changes.slice(0, 6).map((c) => <FeedItem key={c.seq} c={c} />)}</ul>
        </section>
      </div>
    </>
  );
}
