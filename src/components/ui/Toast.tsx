/* Aviso flotante (anunciado por lectores de pantalla). */
import { create } from 'zustand';
import { Icon } from './Icon';

type Tone = 'ok' | 'error' | 'info';
interface ToastState { msg: string; tone: Tone; show: boolean; n: number }
const useToastStore = create<ToastState>(() => ({ msg: '', tone: 'ok', show: false, n: 0 }));

let timer: ReturnType<typeof setTimeout> | undefined;
export function toast(msg: string, tone: Tone = 'ok') {
  useToastStore.setState((s) => ({ msg, tone, show: true, n: s.n + 1 }));
  clearTimeout(timer);
  timer = setTimeout(() => useToastStore.setState({ show: false }), tone === 'error' ? 6000 : 4000);
}

export function Toaster() {
  const { msg, tone, show } = useToastStore();
  return (
    <div className={'toast toast-' + tone + (show ? ' show' : '')} role="status" aria-live="polite">
      {msg ? <><Icon name={tone === 'error' ? 'alert' : tone === 'info' ? 'info' : 'check'} /><span>{msg}</span></> : null}
    </div>
  );
}
