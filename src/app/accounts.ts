/* Cuentas del modo sin servidor (adaptador en memoria). En la fase 2 se reemplazan por
 * Supabase Auth: el rol y el contratista vendrán de los metadatos del usuario.
 * Las cuentas de prueba se documentan solo en el README. */
import type { ContractorId } from '../lib/data/constants';

export type Role = 'pluz' | 'contratista' | 'tecnico';

export interface Account {
  user: string;
  role: Role;
  name: string;
  contractor?: ContractorId;
  crew?: string;
}

const TEST_PASSWORD = 'Prueba2026!';

const ACCOUNTS: Account[] = [
  { user: 'pluz@hubcitas.test', role: 'pluz', name: 'Ejecutivo comercial' },
  { user: 'contratista.a@hubcitas.test', role: 'contratista', name: 'Planificación A', contractor: 'A' },
  { user: 'contratista.b@hubcitas.test', role: 'contratista', name: 'Planificación B', contractor: 'B' },
  ...(['A', 'B'] as const).flatMap((c) => ['1', '2', '3'].map((n) => ({
    user: `tecnico.${c.toLowerCase()}${n}@hubcitas.test`, role: 'tecnico' as const, name: `Técnico ${c}${n}`, contractor: c, crew: n
  })))
];

export function authenticate(user: string, password: string): Account | null {
  const acc = ACCOUNTS.find((a) => a.user === user.trim().toLowerCase());
  if (!acc || password !== TEST_PASSWORD) return null;
  return acc;
}
