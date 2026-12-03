/* Enlace único del cliente (#/c/<token>). Interfaz mínima, sin registro: el enlace identifica
 * la solicitud. No muestra DNI. */
import { useEffect, useRef } from 'react';
import { useHub } from '../../app/domain';
import { clearHash } from '../../app/router';
import { setUi, useUi } from '../../app/ui-state';
import { SlotPicker } from '../../components/domain/SlotPicker';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { Modal } from '../../components/ui/Dialog';
import { Empty } from '../../components/ui/Empty';
import { Field } from '../../components/ui/Field';
import { Icon, iconSvg } from '../../components/ui/Icon';
import { Logo } from '../../components/ui/Logo';
import { toast } from '../../components/ui/Toast';
import { MapView } from '../../lib/geo/MapView';
import { cap, dateLong, dateShort, dayLabel } from '../../lib/utils/format';

const EMPTY = { date: null, slot: null, rep: false };

export default function ClientePage({ token }: { token: string }) {
  const { store, data, routing } = useHub();
  const from = useUi((s) => s.clientFrom);
  const C = useUi((s) => s.clientUi);
  const modal = useUi((s) => s.modal);
  const repRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (C.rep) repRef.current?.focus(); }, [C.rep]);
  const a = store.byToken(token);
  const back = () => { setUi({ clientFrom: false, clientUi: EMPTY }); clearHash(); };
  const run = (fn: () => void, ok: string) => { try { fn(); toast(ok); } catch (e) { toast((e as Error).message, 'error'); } };

  const shell = (inner: React.ReactNode) => (
    <div className="client-page">
      <header className="client-top"><Logo sub="Hub de citas" />{from ? <Button size="sm" icon="back" onClick={back}>Volver</Button> : null}</header>
      <main id="main" className="client-main" tabIndex={-1}>{inner}</main>
      <footer className="client-foot small muted"><Icon name="shield" />No necesitas registrarte. Este enlace es personal y solo sirve para tu solicitud; no lo compartas.</footer>
    </div>
  );
  if (!a) return shell(<section className="client-card"><Empty title="Enlace no válido" text="Revisa el enlace que recibiste por WhatsApp." icon="link" /></section>);

  const needsConfirm = !!a.needsConfirm && !!a.date;
  const confirmed = !needsConfirm && ['Confirmada', 'Recordada', 'Reprogramada'].includes(a.status);
  const finalState = a.status === 'Realizada' || a.status === 'Cancelada' || a.status === 'En camino';
  return shell(
    <>
      <section className="client-card">
        <p className="muted small">Solicitud {a.id} · Factibilidad técnica</p>
        <h1>Hola, {a.name.split(' ')[0]}</h1>
        <p>{a.address}, {a.zone}</p>
        <div className="mini-map">
          <MapView D={data} R={routing} height="200px" label="Ubicación registrada de tu predio" sig={'c|' + a.id} wheel={false} maxZoom={16}
            draw={(c) => c.pin(c.ll(a.node), iconSvg('pin'), 'pin-place', { tip: 'Tu predio', z: 400 })} />
        </div>
        <p className="muted small">Ubicación registrada de tu predio. Si no es correcta, avísanos por WhatsApp.</p>
        <div className="visit-box">
          <span className="visit-box-icon"><Icon name="calendar" /></span>
          <div>
            <p className="small muted">Tu visita</p>
            <p className="visit-box-main">{a.date ? <>{cap(dateLong(a.date))}<br /><strong>{a.slot}</strong></> : 'Aún sin horario'}</p>
            <Chip status={a.status} />
            {a.eta && a.status === 'En camino' ? <p className="small">Llegada estimada del técnico: <strong>{a.eta}</strong></p> : null}
            {a.representative ? <p className="small">Te representará: {a.representative}</p> : null}
          </div>
        </div>
        {a.status === 'Realizada' ? <p className="client-msg ok"><Icon name="check" />La visita técnica se realizó. Te informaremos el resultado por WhatsApp.</p> : null}
        {a.status === 'Cancelada' ? <p className="client-msg"><Icon name="info" />Esta visita fue cancelada. Si necesitas una nueva, escríbenos por WhatsApp.</p> : null}
        {a.status === 'En camino' ? <p className="client-msg ok"><Icon name="nav" />El técnico ya va en camino. Ya no es posible cambiar el horario.</p> : null}
        {!finalState && a.status === 'Cliente ausente' ? <p className="client-msg warn"><Icon name="alert" />El técnico te visitó y no encontró a nadie. Elige un nuevo horario. Si el plazo de 3 días ya pasó, solo verás horarios que encajan en una ruta ya programada.</p> : null}
        {!finalState && needsConfirm ? <div className="btn-col"><Button variant="primary" size="lg" block icon="check" onClick={() => run(() => store.actions.confirm(a.id, 'link único'), '¡Listo! Tu visita está confirmada.')}>Confirmo este horario</Button></div> : null}
        {!finalState && confirmed ? <p className="client-msg ok"><Icon name="check" />Tu visita está confirmada. Te enviaremos un recordatorio por WhatsApp.</p> : null}
      </section>
      {finalState ? null : (
        <>
          <section className="client-card">
            <h2>{a.status === 'Cliente ausente' || !a.date ? 'Elige tu horario' : '¿Necesitas otro horario?'}</h2>
            <p className="muted small">Solo mostramos horarios en los que el técnico puede llegar a tiempo. La visita debe ser dentro de los 3 días desde tu solicitud ({dateShort(a.requested)}).</p>
            <Button block icon="zap" onClick={() => {
              const f = store.firstAvailable(a, true);
              if (!f) { toast('No hay horarios disponibles en este momento.', 'error'); return; }
              setUi({ clientUi: { ...C, date: f.date, slot: f.slot } });
            }}>Elegir el primer horario disponible</Button>
            <div className="client-slots"><SlotPicker a={a} selDate={C.date} selSlot={C.slot} staff={false} onPick={(date, slot) => setUi({ clientUi: { ...C, date, slot } })} /></div>
            {C.slot && C.date ? (
              <div className="sticky-cta">
                <Button variant="primary" size="lg" block icon="check" onClick={() => {
                  try { store.actions.clientPick(a.id, C.date!, C.slot!, 'link único'); setUi({ clientUi: EMPTY }); toast('¡Listo! Guardamos tu nuevo horario.'); window.scrollTo(0, 0); }
                  catch (e) { toast((e as Error).message, 'error'); }
                }}>{'Confirmar ' + dayLabel(C.date, store.today) + ' · ' + C.slot}</Button>
              </div>
            ) : null}
          </section>
          <section className="client-card">
            <h2>¿No estarás en casa?</h2>
            {C.rep ? (
              <form className="rep-form" onSubmit={(e) => {
                e.preventDefault();
                const v = repRef.current?.value ?? '';
                try { store.actions.representative(a.id, v, 'link único'); setUi({ clientUi: { ...C, rep: false } }); toast('Representante registrado.'); }
                catch (err) { toast((err as Error).message, 'error'); }
              }}>
                <Field label="Nombre y relación de quien te representará"><input ref={repRef} id="cli-rep" className="input" placeholder="Ej.: Rosa Mendoza (hermana)" autoComplete="off" /></Field>
                <p className="small muted">Debe ser mayor de edad y mostrar su documento de identidad al técnico.</p>
                <div className="btn-row"><Button onClick={() => setUi({ clientUi: { ...C, rep: false } })}>Cancelar</Button><Button type="submit" variant="primary" icon="user">Registrar representante</Button></div>
              </form>
            ) : <Button block icon="user" onClick={() => setUi({ clientUi: { ...C, rep: true } })}>Me representará otra persona</Button>}
            <button type="button" className="link-btn danger small" onClick={() => setUi({ modal: { type: 'cliCancel', id: a.id } })}>Ya no necesito la visita</button>
          </section>
        </>
      )}
      <Modal open={modal?.type === 'cliCancel'} onClose={() => setUi({ modal: null })} title="¿Cancelar tu visita?"
        footer={<><Button onClick={() => setUi({ modal: null })}>Volver</Button><Button variant="danger" icon="x" onClick={() => run(() => { store.actions.clientCancel(a.id); setUi({ modal: null }); }, 'Visita cancelada.')}>Sí, cancelar visita</Button></>}>
        <p>Si cancelas, el técnico no irá a tu predio. Podrás pedir una nueva visita por WhatsApp.</p>
      </Modal>
    </>
  );
}
