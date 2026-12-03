import { addDays, slotsFor } from '../../lib/data/calendar';
import type { ContractorId } from '../../lib/data/constants';
import type { HubStore } from '../../lib/rules/store';

export const LOCKED = ['Cancelada', 'Realizada', 'Cliente ausente'];

export function workdays(today: string): string[] {
  const out: string[] = [];
  let d = today;
  while (out.length < 6) { if (slotsFor(d).length) out.push(d); d = addDays(d, 1); }
  return out;
}
export const mine = (store: HubStore, c: ContractorId) => store.state.appts.filter((a) => a.contractor === c);
export const newCount = (store: HubStore, c: ContractorId) => store.state.changes.filter((x) => x.contractor === c && x.seq > store.state.lastSeen[c]).length;
