/* Modo presentación (pantalla completa para la exposición): QR grande, contador en vivo,
 * embudo y mapa con las citas que llegan. */
import { useHub } from '../../app/domain';
import { clearHash } from '../../app/router';
import { Button } from '../../components/ui/Button';
import { iconSvg } from '../../components/ui/Icon';
import { Logo } from '../../components/ui/Logo';
import { useLive } from '../../lib/backend/live';
import { MapView } from '../../lib/geo/MapView';
import { campaignUrl, QrImage } from '../pluz/LinksQR';
import { Bars } from './Bars';
import { funnel } from './metrics';

export default function Presentacion({ campaign }: { campaign: string }) {
  const { store, data, routing, version } = useHub();
  const events = useLive((s) => s.events);
  const mine = store.state.appts.filter((a) => (a.origin === 'qr' || a.origin === 'link') && (campaign === 'general' || a.campaign === campaign));
  const f = funnel(events, campaign === 'general' ? {} : { campaign });
  const url = campaignUrl(campaign);
  return (
    <div className="present">
      <header className="present-top"><Logo sub="Hub de citas" size="lg" /><Button icon="x" onClick={clearHash}>Salir</Button></header>
      <div className="present-grid">
        <section className="present-qr">
          <h1>Agenda tu visita técnica</h1>
          <QrImage url={url} size={320} />
          <p className="mono small break">{url}</p>
        </section>
        <section className="present-live">
          <div className="present-counter" aria-live="polite"><span>{mine.length}</span>citas agendadas{campaign !== 'general' ? ' · ' + campaign : ''}</div>
          <Bars rows={f.steps.filter((s) => ['inicio', 'phone', 'address', 'slot', 'fin'].includes(s.key)).map((s) => [s.label, s.n])} total={f.started || undefined} />
          <div className="mini-map">
            <MapView D={data} R={routing} height="300px" label="Citas agendadas" sig={'present|' + campaign} wheel={false} switcher={false}
              draw={(c) => { c.districts(); mine.forEach((a) => c.pin(c.ll(a.node), iconSvg('pin'), 'pin-place', { tip: a.zone, z: 300 })); }} key={version > 0 ? 'm' : 'm0'} />
          </div>
        </section>
      </div>
    </div>
  );
}
