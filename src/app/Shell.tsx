/* Estructura de escritorio (Pluz y Contratista): barra superior con logo, menú lateral y
 * menú de usuario con "Cerrar sesión". */
import { useEffect, type ReactNode } from 'react';
import { Icon, type IconName } from '../components/ui/Icon';
import { Logo } from '../components/ui/Logo';
import { UserMenu } from '../components/ui/UserMenu';
import { obtenerApi } from '../lib/api';
import { cerrarHubs } from './domain';
import { useSession } from './session';
import { resetUi, setUi, useUi } from './ui-state';

export interface NavItem { key: string; label: string; icon: IconName; badge?: number | string }

export function useLogout() {
  const logout = useSession((s) => s.logout);
  return () => {
    resetUi(); logout(); cerrarHubs();
    void obtenerApi().then((api) => api.cerrarSesion()).catch(() => undefined);
  };
}

export function Shell({ items, current, onGo, space, children }: { items: NavItem[]; current: string; onGo: (k: string) => void; space: string; children: ReactNode }) {
  const account = useSession((s) => s.account)!;
  const nav = useUi((s) => s.nav);
  const logout = useLogout();
  useEffect(() => { document.getElementById('main')?.focus({ preventScroll: true }); }, [current]);
  return (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Saltar al contenido</a>
      <header className="topbar">
        <button className="btn btn-icon nav-toggle" onClick={() => setUi({ nav: !nav })} aria-label="Abrir menú" aria-expanded={nav}><Icon name="menu" /></button>
        <Logo sub="Hub de citas" />
        <span className="space-label">{space}</span>
        <div className="topbar-right">
          <UserMenu name={account.name} detail={account.user} onLogout={logout} />
        </div>
      </header>
      <div className="layout">
        <nav className={'sidebar' + (nav ? ' is-open' : '')} aria-label="Menú principal">
          {items.map((it) => (
            <button key={it.key} className={'nav-item' + (current === it.key ? ' is-on' : '')} aria-current={current === it.key ? 'page' : undefined}
              onClick={() => { onGo(it.key); setUi({ nav: false, selected: null }); window.scrollTo(0, 0); }}>
              <Icon name={it.icon} /><span>{it.label}</span>
              {it.badge ? <span className="nav-badge">{it.badge}</span> : null}
            </button>
          ))}
        </nav>
        <main className="content" id="main" tabIndex={-1}>{children}</main>
      </div>
    </>
  );
}

export function PageHead({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div><h1>{title}</h1>{sub ? <p className="muted">{sub}</p> : null}</div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </div>
  );
}
