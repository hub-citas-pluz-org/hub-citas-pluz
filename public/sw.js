/* Service worker: notificaciones push y funcionamiento básico sin conexión (página principal). */
const CACHE = 'hubcitas-v1';
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./'])).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match('./')));
});
self.addEventListener('push', (e) => {
  let d = { title: 'Hub de citas', body: '' };
  try { d = e.data.json(); } catch { d.body = e.data ? e.data.text() : ''; }
  e.waitUntil(self.registration.showNotification(d.title, { body: d.body, icon: 'favicon.svg', data: d.url || './' }));
});
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil(self.clients.openWindow(e.notification.data || './')); });
