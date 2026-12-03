import { useHub } from '../../app/domain';
import type { Appt } from '../../lib/rules/types';
import { Tag } from '../ui/Chip';

/* Días restantes del plazo de visita. */
export function Remaining({ a }: { a: Appt }) {
  const { store } = useHub();
  if (store.isClosed(a) || a.status === 'Cancelada') return <span className="muted">—</span>;
  const r = store.remaining(a);
  const txt = r < 0 ? 'Vencido' : r === 0 ? 'Vence hoy' : r === 1 ? '1 día' : r + ' días';
  return <><span className={'remaining' + (r <= 1 ? ' is-low' : '')}>{txt}</span>{store.atRisk(a) ? <> <Tag tone="red">En riesgo</Tag></> : null}</>;
}
