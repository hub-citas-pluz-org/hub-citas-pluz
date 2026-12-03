import type { Appt } from '../../lib/rules/types';
import { Tag } from '../ui/Chip';

/* Etiqueta de cómo se asignó la cuadrilla. */
export function AssignTag({ a }: { a: Appt }) {
  const m = a.assign && a.assign.mode;
  if (!a.date || ['Pendiente de contacto', 'Franja ofrecida', 'Cancelada'].includes(a.status)) return null;
  if (m === 'zona') return <Tag tone="green">Su zona</Tag>;
  if (m === 'apoyo') return <Tag tone="amber" title={a.assign!.reason}>Apoyo · zona de Cuadrilla {a.assign!.home}: {(a.assign!.reason || '').toLowerCase()}</Tag>;
  if (m === 'manual') return <Tag tone="gray">Manual</Tag>;
  if (m === 'sin') return <Tag tone="red" title={a.assign!.reason}>Sin cuadrilla disponible</Tag>;
  return null;
}
