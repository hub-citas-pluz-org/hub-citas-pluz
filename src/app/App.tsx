/* Aplicación: enlace del cliente (#/c/<token>), registro por QR (#/agendar), aviso de privacidad,
 * modo presentación, inicio de sesión o el espacio de cada rol. */
import { lazy, Suspense, useEffect } from 'react';
import { Toaster } from '../components/ui/Toast';
import type { Scope } from '../lib/backend/sync';
import { HubProvider, Loading } from './domain';
import { Login } from './Login';
import { parseRoute, useHash } from './router';
import { restoreSession, useSession } from './session';

const PluzApp = lazy(() => import('../features/pluz/PluzApp'));
const ContratistaApp = lazy(() => import('../features/contratista/ContratistaApp'));
const TecnicoApp = lazy(() => import('../features/tecnico/TecnicoApp'));
const ClientePage = lazy(() => import('../features/cliente/ClientePage'));
const Registro = lazy(() => import('../features/cliente/Registro'));
const Privacidad = lazy(() => import('../features/cliente/Privacidad'));
const Presentacion = lazy(() => import('../features/reportes/Presentacion'));

export function App() {
  const route = parseRoute(useHash());
  const account = useSession((s) => s.account);
  const restored = useSession((s) => s.restored);
  useEffect(() => { void restoreSession(); }, []);
  const loading = <Loading text="Preparando tu espacio…" />;

  if (route.name === 'privacidad') return <Suspense fallback={loading}><Privacidad /></Suspense>;

  let body;
  let scope: Scope;
  if (route.name === 'client') { scope = { kind: 'client', token: route.token }; body = <ClientePage token={route.token} />; }
  else if (route.name === 'registro') { scope = { kind: 'registro' }; body = <Registro origin={route.origin} campaign={route.campaign} />; }
  else if (!restored) return loading;
  else if (!account) return <><Login /><Toaster /></>;
  else {
    scope = { kind: 'staff', role: account.role };
    if (route.name === 'presentacion' && account.role === 'pluz') body = <Presentacion campaign={route.campaign} />;
    else if (account.role === 'pluz') body = <PluzApp />;
    else if (account.role === 'contratista') body = <ContratistaApp />;
    else body = <TecnicoApp />;
  }

  return (
    <>
      <HubProvider scope={scope} fallback={loading}>
        <Suspense fallback={loading}>{body}</Suspense>
      </HubProvider>
      <Toaster />
    </>
  );
}
