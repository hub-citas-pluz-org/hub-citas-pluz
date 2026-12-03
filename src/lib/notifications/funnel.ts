/* Registro de eventos del formulario del cliente (embudo para Reportes). No guarda datos
 * personales: solo el paso, el campo con error y el tipo de error. */
import type { Backend } from '../backend';
import type { FunnelEvent } from '../rules/types';

export function createFunnel(backend: Backend, origin: 'link' | 'qr', campaign: string) {
  const session = crypto.randomUUID();
  let done = false;
  let last = 'inicio';
  const send = (e: Omit<FunnelEvent, 'session' | 'origin' | 'campaign' | 'at'>) => {
    void backend.logEvent({ ...e, session, origin, campaign, at: new Date().toISOString() }).catch(() => {});
  };
  const onLeave = () => { if (!done) send({ step: last, type: 'abandono' }); done = true; };
  window.addEventListener('pagehide', onLeave);
  return {
    session,
    start() { send({ step: 'inicio', type: 'inicio' }); },
    step(step: string) { last = step; send({ step, type: 'paso' }); },
    error(step: string, field: string, detail: string) { send({ step, type: 'error', field, detail }); },
    finish(apptId: string) { done = true; send({ step: 'fin', type: 'fin', apptId }); },
    stop() { window.removeEventListener('pagehide', onLeave); }
  };
}
