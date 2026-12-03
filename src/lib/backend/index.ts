/* Elige la capa de datos: Supabase si existen las variables de entorno; si no, este navegador. */
import { createLocalBackend } from './local';
import type { Backend } from './types';

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/* true cuando los datos se guardan en línea (Supabase). */
export const ONLINE = !!(URL_ && KEY);

let backend: Promise<Backend> | null = null;
export function getBackend(): Promise<Backend> {
  if (!backend) {
    backend = ONLINE
      ? import('./supabase').then((m) => m.createSupabaseBackend(URL_!, KEY!))
      : Promise.resolve(createLocalBackend());
  }
  return backend;
}

/* Solo para pruebas: fuerza un backend concreto. */
export function setBackendForTests(b: Backend | null) { backend = b ? Promise.resolve(b) : null; }

export type { Backend } from './types';
