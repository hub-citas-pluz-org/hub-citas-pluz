/* Agendamiento rápido: registra una solicitud y sugiere los horarios que mejor encajan en las rutas. */
import { useHub } from '../../app/domain';
import { PageHead } from '../../app/Shell';
import { EMPTY_QUICK, setUi, useUi, type QuickState } from '../../app/ui-state';
import { Button } from '../../components/ui/Button';
import { Chip, Tag } from '../../components/ui/Chip';
import { Empty } from '../../components/ui/Empty';
import { Field, Select } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { toast } from '../../components/ui/Toast';
import { CONTRACTORS, ZONES, type ContractorId, type Zone } from '../../lib/data/constants';
import { cap, dateLong, dayLabel } from '../../lib/utils/format';
import { openAsClient } from './Detalle';

const setQ = (patch: Partial<QuickState>) => setUi((s) => ({ quick: { ...s.quick, ...patch } }));
const setF = (patch: Partial<QuickState['form']>, reset = false) => setUi((s) => ({ quick: { ...s.quick, form: { ...s.quick.form, ...patch }, ...(reset ? { results: null } : {}) } }));

export function Rapido() {
  const { store, data } = useHub();
  const q = useUi((s) => s.quick);
  const f = q.form;
  if (q.created) {
    const a = store.find(q.created);
    return (
      <>
        <PageHead title="Agendamiento rápido" sub="Solicitud creada." />
        <section className="card success">
          <span className="success-icon"><Icon name="check" /></span>
          <h2>{a.id} · {a.name}</h2>
          <p><Chip status={a.status} /> {cap(dateLong(a.date))} · <strong>{a.slot}</strong> · {CONTRACTORS[a.contractor]}</p>
          <p className="muted">{a.status === 'Confirmada' ? 'La visita quedó confirmada. El cliente recibió el enlace único por WhatsApp.' : 'Se envió el WhatsApp con la franja propuesta y el enlace único para que el cliente confirme o elija otro horario sin registrarse.'}</p>
          <code className="link-url">{store.linkFor(a)}</code>
          <div className="btn-row">
            <Button variant="primary" icon="chat" onClick={() => setUi({ simId: a.id, simRep: false, pluzPage: 'simulador' })}>Ver en simulador</Button>
            <Button icon="link" onClick={() => openAsClient(a.token)}>Abrir enlace del cliente</Button>
            <Button icon="zap" onClick={() => setUi({ quick: structuredClone(EMPTY_QUICK) })}>Nuevo agendamiento</Button>
          </div>
        </section>
      </>
    );
  }
  const book = data.ADDRESS_BOOK[f.zone];
  const err = q.errors;
  const search = () => {
    const e: QuickState['errors'] = {};
    if (!f.name.trim()) e.name = 'Escribe el nombre del cliente.';
    if (!/^9\d{2} \d{3} \d{3}$/.test(f.phone.trim())) e.phone = 'Usa el formato 9XX XXX XXX.';
    if (!/^\d{8}$/.test(f.dni.trim())) e.dni = 'El DNI debe tener 8 dígitos.';
    if (Object.keys(e).length) { setQ({ errors: e, results: null }); toast('Revisa los datos marcados.', 'error'); return; }
    const [address, , , node] = book[+f.address];
    setQ({ errors: e, results: store.quickOptions({ node }, (f.contractor || null) as ContractorId | null), sel: 0 });
    void address;
  };
  const create = (mode: 'confirmar' | 'ofrecer') => {
    const o = q.results![q.sel];
    const [address, lat, lng, node] = book[+f.address];
    try {
      const a = store.actions.createQuick({ name: f.name, phone: f.phone, dni: f.dni, zone: f.zone, address, node, pt: [lat, lng] }, o, mode);
      setQ({ created: a.id });
      toast(mode === 'confirmar' ? 'Visita confirmada y enlace enviado.' : 'WhatsApp enviado con la franja propuesta.');
    } catch (e) { toast((e as Error).message, 'error'); }
  };
  return (
    <>
      <PageHead title="Agendamiento rápido" sub="Registra la solicitud y el sistema propone los horarios más cercanos que mejor encajan en las rutas de las cuadrillas." />
      <div className="quick">
        <form className="card quick-form" noValidate onSubmit={(e) => { e.preventDefault(); search(); }}>
          <h2 className="card-title"><Icon name="user" />Datos de la solicitud</h2>
          <Field label="Nombre del cliente" hint={err.name} error={!!err.name}>
            <input id="q-name" className={'input' + (err.name ? ' is-error' : '')} value={f.name} onChange={(e) => setF({ name: e.target.value })} placeholder="Ej.: Andrea Quispe" autoComplete="off" />
          </Field>
          <div className="field-row">
            <Field label="Teléfono" hint={err.phone || 'Formato 9XX XXX XXX'} error={!!err.phone}>
              <input id="q-phone" className={'input' + (err.phone ? ' is-error' : '')} value={f.phone} onChange={(e) => setF({ phone: e.target.value })} placeholder="9XX XXX XXX" inputMode="tel" />
            </Field>
            <Field label="DNI" hint={err.dni || 'Solo visible para Pluz'} error={!!err.dni}>
              <input id="q-dni" className={'input' + (err.dni ? ' is-error' : '')} value={f.dni} onChange={(e) => setF({ dni: e.target.value })} placeholder="8 dígitos" inputMode="numeric" maxLength={8} />
            </Field>
          </div>
          <div className="field-row">
            <Field label="Zona"><Select id="q-zone" options={[...ZONES]} value={f.zone} onChange={(v) => setF({ zone: v as Zone, address: '0' }, true)} /></Field>
            <Field label="Dirección"><Select id="q-addr" options={book.map((x, i) => [String(i), x[0]] as [string, string])} value={f.address} onChange={(v) => setF({ address: v }, true)} /></Field>
          </div>
          <Field label="Contratista"><Select id="q-con" options={[['', 'Automático (menor impacto en rutas)'], ['A', 'Contratista A'], ['B', 'Contratista B']]} value={f.contractor} onChange={(v) => setF({ contractor: v }, true)} /></Field>
          <div className="btn-row"><Button type="submit" variant="primary" icon="search">Buscar horarios</Button></div>
        </form>
        <section className="card quick-results" aria-live="polite">
          <h2 className="card-title"><Icon name="zap" />Horarios sugeridos</h2>
          {q.results === null ? <p className="muted">Completa los datos y pulsa «Buscar horarios». Se evalúan los días 1 a 3 desde hoy, la capacidad de cada franja y el desvío que causaría en cada ruta.</p>
            : q.results.length ? (
              <>
                <div className="opt-list" role="radiogroup" aria-label="Horarios sugeridos">
                  {q.results.map((o, i) => (
                    <button key={i} type="button" role="radio" aria-checked={q.sel === i} className={'opt' + (q.sel === i ? ' is-on' : '')} onClick={() => setQ({ sel: i })}>
                      <span className="opt-main"><strong>{dayLabel(o.date, store.today)} · {o.slot}</strong><span className="muted small">Día {o.n} · {CONTRACTORS[o.contractor]} · Cuadrilla {o.crew} {o.role === 'apoyo' ? '(apoyo de zona más cercana)' : '(su zona)'}</span></span>
                      <span className="opt-side">{i === 0 ? <Tag tone="green">Recomendado</Tag> : null}<span className="small">+{Math.round(o.detour)} min de ruta</span></span>
                    </button>
                  ))}
                </div>
                <div className="btn-row">
                  <Button variant="wa" icon="send" onClick={() => create('ofrecer')}>Ofrecer por WhatsApp</Button>
                  <Button variant="primary" icon="check" onClick={() => create('confirmar')}>Confirmar ahora (cliente en línea)</Button>
                </div>
              </>
            ) : <Empty title="Sin horarios" text="No hay franjas libres dentro del plazo para esta dirección." />}
        </section>
      </div>
    </>
  );
}
