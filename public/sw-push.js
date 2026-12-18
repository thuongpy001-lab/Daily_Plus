const PUSH_FIRED_CACHE = 'qltc-push-fired-v1';

async function recordFiredTag(tag) {
  if (!tag || typeof tag !== 'string') return;
  try {
    if ('caches' in self) {
      const cache = await self.caches.open(PUSH_FIRED_CACHE);
      await cache.put(
        new Request(`/_push_fired/${encodeURIComponent(tag)}`),
        new Response(String(Date.now()), {
          headers: { 'Content-Type': 'text/plain' },
        })
      );
    }
  } catch {
    // Ignore cache write errors
  }

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel('qltc_push_events');
      channel.postMessage({ type: 'PUSH_FIRED', tag });
      channel.close();
    }
  } catch {
    // Ignore BroadcastChannel errors
  }

  try {
    const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clientList) {
      client.postMessage({ type: 'PUSH_FIRED', tag });
    }
  } catch {
    // Ignore client messaging errors
  }
}

function sanitizeTargetUrl(rawUrl) {
  if (typeof rawUrl === 'string' && rawUrl.startsWith('/') && !rawUrl.startsWith('//')) {
    return rawUrl;
  }
  return '/';
}

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : '' };
  }

  const tag =
    typeof payload.tag === 'string' && payload.tag.trim()
      ? payload.tag.trim().slice(0, 200)
      : `push_${Date.now()}`;
  const title =
    typeof payload.title === 'string' && payload.title.trim()
      ? payload.title.trim().slice(0, 180)
      : 'Nhắc nhở · Hũ Tài Chính';
  const body = typeof payload.body === 'string' ? payload.body.slice(0, 360) : '';

  const options = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
    renotify: false,
    requireInteraction: true,
    vibrate: [200, 100, 200],
    data: { url: sanitizeTargetUrl(payload.url) },
  };

  event.waitUntil(
    Promise.all([self.registration.showNotification(title, options), recordFiredTag(tag)])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = sanitizeTargetUrl(event.notification.data && event.notification.data.url);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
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
