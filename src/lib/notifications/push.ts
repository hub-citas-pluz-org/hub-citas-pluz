/* Suscripción a notificaciones (Web Push). Necesita VITE_VAPID_PUBLIC_KEY y el service worker. */
const KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

export const pushSupported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && typeof Notification !== 'undefined';

function b64ToBytes(s: string) {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/* Pide permiso y devuelve la suscripción (o null si no se puede). */
export async function subscribePush(): Promise<PushSubscriptionJSON | null> {
  if (!pushSupported()) return null;
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return null;
  if (!KEY) return null; // Sin clave VAPID: solo notificaciones locales con la página abierta.
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(KEY) }));
  return sub.toJSON();
}
