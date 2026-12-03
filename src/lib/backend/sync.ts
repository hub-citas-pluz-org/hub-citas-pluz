/* Sincroniza el estado compartido con la capa de datos.
 * - Hacia afuera: tras cada acción, guarda solo las citas y cambios nuevos o modificados.
 * - Hacia adentro: aplica lo que llega de otros dispositivos o pestañas sin volver a enviarlo. */
import type { ContractorId } from '../data/constants';
import type { HubStore } from '../rules/store';
import type { Appt, RouteCfg } from '../rules/types';
import type { Backend } from './types';

export type Scope =
  | { kind: 'staff'; role: 'pluz' | 'contratista' | 'tecnico' }
  | { kind: 'client'; token: string }
  | { kind: 'registro' };

const SEEN_KEY = (c: ContractorId) => 'hubcitas:visto:' + c;
export function loadSeen(): Partial<Record<ContractorId, number>> {
  const out: Partial<Record<ContractorId, number>> = {};
  for (const c of ['A', 'B'] as ContractorId[]) {
    try { const v = localStorage.getItem(SEEN_KEY(c)); if (v) out[c] = Number(v); } catch { /* nada */ }
  }
  return out;
}

export function attachSync(store: HubStore, backend: Backend, scope: Scope, onError: (msg: string) => void) {
  const json = (a: Appt) => JSON.stringify(a);
  const known = new Map(store.state.appts.map((a) => [a.id, json(a)]));
  const knownCfg: Record<string, string> = { A: JSON.stringify(store.state.routeCfg.A), B: JSON.stringify(store.state.routeCfg.B) };
  let pushed = store.state.seq;
  let remote = false;
  let queue: Promise<unknown> = Promise.resolve();
  const enqueue = (fn: () => Promise<unknown>) => { queue = queue.then(fn).catch((e: Error) => onError(e.message)); };

  const unsub = store.subscribe(() => {
    if (remote) return;
    const st = store.state;
    const changed = st.appts.filter((a) => known.get(a.id) !== json(a) && !a.id.startsWith('X-'));
    const fresh = st.changes.filter((c) => c.seq > pushed);
    changed.forEach((a) => known.set(a.id, json(a)));
    pushed = st.seq;
    for (const c of ['A', 'B'] as ContractorId[]) {
      try { localStorage.setItem(SEEN_KEY(c), String(st.lastSeen[c])); } catch { /* nada */ }
      const cfg = JSON.stringify(st.routeCfg[c]);
      if (scope.kind === 'staff' && cfg !== knownCfg[c]) { knownCfg[c] = cfg; enqueue(() => backend.saveConfig('ruta:' + c, st.routeCfg[c])); }
    }
    if (!changed.length && !fresh.length) return;
    if (scope.kind === 'staff') {
      enqueue(async () => { await backend.saveAppts(changed); await backend.saveChanges(fresh); });
    } else if (scope.kind === 'client') {
      const own = changed.find((a) => a.token === scope.token);
      if (own) enqueue(() => backend.saveOwn(scope.token, own, fresh.filter((c) => c.id === own.id)));
    }
    // En "registro" la cita nueva se guarda explícitamente con backend.register().
  });

  const stop = backend.watch({
    appt(a) {
      if (known.get(a.id) === json(a)) return;
      remote = true;
      try {
        // El DNI no viaja: se conserva el que ya teníamos en memoria (solo en el navegador de Pluz).
        const prev = store.state.appts.find((x) => x.id === a.id);
        const merged = prev && !a.dni && prev.dni ? { ...a, dni: prev.dni } : a;
        known.set(a.id, json(merged));
        store.upsertAppt(merged);
        store.emit();
      } finally { remote = false; }
    },
    change(c) {
      remote = true;
      try { if (store.addChange(c)) { pushed = store.state.seq; store.emit(); } } finally { remote = false; }
    },
    config(key, value) {
      if (!key.startsWith('ruta:')) return;
      const c = key.slice(5) as ContractorId;
      const v = JSON.stringify(value);
      if (v === knownCfg[c]) return;
      remote = true;
      try { knownCfg[c] = v; store.setRouteCfg(c, value as RouteCfg); } finally { remote = false; }
    }
  }, scope.kind === 'staff' ? 'staff' : 'public', scope.kind === 'client' ? scope.token : undefined);

  return {
    /* Marca una cita como ya guardada (por ejemplo, tras registrarla con su número definitivo). */
    markKnown(a: Appt) { known.set(a.id, json(a)); pushed = store.state.seq; },
    flush: () => queue,
    stop() { unsub(); stop(); }
  };
}
export type Sync = ReturnType<typeof attachSync>;
