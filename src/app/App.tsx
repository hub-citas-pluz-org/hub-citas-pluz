/* Aplicación: enlace del cliente (#/c/<token>), inicio de sesión o el espacio de cada rol. */
import { lazy, Suspense } from 'react';
import { Toaster } from '../components/ui/Toast';
import { HubProvider, Loading, type Fuente } from './domain';
import { Login } from './Login';
import { parseRoute, useHash } from './router';
import { useSession } from './session';

const PluzApp = lazy(() => import('../features/pluz/PluzApp'));
const ContratistaApp = lazy(() => import('../features/contratista/ContratistaApp'));
const TecnicoApp = lazy(() => import('../features/tecnico/TecnicoApp'));
const ClientePage = lazy(() => import('../features/cliente/ClientePage'));

export function App() {
  const route = parseRoute(useHash());
  const account = useSession((s) => s.account);
  const loading = <Loading text="Preparando tu espacio…" />;

  let body;
  if (route.name === 'client') body = <ClientePage token={route.token} />;
  else if (!account) return <><Login /><Toaster /></>;
  else if (account.role === 'pluz') body = <PluzApp />;
  else if (account.role === 'contratista') body = <ContratistaApp />;
  else body = <TecnicoApp />;

  const fuente: Fuente = route.name === 'client' ? { tipo: 'cliente', token: route.token } : { tipo: 'personal', usuario: account!.user };
  return (
    <>
      <HubProvider fuente={fuente} fallback={loading}>
        <Suspense fallback={loading}>{body}</Suspense>
      </HubProvider>
      <Toaster />
    </>
  );
}
