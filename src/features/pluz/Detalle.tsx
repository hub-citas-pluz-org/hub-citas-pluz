/* Panel lateral con el detalle de una cita y las ventanas de reprogramar y cancelar. */
import { useHub } from '../../app/domain';
import { navigate } from '../../app/router';
import { setUi, useUi } from '../../app/ui-state';
import { AssignTag } from '../../components/domain/AssignTag';
import { Remaining } from '../../components/domain/Remaining';
import { SlotPicker } from '../../components/domain/SlotPicker';
import { Timeline } from '../../components/domain/Timeline';
import { Button } from '../../components/ui/Button';
import { Chip, Tag } from '../../components/ui/Chip';
import { Drawer, DialogTitle, Modal } from '../../components/ui/Dialog';
import { Icon } from '../../components/ui/Icon';
import { toast } from '../../components/ui/Toast';
import { CONTRACTORS } from '../../lib/data/constants';
import { MapView } from '../../lib/geo/MapView';
import { cap, dateLong, dateShort, esc, initials } from '../../lib/utils/format';
import { STATUS_COLORS } from '../../lib/utils/status';
import { useState, type ReactNode } from 'react';

const run = (fn: () => void, ok?: string) => { try { fn(); if (ok) toast(ok); } catch (e) { toast((e as Error).message, 'error'); } };

export function openAsClient(token: string) {
  setUi({ clientFrom: true, modal: null, selected: null, clientUi: { date: null, slot: null, rep: false } });
  navigate('#/c/' + token);
  window.scrollTo(0, 0);
}

/* DNI enmascarado; se revela a pedido y la consulta queda registrada (auditoría). */
function DniCell({ id, dni }: { id: string; dni: string }) {
  const { backend } = useHub();
  const [shown, setShown] = useState<{ id: string; v: string } | null>(null);
  const full = shown?.id === id ? shown.v : null;
  return (
    <>
      <span className="mono">{full ?? (dni ? '•••• ' + dni.slice(-4) : '••••••••')}</span>{' '}
      {full ? null : <button type="button" className="link-btn small" onClick={() => { void backend.revealDni(id).then((v) => setShown({ id, v: v || dni })).catch((e: Error) => toast(e.message, 'error')); }}><Icon name="eye" />Ver</button>}
      {' '}<Tag tone="blue">Solo visible para Pluz</Tag>
    </>
  );
}

export function Detalle() {
  const { store, data, routing } = useHub();
  const id = useUi((s) => s.selected);
  const a = id ? store.find(id) : null;
  if (!a) return null;
  const A = store.actions;
  const closed = store.isClosed(a) || a.status === 'Cancelada';
  const url = store.linkFor(a);
  const home = store.homeCrew(a);
  const dl = (k: string, v: ReactNode) => <div className="dl-row"><dt>{k}</dt><dd>{v}</dd></div>;
  return (
    <Drawer open onClose={() => setUi({ selected: null })}
      header={<><p className="muted mono small">{a.id}</p><DialogTitle asChild><h2>{a.name}</h2></DialogTitle><Chip status={a.status} /></>}
      footer={<>
        <div className="btn-row">
          <Button variant="primary" icon="calendar" disabled={a.status === 'Cancelada' || a.status === 'Realizada'} onClick={() => setUi({ modal: { type: 'reprogramar', id: a.id, date: null, slot: null } })}>Reprogramar</Button>
          <Button variant="dangerGhost" icon="x" disabled={closed} onClick={() => setUi({ modal: { type: 'cancelar', id: a.id } })}>Cancelar</Button>
          <Button icon="send" disabled={closed} onClick={() => run(() => A.resend(a.id), 'WhatsApp reenviado a ' + a.phone + '.')}>Reenviar WhatsApp</Button>
        </div>
        <div className="btn-row">
          {['Confirmada', 'Reprogramada'].includes(a.status) ? <Button size="sm" icon="bell" onClick={() => run(() => A.reminder(a.id), 'Recordatorio enviado por WhatsApp.')}>Enviar recordatorio</Button> : null}
          {!a.addressValid ? <Button size="sm" icon="pin" onClick={() => run(() => A.validateAddress(a.id), 'Dirección validada.')}>Validar dirección</Button> : null}
          <Button size="sm" icon="chat" onClick={() => setUi({ simId: a.id, selected: null, pluzPage: 'simulador', simRep: false })}>Ver en simulador</Button>
        </div>
      </>}>
      <dl className="dl">
        {dl('Teléfono', <span className="mono">{a.phone}</span>)}
        {dl('Dirección', <>{a.address}, {a.zone} {a.addressValid ? <Tag tone="green">Validada</Tag> : <Tag tone="amber">Por validar</Tag>}</>)}
        {dl('DNI', <DniCell id={a.id} dni={a.dni} />)}
        {a.origin ? dl('Origen', (a.origin === 'qr' ? 'QR' : a.origin === 'link' ? 'Enlace' : 'Pluz') + (a.campaign ? ' · ' + a.campaign : '')) : null}
        {a.receiver && a.receiver.type !== 'titular' ? dl('Recibe', (a.receiver.name ?? '') + ' · ' + (a.receiver.phone ?? '')) : null}
        {a.flags?.direccionPorValidar ? dl('Dirección', <Tag tone="amber">Por validar · pin a {a.geocodeDistance} m de su ubicación</Tag>) : null}
        {a.verified ? dl('Presencia', <Tag tone="green">Verificada con código</Tag>) : null}
        {a.failReason ? dl('No realizada', a.failReason) : null}
        {dl('Franja', a.date ? <>{cap(dateLong(a.date))} · <strong>{a.slot}</strong></> : 'Sin franja asignada')}
        {dl('Contratista y cuadrilla', <>{CONTRACTORS[a.contractor]} · {a.crew ? 'Cuadrilla ' + a.crew + ' (' + store.zoneName(a.contractor, a.crew) + ')' : 'Sin cuadrilla'} <AssignTag a={a} /><br /><span className="muted small">Zona de la visita: Cuadrilla {home.crew} · {home.zone.name}</span></>)}
        {dl('Plazo de visita', <><Remaining a={a} /> <span className="muted small">(vence {dateShort(store.deadline(a))}; solicitud del {dateShort(a.requested)})</span></>)}
        {dl('Intentos de contacto', a.attempts)}
        {a.representative ? dl('Representante', a.representative) : null}
        {a.comment ? dl('Comentario del técnico', a.comment) : null}
      </dl>
      <div className="mini-map">
        <MapView D={data} R={routing} height="210px" label={'Ubicación de ' + a.name} sig={'d|' + a.id} wheel={false} maxZoom={16}
          draw={(c) => c.pin(c.ll(a.node), esc(initials(a.name)), 'pin-status', { tip: a.address, z: 400, color: STATUS_COLORS[a.status].fg })} />
      </div>
      <section className="link-box">
        <p className="small"><strong><Icon name="link" />Enlace único del cliente</strong> · sin registro, solo para esta solicitud</p>
        <code className="link-url">{url}</code>
        <div className="btn-row">
          <Button size="sm" icon="copy" onClick={() => { navigator.clipboard?.writeText(url).catch(() => {}); toast('Enlace copiado.', 'info'); }}>Copiar</Button>
          <Button size="sm" icon="link" onClick={() => openAsClient(a.token)}>Abrir como cliente</Button>
        </div>
      </section>
      <h3 className="sub-title">Historial</h3>
      <Timeline a={a} />
    </Drawer>
  );
}

export function PluzModals() {
  const { store } = useHub();
  const m = useUi((s) => s.modal);
  if (!m || m.type === 'cliCancel') return null;
  const a = store.find(m.id);
  const close = () => setUi({ modal: null });
  if (m.type === 'reprogramar') {
    return (
      <Modal open onClose={close} title="Reprogramar visita" subtitle={`${a.name} · ${a.id} · ${CONTRACTORS[a.contractor]}`}
        footer={<><Button onClick={close}>Volver</Button><Button variant="primary" icon="calendar" disabled={!m.slot}
          onClick={() => run(() => { store.actions.pluzReschedule(m.id, m.date!, m.slot!); close(); }, 'Visita reprogramada. Se envió WhatsApp al cliente para confirmar.')}>
          {m.slot ? 'Reprogramar al ' + dateShort(m.date) + ' · ' + m.slot : 'Elige una franja'}</Button></>}>
        <div className="note"><Icon name="info" /><p>La visita debe ocurrir entre el <strong>día 1 y el día 3</strong> desde la solicitud ({dateShort(a.requested)}). El <strong>día 4</strong> es una excepción: solo se permite si el horario cae dentro de una ruta ya programada y no la afecta; si la afecta, no se reprograma y el técnico mantiene la visita.</p></div>
        <SlotPicker a={a} selDate={m.date} selSlot={m.slot} onPick={(date, slot) => setUi({ modal: { ...m, date, slot } })} />
      </Modal>
    );
  }
  return (
    <Modal open onClose={close} title="¿Cancelar la cita?" subtitle={`${a.name} · ${a.id}`}
      footer={<><Button onClick={close}>Volver</Button><Button variant="danger" icon="x" onClick={() => run(() => { store.actions.pluzCancel(m.id); close(); }, 'Cita cancelada.')}>Cancelar cita</Button></>}>
      <p>Se avisará al cliente por WhatsApp y al contratista en su lista de cambios. Esta acción no se puede deshacer.</p>
    </Modal>
  );
}
