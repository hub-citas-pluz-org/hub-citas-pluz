import type { CSSProperties } from 'react';
import type { Status } from '../../lib/data/constants';
import { STATUS_COLORS } from '../../lib/utils/status';

/* Chip de estado en dos tonos, sin punto. */
export function Chip({ status }: { status: Status }) {
  const c = STATUS_COLORS[status] ?? STATUS_COLORS['Pendiente de contacto'];
  return <span className="chip" style={{ '--chip-bg': c.bg, '--chip-fg': c.fg } as CSSProperties}>{status}</span>;
}

export type TagTone = 'gray' | 'red' | 'amber' | 'green' | 'blue' | 'teal';
export function Tag({ tone = 'gray', children, title }: { tone?: TagTone; children: React.ReactNode; title?: string }) {
  return <span className={'tag tag-' + tone} title={title}>{children}</span>;
}
