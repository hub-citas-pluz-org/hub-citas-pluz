import { useHub } from '../../app/domain';
import { PageHead } from '../../app/Shell';
import { EMPTY_FILTERS, setUi, useUi } from '../../app/ui-state';
import { Remaining } from '../../components/domain/Remaining';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { Empty } from '../../components/ui/Empty';
import { Field, Select } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { CONTRACTORS, STATUSES, ZONES } from '../../lib/data/constants';
import { dayLabel } from '../../lib/utils/format';
import { openDetail } from './Resumen';

export function Citas() {
  const { store } = useHub();
  const f = useUi((s) => s.filters);
  const selected = useUi((s) => s.selected);
  const st = store.state;
  const set = (patch: Partial<typeof f>) => setUi((s) => ({ filters: { ...s.filters, ...patch } }));
  const days = [...new Set(st.appts.map((a) => a.date).filter(Boolean))].sort() as string[];
  const rows = st.appts.filter((a) => (!f.estado || a.status === f.estado) && (!f.zona || a.zone === f.zona) &&
    (!f.contratista || a.contractor === f.contratista) && (!f.dia || (f.dia === 'sin' ? !a.date : a.date === f.dia)) &&
    (!f.q || a.id.toLowerCase().includes(f.q.toLowerCase().trim()) || a.id.replace('FT-2026-', '').includes(f.q.trim())));
  const any = f.estado || f.zona || f.contratista || f.dia || f.q;
  return (
    <>
      <PageHead title="Citas" />
      <div className="card filters" role="search">
        <Field label="Buscar N° de solicitud"><span className="input-icon"><Icon name="search" /><input id="f-q" className="input" value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="Ej.: 1044" inputMode="numeric" /></span></Field>
        <Field label="Estado"><Select id="f-estado" options={[['', 'Todos'], ...STATUSES]} value={f.estado} onChange={(v) => set({ estado: v })} /></Field>
        <Field label="Zona"><Select id="f-zona" options={[['', 'Todas'], ...ZONES]} value={f.zona} onChange={(v) => set({ zona: v })} /></Field>
        <Field label="Contratista"><Select id="f-con" options={[['', 'Todos'], ['A', 'Contratista A'], ['B', 'Contratista B']]} value={f.contratista} onChange={(v) => set({ contratista: v })} /></Field>
        <Field label="Día"><Select id="f-dia" options={[['', 'Todos'], ...days.map((d) => [d, dayLabel(d, store.today)] as [string, string]), ['sin', 'Sin fecha']]} value={f.dia} onChange={(v) => set({ dia: v })} /></Field>
        {any ? <div className="filters-clear"><Button icon="x" onClick={() => setUi({ filters: { ...EMPTY_FILTERS } })}>Limpiar filtros</Button></div> : null}
      </div>
      <p className="muted small" aria-live="polite">{rows.length} de {st.appts.length} citas</p>
      <div className="card table-wrap">
        <table className="table">
          <thead><tr><th scope="col">N° solicitud</th><th scope="col">Cliente</th><th scope="col">Zona</th><th scope="col">Franja</th><th scope="col">Estado</th><th scope="col">Contratista</th><th scope="col">Días restantes del plazo</th></tr></thead>
          <tbody>
            {rows.length ? rows.map((a) => (
              <tr key={a.id} className={'row-link' + (selected === a.id ? ' is-on' : '')} tabIndex={0} aria-label={'Ver detalle de ' + a.name}
                onClick={() => openDetail(a.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(a.id); } }}>
                <td className="mono">{a.id}</td><td><strong>{a.name}</strong></td><td>{a.zone}</td>
                <td>{a.date ? <><span className="nowrap">{dayLabel(a.date, store.today)}</span><br /><span className="muted small">{a.slot}</span></> : <span className="muted">Sin franja</span>}</td>
                <td><Chip status={a.status} /></td>
                <td>{CONTRACTORS[a.contractor]}{a.crew ? <><br /><span className="muted small">Cuadrilla {a.crew}</span></> : null}</td>
                <td><Remaining a={a} /></td>
              </tr>
            )) : <tr><td colSpan={7}><Empty title="Sin resultados" text="Prueba con otros filtros." icon="search" /></td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
