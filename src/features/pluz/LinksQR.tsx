/* Enlaces y códigos QR por campaña (jurado, clientes, compañeros…). Cada QR abre el registro
 * del cliente y marca la campaña para los Reportes. */
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { PageHead } from '../../app/Shell';
import { cleanCampaign, navigate, siteBase } from '../../app/router';
import { Button } from '../../components/ui/Button';
import { Field } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { toast } from '../../components/ui/Toast';
import { download } from '../../lib/notifications/ics';

export const campaignUrl = (c: string, src: 'qr' | 'link' = 'qr') => siteBase() + '#/agendar?src=' + src + '&campana=' + encodeURIComponent(c);
const PRESETS = ['jurado', 'clientes', 'companeros', 'general'];

export function QrImage({ url, size = 220 }: { url: string; size?: number }) {
  const [src, setSrc] = useState('');
  useEffect(() => { void QRCode.toDataURL(url, { width: size * 2, margin: 1, color: { dark: '#162d59', light: '#ffffff' } }).then(setSrc); }, [url, size]);
  return src ? <img className="qr-img" src={src} width={size} height={size} alt={'Código QR que abre ' + url} /> : <div className="qr-img" style={{ width: size, height: size }} />;
}

export function LinksQR() {
  const [campaign, setCampaign] = useState('jurado');
  const c = cleanCampaign(campaign);
  const url = campaignUrl(c);
  const png = async () => download('qr-' + c + '.png', await (await fetch(await QRCode.toDataURL(url, { width: 1024, margin: 2, color: { dark: '#162d59', light: '#ffffff' } }))).blob(), 'image/png');
  const svg = async () => download('qr-' + c + '.svg', await QRCode.toString(url, { type: 'svg', margin: 2, color: { dark: '#162d59', light: '#ffffff' } }), 'image/svg+xml');
  return (
    <>
      <PageHead title="Links y QR" sub="Genera un QR por campaña. Las personas lo escanean y agendan su visita desde su celular." />
      <div className="two-col">
        <section className="card">
          <Field label="Campaña" hint="Solo letras, números y guiones. Sirve para separar los resultados en Reportes.">
            <input id="qr-campaign" className="input" value={campaign} onChange={(e) => setCampaign(e.target.value)} />
          </Field>
          <div className="chip-row">{PRESETS.map((p) => <button key={p} type="button" className={'filter-chip' + (c === p ? ' is-on' : '')} onClick={() => setCampaign(p)}>{p}</button>)}</div>
          <p className="small mono break">{url}</p>
          <div className="btn-row">
            <Button icon="copy" onClick={() => { void navigator.clipboard?.writeText(url).then(() => toast('Enlace copiado.')); }}>Copiar enlace</Button>
            <Button icon="download" onClick={() => { void png(); }}>PNG</Button>
            <Button icon="download" onClick={() => { void svg(); }}>SVG</Button>
            <Button icon="link" onClick={() => window.open(url, '_blank', 'noopener')}>Probar</Button>
            <Button variant="primary" icon="play" onClick={() => navigate('#/presentacion?campana=' + c)}>Modo presentación</Button>
          </div>
        </section>
        <section className="card qr-card">
          <QrImage url={url} />
          <p className="small muted"><Icon name="info" />Imprime el QR o muéstralo en pantalla. Pide a cada persona que lea y acepte el aviso de privacidad.</p>
        </section>
      </div>
    </>
  );
}
