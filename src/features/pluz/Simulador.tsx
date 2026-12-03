/* Simulador de cliente: permite responder como el cliente para ver cómo cambia el estado. */
import { useEffect, useRef, useState } from 'react';
import { useHub } from '../../app/domain';
import { PageHead } from '../../app/Shell';
import { setUi, useUi } from '../../app/ui-state';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { Field } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { toast } from '../../components/ui/Toast';
import { CONTRACTORS } from '../../lib/data/constants';
import type { Appt } from '../../lib/rules/types';
import { cap, dateLong, dayLabel, stamp } from '../../lib/utils/format';
import { openAsClient } from './Detalle';
import { openDetail } from './Resumen';

const run = (fn: () => void, ok?: string) => { try { fn(); if (ok) toast(ok); } catch (e) { toast((e as Error).message, 'error'); } };

export function Chat({ a }: { a: Appt }) {
  const { store } = useHub();
  const open = !store.isClosed(a) && a.status !== 'Cancelada';
  const lastOpt = a.chat.map((m, i) => (m.options ? i : -1)).filter((i) => i >= 0).pop();
  return (
    <>
      {a.chat.map((m, i) => (
        <div key={i} className={'msg ' + (m.from === 'cliente' ? 'msg-out' : 'msg-in')}>
          <p>{m.text}</p>
          {m.link ? <button type="button" className="msg-link" onClick={() => openAsClient(a.token)}><Icon name="link" /><span>{store.linkFor(a).replace(/^https?:\/\//, '')}</span></button> : null}
          {m.options?.length ? (
            <div className="msg-options">
              {m.options.map((o) => (
                <button key={o.date + o.slot} type="button" className="msg-opt" disabled={!(open && i === lastOpt)}
                  onClick={() => run(() => store.actions.clientPick(a.id, o.date, o.slot, 'WhatsApp'), 'Nuevo horario registrado.')}>
                  {dayLabel(o.date, store.today)} · {o.slot}
                </button>
              ))}
            </div>
          ) : null}
          <span className="msg-time">{stamp(m.at).split(', ').pop()}{m.from === 'cliente' ? ' ✓✓' : ''}</span>
        </div>
      ))}
    </>
  );
}

export function Simulador() {
  const { store, version } = useHub();
  const simId = useUi((s) => s.simId);
  const simRep = useUi((s) => s.simRep);
  const st = store.state;
  const a = st.appts.find((x) => x.id === simId) ?? st.appts[0];
  const open = !store.isClosed(a) && a.status !== 'Cancelada';
  const canAnswer = open && !!a.date && a.status !== 'Pendiente de contacto';
  const [rep, setRep] = useState('');
  const chatRef = useRef<HTMLDivElement>(null);
  const repRef = useRef<HTMLInputElement>(null);
  useEffect(() => { const el = chatRef.current; if (el) el.scrollTop = el.scrollHeight; }, [a.id, version]);
  useEffect(() => { if (simRep) { setRep(`Rosa ${a.name.split(' ')[1] ?? ''} (hermana)`); setTimeout(() => repRef.current?.focus(), 0); } }, [simRep, a.name]);
  const confirm = () => run(() => {
    store.actions.confirm(a.id);
    const x = store.find(a.id), m = x.assign?.mode;
    toast('El cliente confirmó. ' + (x.crew ? 'Asignada automáticamente a Cuadrilla ' + x.crew + (m === 'apoyo' ? ' como apoyo (la Cuadrilla ' + x.assign!.home + ' de su zona está llena)' : ' (su zona)') + '.' : 'Ninguna cuadrilla puede atenderla: revisa Alertas.'));
  });
  return (
    <>
      <PageHead title="Conversaciones" sub="Mensajes con cada cliente. Puedes responder en su nombre si te escribe por otro medio; el estado de la cita cambia en todo el sistema." />
      <div className="sim">
        <section className="card sim-list" aria-label="Elegir cita">
          <h2 className="card-title"><Icon name="list" />Citas</h2>
          <ul>
            {st.appts.map((x) => (
              <li key={x.id}>
                <button type="button" className={'sim-item' + (x.id === a.id ? ' is-on' : '')} aria-pressed={x.id === a.id} onClick={() => setUi({ simId: x.id, simRep: false })}>
                  <span><strong>{x.name}</strong><span className="muted small mono">{x.id}</span></span><Chip status={x.status} />
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className="phone" aria-label={'Conversación de WhatsApp con ' + a.name}>
          <div className="phone-head"><span className="phone-avatar"><Icon name="chat" /></span><div><strong>Mensajes al cliente</strong><span className="small">{a.phone}</span></div></div>
          <div className="chat" ref={chatRef}>
            <p className="chat-day">Conversación con {a.name} · {a.phone}</p>
            <Chat a={a} />
            {a.status === 'Pendiente de contacto' ? (
              <div className="chat-system"><Icon name="info" /><span>Aún no se ha contactado a este cliente.</span>
                <Button variant="primary" size="sm" icon="send" onClick={() => run(() => store.actions.startContact(a.id))}>Enviar primer WhatsApp</Button></div>
            ) : null}
          </div>
          <div className="chat-actions">
            {simRep ? (
              <form className="rep-form" onSubmit={(e) => { e.preventDefault(); run(() => { store.actions.representative(a.id, rep); setUi({ simRep: false }); }, 'Representante registrado.'); }}>
                <Field label="Nombre y relación del representante"><input ref={repRef} id="rep-name" className="input" value={rep} onChange={(e) => setRep(e.target.value)} /></Field>
                <div className="btn-row"><Button size="sm" onClick={() => setUi({ simRep: false })}>Cancelar</Button><Button type="submit" variant="wa" size="sm" icon="send">Enviar</Button></div>
              </form>
            ) : (
              <>
                <p className="small muted">Respuestas rápidas del cliente</p>
                <div className="quick-replies">
                  <Button variant="wa" icon="check" disabled={!canAnswer} onClick={confirm}>Confirmo</Button>
                  <Button variant="waGhost" icon="calendar" disabled={!canAnswer} onClick={() => run(() => store.actions.askChange(a.id))}>Cambiar fecha u hora</Button>
                  <Button variant="waGhost" icon="user" disabled={!canAnswer} onClick={() => setUi({ simRep: true })}>Me representará otra persona</Button>
                </div>
              </>
            )}
          </div>
        </section>
        <section className="card sim-info">
          <h2 className="card-title"><Icon name="info" />Estado en el sistema</h2>
          <p><Chip status={a.status} /></p>
          <p className="small">{a.date ? <>{cap(dateLong(a.date))} · <strong>{a.slot}</strong></> : 'Sin franja'}<br />{CONTRACTORS[a.contractor]} · {a.crew ? 'Cuadrilla ' + a.crew : 'sin cuadrilla'}</p>
          <div className="btn-col">
            <Button icon="link" onClick={() => openAsClient(a.token)}>Abrir enlace único del cliente</Button>
            <Button icon="list" onClick={() => openDetail(a.id)}>Ver detalle de la cita</Button>
          </div>
          <details className="flow"><summary>Flujo de la conversación</summary>
            <ol className="small">
              <li>Saludo con número de solicitud, dirección y plazo de 3 días.</li>
              <li>Propuesta de fecha y franja con tres respuestas rápidas.</li>
              <li><strong>Confirmo</strong>: queda confirmada y se envía el enlace único.</li>
              <li><strong>Cambiar fecha u hora</strong>: se ofrecen los 3 horarios libres más cercanos que caben en las rutas, más el enlace.</li>
              <li><strong>Me representará otra persona</strong>: se pide nombre y relación; queda confirmada.</li>
              <li>Recordatorio el día de la visita, aviso «técnico en camino» con hora estimada y resultado.</li>
              <li>Si el cliente está ausente: opción de día 4 solo si cabe en una ruta ya programada.</li>
            </ol>
          </details>
        </section>
      </div>
    </>
  );
}
