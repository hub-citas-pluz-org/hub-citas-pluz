/* Alertas de Pluz: casos que necesitan una acción. */
import { useHub, type Hub } from '../../app/domain';
import { PageHead } from '../../app/Shell';
import { setUi } from '../../app/ui-state';
import { Button } from '../../components/ui/Button';
import { Tag, type TagTone } from '../../components/ui/Chip';
import { Icon, type IconName } from '../../components/ui/Icon';
import { toast } from '../../components/ui/Toast';
import { addDays } from '../../lib/data/calendar';
import { CONTRACTORS } from '../../lib/data/constants';
import type { Appt } from '../../lib/rules/types';
import { dateShort } from '../../lib/utils/format';
import { openDetail } from './Resumen';

export interface AlertGroup { key: string; title: string; icon: IconName; tone: TagTone; items: Appt[]; why: (a: Appt) => string }

export function alertGroups({ store }: Pick<Hub, 'store'>): AlertGroup[] {
  const st = store.state;
  const today = store.today;
  const open = (a: Appt) => !store.isClosed(a) && a.status !== 'Cancelada';
  return [
    { key: 'plazo', title: 'Plazo de 1 día o menos sin confirmar', icon: 'clock', tone: 'red', items: st.appts.filter(store.atRisk), why: (a) => `${store.remaining(a) <= 0 ? 'Vence hoy' : 'Queda 1 día'} · ${a.status}` },
    { key: 'sinrespuesta', title: 'Clientes sin respuesta tras 2 intentos', icon: 'chat', tone: 'amber', items: st.appts.filter((a) => a.attempts >= 2 && ['Pendiente de contacto', 'Franja ofrecida'].includes(a.status)), why: (a) => `${a.attempts} intentos de contacto` },
    { key: 'direccion', title: 'Direcciones por validar', icon: 'pin', tone: 'blue', items: st.appts.filter((a) => !a.addressValid && open(a)), why: (a) => `${a.address}, ${a.zone}` },
    { key: 'sincuadrilla', title: 'Citas sin cuadrilla disponible (zona llena y sin apoyo cercano)', icon: 'team', tone: 'red', items: st.appts.filter((a) => a.assign && a.assign.mode === 'sin' && open(a) && a.date), why: (a) => a.assign?.reason ?? '' },
    { key: 'ausente', title: 'Clientes ausentes: reprogramación al día 4 sujeta a la ruta', icon: 'alert', tone: 'gray', items: st.appts.filter((a) => a.status === 'Cliente ausente' && store.dayN(a, today) >= 3 && addDays(a.requested, 4) >= today), why: (a) => `Día 4: ${dateShort(addDays(a.requested, 4))}` }
  ];
}

export function Alertas({ groups }: { groups: AlertGroup[] }) {
  return (
    <>
      <PageHead title="Alertas" sub="Casos que necesitan una acción de Pluz." />
      {groups.map((g) => (
        <section key={g.key} className="card alert-group">
          <h2 className="card-title"><Icon name={g.icon} />{g.title} <span className="count"><Tag tone={g.tone}>{g.items.length}</Tag></span></h2>
          {g.items.length ? (
            <ul className="alert-list">
              {g.items.map((a) => (
                <li key={a.id}>
                  <div><strong>{a.name}</strong> <span className="muted mono small">{a.id}</span><p className="muted small">{g.why(a)} · {a.zone} · {CONTRACTORS[a.contractor]}</p></div>
                  <div className="btn-row">
                    {g.key === 'direccion' ? <AlertBtn icon="check" label="Validar" a={a} kind="validar" /> : null}
                    {g.key === 'sinrespuesta' || g.key === 'plazo' ? <AlertBtn icon="send" label="Reenviar WhatsApp" a={a} kind="reenviar" /> : null}
                    {g.key === 'ausente' || g.key === 'sincuadrilla' ? <Button size="sm" icon="calendar" onClick={() => setUi({ modal: { type: 'reprogramar', id: a.id, date: null, slot: null } })}>Ver opciones</Button> : null}
                    <Button size="sm" icon="chevron" onClick={() => openDetail(a.id)}>Detalle</Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="muted">Sin casos por ahora.</p>}
        </section>
      ))}
    </>
  );
}

function AlertBtn({ a, kind, label, icon }: { a: Appt; kind: 'validar' | 'reenviar'; label: string; icon: IconName }) {
  const { store } = useHub();
  return (
    <Button size="sm" icon={icon} onClick={() => {
      try {
        if (kind === 'validar') { store.actions.validateAddress(a.id); toast('Dirección validada.'); }
        else { store.actions.resend(a.id); toast('WhatsApp reenviado a ' + a.phone + '.'); }
      } catch (e) { toast((e as Error).message, 'error'); }
    }}>{label}</Button>
  );
}
