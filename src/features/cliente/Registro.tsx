/* Registro del cliente desde el QR o un enlace de campaña (#/agendar?src=qr&campana=…).
 * Conversación paso a paso, como en WhatsApp: consentimiento → datos → verificación del
 * celular → dirección en el mapa → horario → quién recibe → recordatorios → resumen → código.
 * Diagrama y casos borde en docs/flujo-cliente.md. */
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useHub } from '../../app/domain';
import { navigate } from '../../app/router';
import { Button } from '../../components/ui/Button';
import { Icon, iconSvg } from '../../components/ui/Icon';
import { Logo } from '../../components/ui/Logo';
import { toast } from '../../components/ui/Toast';
import { CONTRACTOR_OF, ZONES, type Zone } from '../../lib/data/constants';
import { MapView } from '../../lib/geo/MapView';
import { createFunnel } from '../../lib/notifications/funnel';
import { downloadIcs } from '../../lib/notifications/ics';
import { pushSupported, subscribePush } from '../../lib/notifications/push';
import type { QuickOption } from '../../lib/rules/store';
import type { Appt, Receiver, ReminderChannel } from '../../lib/rules/types';
import { cap, dateLong, dayLabel } from '../../lib/utils/format';
import { districtOf, formatPhone, meters, normalizePhone, normalizeSpaces, validateAddress, validateDni, validateName, validateOtp, validatePhone, visitCode } from '../../lib/validation';

export const CONSENT_VERSION = '2026-12';
type Step = 'consent' | 'name' | 'dni' | 'phone' | 'otp' | 'address' | 'slot' | 'receiver' | 'channels' | 'summary' | 'saving' | 'done' | 'existing' | 'fuera';

interface Form {
  consentData: boolean; consentRem: boolean;
  name: string; dni: string; phone: string;
  address: string; pin: [number, number] | null; gps: [number, number] | null; zone: Zone | null;
  option: QuickOption | null; receiver: Receiver; channels: ReminderChannel[];
}
const EMPTY: Form = { consentData: false, consentRem: true, name: '', dni: '', phone: '', address: '', pin: null, gps: null, zone: null, option: null, receiver: { type: 'titular' }, channels: ['chat', 'calendario'] };

function Bot({ children }: { children: ReactNode }) {
  return <div className="msg msg-in"><div>{children}</div></div>;
}
function Me({ children }: { children: ReactNode }) {
  return <div className="msg msg-out"><p>{children}</p></div>;
}

export default function Registro({ origin, campaign }: { origin: 'qr' | 'link'; campaign: string }) {
  const { store, data, routing, backend, sync } = useHub();
  const [f, setF] = useState<Form>(EMPTY);
  const [step, setStep] = useState<Step>('consent');
  const [returnTo, setReturnTo] = useState<Step | null>(null);
  const [val, setVal] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [simCode, setSimCode] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [tick, setTick] = useState(0);
  const [created, setCreated] = useState<Appt | null>(null);
  const [existing, setExisting] = useState<string | null>(null);
  const funnel = useMemo(() => createFunnel(backend, origin, campaign), [backend, origin, campaign]);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { funnel.start(); return () => funnel.stop(); }, [funnel]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }); inputRef.current?.focus({ preventScroll: true }); setErr(''); }, [step]);
  useEffect(() => { if (resendAt <= Date.now()) return; const t = setInterval(() => setTick((x) => x + 1), 1000); return () => clearInterval(t); }, [resendAt, tick]);

  const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));
  /* Avanza al paso siguiente; si se vino desde el resumen para corregir un dato, vuelve a él
   * (salvo que la nueva dirección obligue a elegir otro horario). */
  const go = (s: Step, optionCleared = false) => {
    funnel.step(s); setVal('');
    if (returnTo && !(s === 'slot' && optionCleared)) { setStep(returnTo); setReturnTo(null); } else setStep(s);
  };
  const edit = (s: Step, v = '') => { setReturnTo('summary'); setVal(v); setStep(s); };
  const fail = (field: string, msg: string) => { setErr(msg); funnel.error(step, field, msg); };

  const options = useMemo(() => {
    if (!f.pin) return [];
    const node = data.graph.snap(f.pin[0], f.pin[1]);
    // Cada distrito lo atiende un contratista; si no tiene cupo, se ofrecen los del otro.
    const own = f.zone ? store.quickOptions({ node }, CONTRACTOR_OF[f.zone]) : [];
    return own.length ? own : store.quickOptions({ node }, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.pin, f.zone, store.state.version]);

  /* ---------- Pasos ---------- */
  function submitName(e: FormEvent) {
    e.preventDefault();
    const m = validateName(val); if (m) return fail('nombre', m);
    set({ name: normalizeSpaces(val) }); go('dni');
  }
  function submitDni(e: FormEvent) {
    e.preventDefault();
    const m = validateDni(val); if (m) return fail('dni', m);
    set({ dni: val.trim() }); go('phone');
  }
  async function submitPhone(e: FormEvent) {
    e.preventDefault();
    const m = validatePhone(val); if (m) return fail('celular', m);
    const phone = normalizePhone(val);
    setBusy(true);
    try {
      const tok = await backend.findOpen(f.dni, phone);
      if (tok) { setExisting(tok); set({ phone }); funnel.step('existente'); setStep('existing'); return; }
      const r = await backend.sendOtp(phone);
      setSimCode(r.simulated); setResendAt(Date.now() + 30_000);
      set({ phone }); setReturnTo(null); funnel.step('otp'); setVal(''); setStep('otp');
    } catch (ex) { fail('celular', (ex as Error).message); } finally { setBusy(false); }
  }
  async function resend() {
    setBusy(true);
    try { const r = await backend.sendOtp(f.phone); setSimCode(r.simulated); setResendAt(Date.now() + 30_000); toast('Te enviamos un nuevo código.'); }
    catch (ex) { toast((ex as Error).message, 'error'); } finally { setBusy(false); }
  }
  async function submitOtp(e: FormEvent) {
    e.preventDefault();
    const m = validateOtp(val); if (m) return fail('codigo', m);
    setBusy(true);
    try {
      const r = await backend.verifyOtp(f.phone, val.trim());
      if (r === 'ok') { go(f.pin ? 'summary' : 'address'); return; }
      fail('codigo', r === 'incorrecto' ? 'El código no coincide. Revisa el SMS e inténtalo otra vez.' : r === 'vencido' ? 'El código venció. Pide uno nuevo.' : 'Demasiados intentos. Espera 15 minutos y vuelve a intentarlo.');
    } catch (ex) { fail('codigo', (ex as Error).message); } finally { setBusy(false); }
  }
  function placePin(lat: number, lng: number, fromGps = false) {
    const zone = districtOf([lat, lng], data.graph.districts) as Zone | null;
    set({ pin: [lat, lng], zone, ...(fromGps ? { gps: [lat, lng] as [number, number] } : {}), option: null });
  }
  function useGps() {
    if (!navigator.geolocation) { toast('Tu navegador no permite compartir la ubicación. Marca tu predio en el mapa.', 'error'); return; }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setBusy(false); placePin(p.coords.latitude, p.coords.longitude, true); },
      () => { setBusy(false); toast('No pudimos obtener tu ubicación. Marca tu predio tocando el mapa.', 'error'); },
      { enableHighAccuracy: true, timeout: 10_000 }
    );
  }
  function submitAddress(e: FormEvent) {
    e.preventDefault();
    const m = validateAddress(val); if (m) return fail('direccion', m);
    if (!f.pin) return fail('ubicacion', 'Marca tu predio en el mapa o usa tu ubicación actual.');
    set({ address: normalizeSpaces(val) });
    if (!f.zone) { funnel.error('address', 'ubicacion', 'fuera de cobertura'); setStep('fuera'); return; }
    go('slot', !f.option);
  }
  function submitReceiver(e: FormEvent) {
    e.preventDefault();
    if (f.receiver.type !== 'titular') {
      const m = validateName(f.receiver.name ?? ''); if (m) return fail('receptor', 'Quién recibe: ' + m.toLowerCase());
      const p = validatePhone(f.receiver.phone ?? ''); if (p) return fail('receptor_celular', 'Celular de quien recibe: ' + p.toLowerCase());
      set({ receiver: { ...f.receiver, name: normalizeSpaces(f.receiver.name!), phone: normalizePhone(f.receiver.phone!) } });
    }
    go(f.consentRem ? 'channels' : 'summary');
  }

  async function save() {
    if (!f.option || !f.pin || !f.zone) return;
    setStep('saving');
    try {
      const node = data.graph.snap(f.pin[0], f.pin[1]);
      const n = data.graph.nodes[node];
      const dist = f.gps ? meters(f.gps, f.pin) : 0;
      const now = new Date().toISOString();
      const o = f.option;
      const a: Appt = {
        id: 'X-' + crypto.randomUUID().slice(0, 8), name: f.name, phone: f.phone, zone: f.zone, address: f.address, pt: [n.lat, n.lng], node,
        status: 'Confirmada', contractor: o.contractor, crew: null, requested: store.today, date: o.date, slot: o.slot,
        attempts: 0, addressValid: dist <= 300, dni: '', token: '', history: [], chat: [], representative: f.receiver.type === 'titular' ? null : f.receiver.name + ' (' + (f.receiver.type === 'familiar' ? 'familiar' : 'otra persona') + ')',
        comment: '', arrived: false, origin, campaign, receiver: f.receiver, visitCode: visitCode(), verified: false,
        consent: { version: CONSENT_VERSION, at: now, data: true, reminders: f.consentRem },
        flags: dist > 300 ? { direccionPorValidar: true } : {}, reminders: {}, channels: f.consentRem ? f.channels : [], geocodeDistance: Math.round(dist)
      };
      store.autoAssign(a, true);
      const via = origin === 'qr' ? 'QR' : 'enlace';
      store.log(a, 'registrada', 'Solicitud registrada por el cliente (' + via + (campaign !== 'general' ? ' · ' + campaign : '') + ')', 'Cliente', null);
      store.log(a, 'confirmo', 'Cliente agendó en línea · ' + o.date + ' · ' + o.slot, 'Cliente', null);
      if (a.crew) store.log(a, 'asignacion', 'Asignada automáticamente a Cuadrilla ' + a.crew + ' (' + store.zoneName(a.contractor, a.crew) + (a.assign?.mode === 'apoyo' ? ', apoyo' : '') + ')', 'Sistema', null);
      store.chat(a, 'pluz', 'Hola ' + f.name.split(' ')[0] + ', registramos tu solicitud de factibilidad técnica para ' + f.address + ', ' + f.zone + '.');
      store.chat(a, 'pluz', 'Tu visita quedó confirmada para ' + store.dayText(o.date) + ' de ' + o.slot + '. Tu código de visita es ' + a.visitCode + ': dáselo al técnico cuando llegue.', { link: true });
      const change = { seq: 0, id: a.id, contractor: a.contractor, kind: 'confirmacion', text: 'Nueva cita agendada por el cliente (' + via + ') · ' + o.date + ' · ' + o.slot, actor: 'Cliente', at: now };
      const r = await backend.register(a, f.dni, { data: true, reminders: f.consentRem, version: CONSENT_VERSION }, [change]);
      const final: Appt = { ...a, id: r.id, token: r.token };
      store.upsertAppt(final);
      store.addChange({ ...change, id: r.id });
      sync.markKnown(final);
      store.emit();
      if (f.channels.includes('push')) {
        void subscribePush().then((sub) => { if (sub) void backend.savePush(r.token, sub); }).catch(() => {});
      }
      funnel.finish(r.id);
      setCreated(final);
      setStep('done');
    } catch (ex) {
      funnel.error('summary', 'guardar', (ex as Error).message);
      toast('No pudimos guardar tu cita: ' + (ex as Error).message, 'error');
      setStep('summary');
    }
  }

  /* ---------- Vista ---------- */
  const order: Step[] = ['consent', 'name', 'dni', 'phone', 'otp', 'address', 'slot', 'receiver', 'channels', 'summary', 'saving', 'done'];
  const reached = (s: Step) => order.indexOf(step) > order.indexOf(s) || (returnTo === 'summary' && s !== step);
  const wait = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
  const opt = f.option;
  const receiverText = f.receiver.type === 'titular' ? 'Yo mismo(a)' : (f.receiver.name ?? '') + ' · ' + formatPhone(f.receiver.phone ?? '');
  const CH: [ReminderChannel, string][] = [['chat', 'Mensaje en esta página'], ['calendario', 'Agregar a mi calendario (.ics)'], ...(pushSupported() ? [['push', 'Notificación en este celular'] as [ReminderChannel, string]] : [])];
  const textInput = (props: { label: string; placeholder: string; mode?: 'numeric' | 'tel' | 'text'; max?: number; auto?: string; onSubmit: (e: FormEvent) => void; id: string }) => (
    <form className="reg-input" onSubmit={props.onSubmit} noValidate>
      <label className="sr-only" htmlFor={props.id}>{props.label}</label>
      <input ref={inputRef} id={props.id} className="input" value={val} onChange={(e) => { setVal(e.target.value); setErr(''); }} placeholder={props.placeholder}
        inputMode={props.mode ?? 'text'} maxLength={props.max} autoComplete={props.auto ?? 'off'} aria-invalid={!!err} aria-describedby={err ? props.id + '-err' : undefined} />
      <Button type="submit" variant="wa" icon="send" disabled={busy} aria-label="Enviar">{''}</Button>
      {err ? <p id={props.id + '-err'} className="reg-err" role="alert"><Icon name="alert" />{err}</p> : null}
    </form>
  );

  return (
    <div className="client-page reg-page">
      <header className="client-top"><Logo sub="Agenda tu visita técnica" /></header>
      <main id="main" className="client-main" tabIndex={-1}>
        <section className="phone reg-phone" aria-label="Conversación para agendar tu visita">
          <div className="phone-head"><span className="phone-avatar"><Icon name="chat" /></span><div><strong>Hub de citas</strong><span className="small">Visita técnica de factibilidad</span></div></div>
          <div className="chat reg-chat" aria-live="polite">
            <Bot><p>¡Hola! Te ayudo a agendar la <strong>visita técnica</strong> para evaluar la conexión eléctrica de tu predio. Toma unos 2 minutos.</p></Bot>
            <Bot>
              <p>Antes de empezar, necesitamos tu autorización para usar tus datos (nombre, DNI, celular y dirección) <strong>solo para agendar y realizar esta visita</strong>, según la Ley N.° 29733.</p>
              <p className="small"><a href="#/privacidad" target="_blank" rel="noopener">Leer el aviso de privacidad</a></p>
            </Bot>
            {step === 'consent' ? (
              <div className="reg-card">
                <label className="check"><input type="checkbox" checked={f.consentData} onChange={(e) => set({ consentData: e.target.checked })} /> Autorizo el uso de mis datos para agendar la visita (obligatorio).</label>
                <label className="check"><input type="checkbox" checked={f.consentRem} onChange={(e) => set({ consentRem: e.target.checked })} /> Quiero recibir recordatorios de mi visita (opcional).</label>
                {err ? <p className="reg-err" role="alert"><Icon name="alert" />{err}</p> : null}
                <Button variant="primary" block icon="check" onClick={() => (f.consentData ? go('name') : fail('consentimiento', 'Para agendar necesitamos tu autorización.'))}>Empezar</Button>
              </div>
            ) : <Me>Autorizo el uso de mis datos{f.consentRem ? ' y quiero recordatorios' : ''}.</Me>}

            {reached('consent') ? <Bot><p>¿Cuál es tu <strong>nombre completo</strong>? (como figura en tu DNI)</p></Bot> : null}
            {step === 'name' ? textInput({ id: 'reg-name', label: 'Nombre completo', placeholder: 'Ej.: María Quispe Huamán', auto: 'name', max: 80, onSubmit: submitName })
              : reached('name') ? <Me>{f.name}</Me> : null}

            {reached('name') ? <Bot><p>Gracias, {f.name.split(' ')[0]}. Escribe tu <strong>DNI</strong> (8 dígitos). Solo Pluz podrá verlo.</p></Bot> : null}
            {step === 'dni' ? textInput({ id: 'reg-dni', label: 'DNI', placeholder: '8 dígitos', mode: 'numeric', max: 8, onSubmit: submitDni })
              : reached('dni') ? <Me>DNI •••• {f.dni.slice(-4)}</Me> : null}

            {reached('dni') ? <Bot><p>¿A qué <strong>celular</strong> te escribimos? Te enviaremos un código para verificarlo.</p></Bot> : null}
            {step === 'phone' ? textInput({ id: 'reg-phone', label: 'Celular', placeholder: '9XX XXX XXX', mode: 'tel', max: 15, auto: 'tel', onSubmit: submitPhone })
              : reached('phone') || step === 'existing' ? <Me>{formatPhone(f.phone)}</Me> : null}

            {step === 'existing' && existing ? (
              <Bot>
                <p>Ya tienes una visita en curso con este DNI y celular. Puedes verla o cambiarla desde tu enlace personal.</p>
                <Button variant="primary" icon="link" onClick={() => navigate('#/c/' + existing)}>Ver mi cita</Button>
              </Bot>
            ) : null}

            {reached('phone') && step !== 'existing' ? (
              <Bot>
                <p>Escribe el <strong>código de 6 dígitos</strong> que enviamos a {formatPhone(f.phone)}.</p>
                {simCode && step === 'otp' ? <p className="reg-sim small"><Icon name="info" />Envío de SMS en modo simulado: tu código es <strong className="mono">{simCode}</strong></p> : null}
              </Bot>
            ) : null}
            {step === 'otp' ? (
              <>
                {textInput({ id: 'reg-otp', label: 'Código de verificación', placeholder: '6 dígitos', mode: 'numeric', max: 6, auto: 'one-time-code', onSubmit: submitOtp })}
                <div className="reg-links small">
                  <button type="button" className="link-btn" disabled={wait > 0 || busy} onClick={resend}>{wait > 0 ? 'Reenviar código en ' + wait + ' s' : 'Reenviar código'}</button>
                  <button type="button" className="link-btn" onClick={() => { setStep('phone'); setVal(f.phone); }}>Cambiar número</button>
                </div>
              </>
            ) : reached('otp') ? <Me>Código verificado ✓</Me> : null}

            {reached('otp') ? <Bot><p>¿Dónde es la visita? Escribe la <strong>dirección</strong> y marca el predio en el mapa (toca el mapa o usa tu ubicación).</p><p className="small muted">Atendemos {ZONES.length} distritos de Lima Norte, Lima Centro y Callao.</p></Bot> : null}
            {step === 'address' ? (
              <div className="reg-card">
                <div className="mini-map">
                  <MapView D={data} R={routing} height="240px" label="Marca tu predio en el mapa" sig="reg" wheel={false} maxZoom={18} onMapClick={(lat, lng) => placePin(lat, lng)}
                    draw={(c) => { c.districts(); if (f.pin) c.pin(f.pin, iconSvg('pin'), 'pin-place', { tip: 'Tu predio', z: 400 }); }} />
                </div>
                <div className="btn-row"><Button icon="nav" onClick={useGps} disabled={busy}>Usar mi ubicación actual</Button></div>
                {f.pin ? <p className={'small ' + (f.zone ? 'ok-text' : 'reg-err')}>{f.zone ? <><Icon name="check" />Predio en {f.zone}.</> : <><Icon name="alert" />Ese punto está fuera de la zona que atendemos.</>}</p> : <p className="small muted">Aún no marcas tu predio.</p>}
                {textInput({ id: 'reg-address', label: 'Dirección del predio', placeholder: 'Ej.: Av. Los Frutales 245 o Mz. B Lt. 12', auto: 'street-address', max: 120, onSubmit: submitAddress })}
              </div>
            ) : reached('address') ? <Me>{f.address} · {f.zone}</Me> : null}

            {step === 'fuera' ? (
              <Bot>
                <p>Lo sentimos: tu dirección está fuera de la zona de cobertura. Atendemos: <strong>{ZONES.join(', ')}</strong>.</p>
                <Button icon="pin" onClick={() => setStep('address')}>Corregir la ubicación</Button>
              </Bot>
            ) : null}

            {reached('address') ? <Bot><p>Estos son los <strong>horarios disponibles</strong> en los próximos 3 días hábiles, en los que el técnico puede llegar a tiempo:</p></Bot> : null}
            {step === 'slot' ? (
              <div className="msg-options reg-options">
                {options.length ? options.map((o, i) => (
                  <button key={i} type="button" className="msg-opt" onClick={() => { set({ option: o }); go('receiver'); }}>{cap(dayLabel(o.date, store.today))} · {o.slot}</button>
                )) : <p className="small">No hay horarios libres en este momento. Vuelve a intentarlo más tarde o escríbenos.</p>}
              </div>
            ) : reached('slot') && opt ? <Me>{cap(dateLong(opt.date))} · {opt.slot}</Me> : null}

            {reached('slot') ? <Bot><p>¿Quién recibirá al técnico? Debe ser mayor de edad.</p></Bot> : null}
            {step === 'receiver' ? (
              <form className="reg-card" onSubmit={submitReceiver} noValidate>
                <div className="seg" role="radiogroup" aria-label="Quién recibe al técnico">
                  {([['titular', 'Yo mismo(a)'], ['familiar', 'Un familiar'], ['otra', 'Otra persona']] as const).map(([k, l]) => (
                    <label key={k} className={'seg-opt' + (f.receiver.type === k ? ' is-on' : '')}><input type="radio" name="rcv" checked={f.receiver.type === k} onChange={() => set({ receiver: { ...f.receiver, type: k } })} />{l}</label>
                  ))}
                </div>
                {f.receiver.type !== 'titular' ? (
                  <>
                    <label className="field-label" htmlFor="rcv-name">Nombre de quien recibe</label>
                    <input id="rcv-name" className="input" value={f.receiver.name ?? ''} onChange={(e) => set({ receiver: { ...f.receiver, name: e.target.value } })} />
                    <label className="field-label" htmlFor="rcv-phone">Su celular</label>
                    <input id="rcv-phone" className="input" inputMode="tel" value={f.receiver.phone ?? ''} onChange={(e) => set({ receiver: { ...f.receiver, phone: e.target.value } })} />
                  </>
                ) : null}
                {err ? <p className="reg-err" role="alert"><Icon name="alert" />{err}</p> : null}
                <Button type="submit" variant="primary" block icon="check">Continuar</Button>
              </form>
            ) : reached('receiver') ? <Me>{receiverText}</Me> : null}

            {reached('receiver') && f.consentRem ? <Bot><p>¿Cómo quieres recibir los recordatorios? (24 horas y 2 horas antes)</p></Bot> : null}
            {step === 'channels' ? (
              <div className="reg-card">
                {CH.map(([k, l]) => (
                  <label key={k} className="check"><input type="checkbox" checked={f.channels.includes(k)} onChange={(e) => set({ channels: e.target.checked ? [...f.channels, k] : f.channels.filter((x) => x !== k) })} /> {l}</label>
                ))}
                <Button variant="primary" block icon="check" onClick={() => go('summary')}>Continuar</Button>
              </div>
            ) : reached('channels') && f.consentRem ? <Me>{f.channels.length ? CH.filter(([k]) => f.channels.includes(k)).map(([, l]) => l).join(' · ') : 'Sin recordatorios'}</Me> : null}

            {step === 'summary' || step === 'saving' ? (
              <Bot>
                <p><strong>Revisa tu solicitud</strong></p>
                <dl className="reg-sum">
                  <div><dt>Nombre</dt><dd>{f.name}</dd><button type="button" className="link-btn small" onClick={() => edit('name', f.name)}>Cambiar</button></div>
                  <div><dt>DNI</dt><dd>•••• {f.dni.slice(-4)}</dd><button type="button" className="link-btn small" onClick={() => edit('dni', f.dni)}>Cambiar</button></div>
                  <div><dt>Celular</dt><dd>{formatPhone(f.phone)}</dd></div>
                  <div><dt>Dirección</dt><dd>{f.address}, {f.zone}</dd><button type="button" className="link-btn small" onClick={() => edit('address', f.address)}>Cambiar</button></div>
                  <div><dt>Visita</dt><dd>{opt ? cap(dateLong(opt.date)) + ' · ' + opt.slot : '—'}</dd><button type="button" className="link-btn small" onClick={() => edit('slot')}>Cambiar</button></div>
                  <div><dt>Recibe</dt><dd>{receiverText}</dd><button type="button" className="link-btn small" onClick={() => edit('receiver')}>Cambiar</button></div>
                </dl>
                <Button variant="primary" size="lg" block icon="check" disabled={step === 'saving' || !opt} onClick={save}>{step === 'saving' ? 'Guardando…' : 'Confirmar mi visita'}</Button>
              </Bot>
            ) : null}

            {step === 'done' && created ? (
              <Bot>
                <p className="ok-text"><Icon name="check" /><strong>¡Listo! Tu visita quedó confirmada.</strong></p>
                <p>{cap(dateLong(created.date))} · <strong>{created.slot}</strong><br />Solicitud {created.id}</p>
                <div className="visit-code" aria-label={'Código de visita ' + created.visitCode}><span className="small">Código de visita</span><strong className="mono">{created.visitCode}</strong><span className="small">Dáselo al técnico cuando llegue.</span></div>
                <div className="btn-col">
                  <Button variant="primary" icon="link" onClick={() => navigate('#/c/' + created.token)}>Ver o cambiar mi cita</Button>
                  {f.channels.includes('calendario') ? <Button icon="calendar" onClick={() => downloadIcs(created, store.linkFor(created))}>Agregar a mi calendario</Button> : null}
                </div>
                <p className="small muted">Guarda este enlace para gestionar tu visita: <span className="mono break">{store.linkFor(created)}</span></p>
              </Bot>
            ) : null}
            <div ref={endRef} />
          </div>
        </section>
      </main>
      <footer className="client-foot small muted"><Icon name="shield" />Proyecto académico (Equipo 10 · Open Lab UPC). Tus datos se usan solo para esta visita. <a href="#/privacidad">Privacidad</a></footer>
    </div>
  );
}
