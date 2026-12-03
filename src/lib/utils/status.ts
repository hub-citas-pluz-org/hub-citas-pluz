/* Colores de los chips de estado: dos tonos (fondo / texto), sin punto. PROMPT.md, sección 5. */
import type { Status } from '../data/constants';

export const STATUS_COLORS: Record<Status, { bg: string; fg: string }> = {
  'Pendiente de contacto': { bg: '#ECEFF1', fg: '#37474F' },
  'Franja ofrecida': { bg: '#FFF4E0', fg: '#7A4F01' },
  'Confirmada': { bg: '#E0F2F1', fg: '#00695C' },
  'Recordada': { bg: '#E6EDF8', fg: '#1E4A8C' },
  'En camino': { bg: '#EEE8F8', fg: '#5B3FA8' },
  'Realizada': { bg: '#E4F5EA', fg: '#1B6E35' },
  'Reprogramada': { bg: '#FBE9E1', fg: '#A3410F' },
  'Cancelada': { bg: '#ECEFEE', fg: '#3C4744' },
  'Cliente ausente': { bg: '#FDE8E8', fg: '#B42318' },
  'No realizada': { bg: '#F3E8EE', fg: '#7B1E4A' }
};
