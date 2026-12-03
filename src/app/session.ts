/* Sesión y estado de la interfaz (Zustand). Solo vive en memoria: al recargar se cierra la sesión. */
import { create } from 'zustand';
import type { Account } from './accounts';

interface SessionState {
  account: Account | null;
  login: (a: Account) => void;
  logout: () => void;
}

export const useSession = create<SessionState>((set) => ({
  account: null,
  login: (account) => set({ account }),
  logout: () => set({ account: null })
}));
