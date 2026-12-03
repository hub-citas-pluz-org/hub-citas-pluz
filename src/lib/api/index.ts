/* Elige el adaptador de datos: Supabase si están configuradas la URL y la clave pública
 * (VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY al compilar); si no, el modo en memoria. */
import type { DataAdapter } from './types';
import { crearAdaptadorMemoria, type BaseMemoria } from './memoria';

export * from './types';

let api: DataAdapter | null = null;
let baseMemoria: (() => Promise<BaseMemoria>) | null = null;

/* La app indica cómo armar la semilla del modo en memoria (necesita la red vial). */
export function configurarMemoria(fn: () => Promise<BaseMemoria>) { baseMemoria = fn; }

export const usaSupabase = () => !!(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);

export async function obtenerApi(): Promise<DataAdapter> {
  if (api) return api;
  if (usaSupabase()) {
    const { crearAdaptadorSupabase } = await import('./supabase');
    api = crearAdaptadorSupabase(import.meta.env.VITE_SUPABASE_URL as string, import.meta.env.VITE_SUPABASE_ANON_KEY as string);
  } else {
    api = crearAdaptadorMemoria(() => {
      if (!baseMemoria) throw new Error('Falta configurar la base del modo en memoria.');
      return baseMemoria();
    });
  }
  return api;
}
