/* Espacio de Pluz (ejecutivo comercial o de atención). */
import { useHub } from '../../app/domain';
import { Shell } from '../../app/Shell';
import { setUi, useUi } from '../../app/ui-state';
import { alertGroups, Alertas } from './Alertas';
import { Citas } from './Citas';
import { Detalle, PluzModals } from './Detalle';
import { MapaCitas } from './MapaCitas';
import { Rapido } from './Rapido';
import { Resumen } from './Resumen';
import { Simulador } from './Simulador';
import { LinksQR } from './LinksQR';
import { Reportes } from '../reportes/Reportes';
import { useEffect } from 'react';
import { runReminders } from '../../lib/notifications/reminders';

export default function PluzApp() {
  const hub = useHub();
  const page = useUi((s) => s.pluzPage);
  const groups = alertGroups(hub);
  // Recordatorios automáticos (24 h y 2 h antes) mientras Pluz tenga el hub abierto.
  useEffect(() => { const f = () => runReminders(hub.store, hub.backend); f(); const t = setInterval(f, 60_000); return () => clearInterval(t); }, [hub.store, hub.backend]);
  const nAlerts = groups.reduce((s, g) => s + g.items.length, 0);
  const items = [
    { key: 'resumen', label: 'Resumen', icon: 'grid' as const },
    { key: 'citas', label: 'Citas', icon: 'list' as const },
    { key: 'mapa', label: 'Mapa de citas', icon: 'map' as const },
    { key: 'alertas', label: 'Alertas', icon: 'bell' as const, badge: nAlerts || '' },
    { key: 'simulador', label: 'Conversaciones', icon: 'chat' as const },
    { key: 'qr', label: 'Links y QR', icon: 'link' as const },
    { key: 'reportes', label: 'Reportes', icon: 'chart' as const },
    { key: 'rapido', label: 'Agendamiento rápido', icon: 'zap' as const }
  ];
  const body = { resumen: <Resumen />, citas: <Citas />, mapa: <MapaCitas />, alertas: <Alertas groups={groups} />, simulador: <Simulador />, qr: <LinksQR />, reportes: <Reportes />, rapido: <Rapido /> }[page] ?? <Resumen />;
  return (
    <>
      <Shell items={items} current={page} onGo={(k) => setUi({ pluzPage: k })} space="Espacio Pluz">{body}</Shell>
      <Detalle />
      <PluzModals />
    </>
  );
}
