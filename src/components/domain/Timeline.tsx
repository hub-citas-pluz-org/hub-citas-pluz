/* Historial de la cita con hitos pendientes. */
import type { Appt } from '../../lib/rules/types';
import { stamp } from '../../lib/utils/format';
import { Icon, type IconName } from '../ui/Icon';

const MILESTONES: [string, string][] = [['registrada', 'Solicitud registrada'], ['whatsapp', 'WhatsApp enviado'], ['confirmo', 'Cliente confirmó'], ['recordatorio', 'Recordatorio'], ['camino', 'Técnico en camino'], ['resultado', 'Resultado']];
const KIND_ICON: Record<string, IconName> = { registrada: 'edit', whatsapp: 'chat', confirmo: 'check', recordatorio: 'bell', camino: 'nav', llego: 'arrive', resultado: 'flag', reprogramada: 'calendar', cancelada: 'x', asignacion: 'team', representante: 'user', direccion: 'pin' };

export function Timeline({ a }: { a: Appt }) {
  const items = a.history.slice().sort((x, y) => Date.parse(x.at) - Date.parse(y.at));
  const has = (k: string) => a.history.some((h) => h.kind === k || (k === 'confirmo' && h.kind === 'representante'));
  const pending = a.status === 'Cancelada' ? [] : MILESTONES.filter(([k]) => !has(k));
  return (
    <ol className="timeline">
      {items.map((h, i) => (
        <li key={i} className={'tl-item k-' + h.kind}>
          <span className="tl-dot"><Icon name={KIND_ICON[h.kind] || 'info'} /></span>
          <div><p className="tl-text">{h.text}</p><p className="muted small">{h.actor} · {stamp(h.at)}</p></div>
        </li>
      ))}
      {pending.map(([k, l]) => (
        <li key={k} className="tl-item is-pending">
          <span className="tl-dot"><Icon name="clock" /></span>
          <div><p className="tl-text">{l}</p><p className="muted small">Pendiente</p></div>
        </li>
      ))}
    </ol>
  );
}
