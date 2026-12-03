/* Máquina de estados de una solicitud (PROMPT.md, sección 6.2). La base de datos aplica la
 * misma tabla (supabase/migrations/20261203000200_reglas.sql) y rechaza cualquier otro cambio.
 * Además del diagrama, se permite lo que la interfaz ya ofrecía: Pluz o el contratista pueden
 * reprogramar una solicitud pendiente o en camino, y una reprogramada puede recordarse o salir. */
import type { Status } from '../data/constants';

export const TRANSICIONES: readonly [Status, Status][] = [
  ['Pendiente de contacto', 'Franja ofrecida'],
  ['Pendiente de contacto', 'Confirmada'],
  ['Pendiente de contacto', 'Reprogramada'],
  ['Pendiente de contacto', 'Cancelada'],
  ['Franja ofrecida', 'Confirmada'],
  ['Franja ofrecida', 'Reprogramada'],
  ['Franja ofrecida', 'Cancelada'],
  ['Confirmada', 'Recordada'],
  ['Confirmada', 'En camino'],
  ['Confirmada', 'Reprogramada'],
  ['Confirmada', 'Cancelada'],
  ['Recordada', 'En camino'],
  ['Recordada', 'Reprogramada'],
  ['Recordada', 'Cancelada'],
  ['Reprogramada', 'Confirmada'],
  ['Reprogramada', 'Recordada'],
  ['Reprogramada', 'En camino'],
  ['Reprogramada', 'Cancelada'],
  ['En camino', 'Realizada'],
  ['En camino', 'Cliente ausente'],
  ['En camino', 'No realizada'],
  ['En camino', 'Reprogramada'],
  ['En camino', 'Cancelada'],
  ['Cliente ausente', 'Reprogramada']
];

const SET = new Set(TRANSICIONES.map(([a, b]) => a + '→' + b));
export const transicionValida = (desde: Status, hacia: Status) => desde === hacia || SET.has(desde + '→' + hacia);
