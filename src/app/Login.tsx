/* Inicio de sesión: tarjeta blanca sobre el fondo azul, tarjetas de rol con check,
 * campos con ícono y botón para mostrar la contraseña. Sin credenciales precargadas. */
import { useState, type FormEvent } from 'react';
import { Button } from '../components/ui/Button';
import { Icon, type IconName } from '../components/ui/Icon';
import { Logo } from '../components/ui/Logo';
import { obtenerApi } from '../lib/api';
import type { Role } from './accounts';
import { useSession } from './session';
import { LoginBackdrop } from './LoginBackdrop';

const ROLES: Record<Role, { name: string; desc: string; icon: IconName }> = {
  pluz: { name: 'Pluz', desc: 'Seguimiento de todas las solicitudes y citas', icon: 'building' },
  contratista: { name: 'Contratista', desc: 'Agenda por zona y asignación de cuadrillas', icon: 'team' },
  tecnico: { name: 'Técnico', desc: 'Tu ruta del día', icon: 'helmet' }
};

export function Login() {
  const login = useSession((s) => s.login);
  const [role, setRole] = useState<Role | null>(null);
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!role) { setError('Elige tu rol para continuar.'); return; }
    if (!user.trim() || !pass) { setError('Escribe tu usuario y tu contraseña.'); return; }
    setBusy(true);
    try {
      const api = await obtenerApi();
      const acc = await api.iniciarSesion(user, pass);
      if (acc.role !== role) {
        await api.cerrarSesion();
        setError(`Esta cuenta no pertenece al rol ${ROLES[role].name}.`);
        return;
      }
      setError('');
      login(acc);
    } catch (err) {
      setError((err as Error).name === 'ErrorDatos' ? (err as Error).message : 'No se pudo iniciar sesión. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page" id="main">
      <LoginBackdrop />
      <div className="login-card">
        <Logo size="lg" sub="Hub de citas" />
        <h1 className="login-title">Ingresa a tu espacio</h1>
        <p className="login-sub">Elige tu rol para continuar.</p>
        <div className="role-grid" role="group" aria-label="Rol">
          {(Object.keys(ROLES) as Role[]).map((k) => (
            <button key={k} type="button" className={'role-card' + (role === k ? ' is-on' : '')} aria-pressed={role === k} onClick={() => { setRole(k); setError(''); }}>
              <span className="role-icon"><Icon name={ROLES[k].icon} /></span>
              <span className="role-name">{ROLES[k].name}</span>
              <span className="role-desc">{ROLES[k].desc}</span>
              {role === k ? <span className="role-check"><Icon name="check" /></span> : null}
            </button>
          ))}
        </div>
        <form className="login-form" onSubmit={submit} noValidate>
          <label className="field">
            <span className="field-label">Usuario</span>
            <span className="input-wrap">
              <Icon name="user" />
              <input id="login-user" className="input" value={user} onChange={(e) => setUser(e.target.value)} autoComplete="username" inputMode="email" placeholder="tu.usuario@empresa.pe" />
            </span>
          </label>
          <label className="field">
            <span className="field-label">Contraseña</span>
            <span className="input-wrap">
              <Icon name="lock" />
              <input id="login-pass" className="input has-toggle" type={show ? 'text' : 'password'} value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" />
              <button type="button" className="pass-toggle" onClick={() => setShow((v) => !v)} aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={show}>
                <Icon name={show ? 'eyeOff' : 'eye'} />
              </button>
            </span>
          </label>
          {error ? <p className="login-error" role="alert"><Icon name="alert" />{error}</p> : null}
          <Button type="submit" variant="primary" icon="chevron" disabled={busy} aria-busy={busy}>{busy ? 'Ingresando…' : 'Ingresar'}</Button>
        </form>
      </div>
    </main>
  );
}
