// ArbAR Terminal — Service Worker para alertas de arbitraje (> 1.5% spread)

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  const payload = event.data;
  if (!payload || payload.type !== 'SHOW_SPREAD_ALERT') return;

  const title = payload.title || '🔥 ArbAR · Oportunidad > 1,5%';
  const body =
    payload.body || 'Spread neto elevado detectado en la terminal de arbitraje.';
  const tag = payload.tag || 'arbar-spread-alert';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      renotify: true,
      requireInteraction: false,
      silent: false,
      data: { url: payload.url || '/' },
    })
  );
});

self.addEventListener('push', (event) => {
  let title = '🔥 ArbAR · Oportunidad Detectada';
  let body = 'Se detectó un spread superior al 1,5% neto en vivo.';
  try {
    const data = event.data ? event.data.json() : null;
    if (data?.title) title = data.title;
    if (data?.body) body = data.body;
  } catch {
    const txt = event.data ? event.data.text() : '';
    if (txt) body = txt;
  }

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag: 'arbar-spread-push',
      renotify: true,
      data: { url: '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if ('focus' in client) {
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
