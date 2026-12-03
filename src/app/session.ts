/* Sesión (Zustand). En modo local se recuerda mientras la pestaña esté abierta; en modo en
 * línea la mantiene Supabase Auth. */
import { create } from 'zustand';
import { getBackend, ONLINE } from '../lib/backend';
import type { Account } from './accounts';
import { forgetHubs } from './domain';

interface SessionState {
  account: Account | null;
  restored: boolean;
  login: (a: Account) => void;
  logout: () => void;
}

export const useSession = create<SessionState>((set) => ({
  account: null,
  restored: false,
  login: (account) => set({ account }),
  logout: () => {
    set({ account: null });
    void getBackend().then((b) => b.signOut());
    if (ONLINE) forgetHubs();
  }
}));

/* Recupera la sesión guardada al abrir la página. */
export async function restoreSession() {
  try {
    const b = await getBackend();
    const acc = await b.restore();
    useSession.setState({ account: acc, restored: true });
  } catch {
    useSession.setState({ restored: true });
  }
}
