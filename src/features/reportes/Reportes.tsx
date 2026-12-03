/* Reportes para Pluz: embudo del formulario, errores por campo, distribuciones y exportación. */
import { useState } from 'react';
import { useHub } from '../../app/domain';
import { PageHead } from '../../app/Shell';
import { Button } from '../../components/ui/Button';
import { Select } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { toast } from '../../components/ui/Toast';
import { useLive } from '../../lib/backend/live';
import { CONTRACTORS } from '../../lib/data/constants';
import { Bars } from './Bars';
import { exportCsv, exportExcel } from './excel';
import { countBy, errorsByField, funnel, kpis, pct } from './metrics';

export function Reportes() {
  const { store, backend } = useHub();
  const events = useLive((s) => s.events);
  const [campaign, setCampaign] = useState('');
  const [busy, setBusy] = useState(false);
  const all = store.state.appts;
  const appts = campaign ? all.filter((a) => a.campaign === campaign) : all;
  const ev = campaign ? events.filter((e) => e.campaign === campaign) : events;
  const campaigns = [...new Set([...all.map((a) => a.campaign), ...events.map((e) => e.campaign)].filter(Boolean) as string[])].sort();
  const f = funnel(ev);
  const k = kpis(appts);
  return (
    <>
      <PageHead title="Reportes" sub="Embudo del formulario, errores y distribución de las citas."
        actions={<>
          <Select aria-label="Campaña" value={campaign} onChange={setCampaign} options={[['', 'Todas las campañas'], ...campaigns.map((c) => [c, c] as [string, string])]} />
          <Button icon="download" onClick={() => exportCsv(appts, backend)}>CSV</Button>
          <Button variant="primary" icon="download" disabled={busy} onClick={() => { setBusy(true); exportExcel(appts, ev, backend).then(() => toast('Excel descargado (DNI enmascarado).')).catch((e: Error) => toast(e.message, 'error')).finally(() => setBusy(false)); }}>{busy ? 'Generando…' : 'Excel'}</Button>
        </>} />
      <div className="kpi-grid">
        <div className="card kpi"><span className="kpi-num">{f.started}</span><span>formularios iniciados</span></div>
        <div className="card kpi"><span className="kpi-num">{f.done}</span><span>citas registradas ({pct(f.rate)})</span></div>
        <div className="card kpi"><span className="kpi-num">{f.abandoned}</span><span>abandonos</span></div>
        <div className="card kpi"><span className="kpi-num">{pct(k.verifiedRate)}</span><span>presencia verificada</span></div>
      </div>
      <div className="two-col">
        <section className="card">
          <h2 className="card-title"><Icon name="chart" />Embudo del formulario</h2>
          <Bars rows={f.steps.map((s) => [s.label, s.n])} total={f.started || undefined} />
        </section>
        <section className="card">
          <h2 className="card-title"><Icon name="alert" />Errores por campo</h2>
          <Bars rows={errorsByField(ev)} />
          <p className="small muted">Muestra en qué dato se equivocan más las personas, para mejorar las instrucciones.</p>
        </section>
        <section className="card">
          <h2 className="card-title"><Icon name="list" />Citas por estado</h2>
          <Bars rows={countBy(appts, (a) => a.status)} total={appts.length} />
        </section>
        <section className="card">
          <h2 className="card-title"><Icon name="pin" />Por distrito y origen</h2>
          <Bars rows={countBy(appts, (a) => a.zone)} total={appts.length} />
          <hr className="sep" />
          <Bars rows={countBy(appts, (a) => (a.origin === 'qr' ? 'QR' : a.origin === 'link' ? 'Enlace' : 'Registrada por Pluz'))} total={appts.length} />
        </section>
        <section className="card">
          <h2 className="card-title"><Icon name="team" />Por contratista y cuadrilla</h2>
          <Bars rows={countBy(appts.filter((a) => a.crew), (a) => CONTRACTORS[a.contractor] + ' · C' + a.crew)} />
        </section>
        <section className="card">
          <h2 className="card-title"><Icon name="flag" />Por campaña</h2>
          <Bars rows={countBy(all.filter((a) => a.origin === 'qr' || a.origin === 'link'), (a) => a.campaign)} />
          <hr className="sep" />
          <h3 className="small">Por qué falló</h3>
          <Bars rows={countBy(appts.filter((a) => a.status === 'Cliente ausente' || a.status === 'No realizada'), (a) => a.failReason ?? 'Cliente ausente')} />
        </section>
      </div>
    </>
  );
}
