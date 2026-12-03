/* Selector de días y franjas (compartido por Pluz y el enlace del cliente). */
import { useHub } from '../../app/domain';
import type { Appt } from '../../lib/rules/types';
import { dayLabel } from '../../lib/utils/format';
import { Tag } from '../ui/Chip';
import { Empty } from '../ui/Empty';

export function SlotPicker({ a, selDate, selSlot, onPick, staff = true }: { a: Appt; selDate: string | null; selSlot: string | null; onPick: (date: string, slot: string) => void; staff?: boolean }) {
  const { store } = useHub();
  const av = store.availability(a, true);
  if (!av.length) return <Empty title="Plazo vencido" text="Ya no quedan días dentro del plazo de visita." icon="clock" />;
  return (
    <>
      {av.map((d) => (
        <fieldset key={d.date} className="day-block">
          <legend><span className="day-n">Día {d.n}</span> {dayLabel(d.date, store.today)} {d.dayFour ? <Tag tone="amber">Día 4 · solo si cabe en la ruta</Tag> : null}</legend>
          <div className="slot-grid">
            {d.slots.map((s) => {
              const on = selDate === d.date && selSlot === s.slot;
              const sub = s.current ? 'Horario actual' : s.ok
                ? (staff ? `Cuadrilla ${s.crew}${s.role === 'apoyo' ? ' (apoyo)' : ''} · +${Math.round(s.detour!)} min de ruta` : (s.dayFour ? 'Disponible · cabe en la ruta' : 'Disponible'))
                : (staff ? s.reason : 'No disponible');
              return (
                <button key={s.slot} type="button" className={'slot ' + (s.ok ? 'is-ok' : 'is-no') + (on ? ' is-on' : '')} aria-pressed={on} disabled={!s.ok} onClick={() => onPick(d.date, s.slot)}>
                  <span className="slot-time">{s.slot}</span><span className="slot-sub">{sub}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
    </>
  );
}
