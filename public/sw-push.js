const PUSH_FIRED_CACHE = 'qltc-push-fired-v1';
const PUSH_ACK_CACHE = 'qltc-push-ack-v1';

async function broadcastEvent(message) {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel('qltc_push_events');
      channel.postMessage(message);
      channel.close();
    }
  } catch {
    // Ignore BroadcastChannel errors
  }

  try {
    const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clientList) {
      client.postMessage(message);
    }
  } catch {
    // Ignore client messaging errors
  }
}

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

  await broadcastEvent({ type: 'PUSH_FIRED', tag });
}

async function recordAckedOccurrence(reminderId, occKey) {
  if (!reminderId || !occKey) return;
  try {
    if ('caches' in self) {
      const cache = await self.caches.open(PUSH_ACK_CACHE);
      await cache.put(
        new Request(`/_push_ack/${encodeURIComponent(reminderId)}/${encodeURIComponent(occKey)}`),
        new Response(String(Date.now()), {
          headers: { 'Content-Type': 'text/plain' },
        })
      );
    }
  } catch {
    // Ignore cache write errors
  }

  await broadcastEvent({ type: 'PUSH_ACK', reminderId, occKey });
}

async function ackOccurrenceOnServer(reminderId, occKey) {
  if (!reminderId || !occKey) return;
  try {
    const sub = await self.registration.pushManager.getSubscription();
    if (!sub) return;
    await fetch('/api/push/ack', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: sub.toJSON(),
        reminderId,
        occKey,
      }),
    });
  } catch {
    // Offline or transient error — cache ack will sync when app opens
  }
}

async function closeMatchingNotifications(reminderId, occKey) {
  try {
    const list = await self.registration.getNotifications();
    for (const n of list) {
      const data = n.data || {};
      if (data.reminderId === reminderId && data.occKey === occKey) {
        n.close();
      }
    }
  } catch {
    // Ignore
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
  const reminderId =
    typeof payload.reminderId === 'string' && payload.reminderId.trim()
      ? payload.reminderId.trim().slice(0, 128)
      : '';
  const occKey =
    typeof payload.occKey === 'string' && payload.occKey.trim()
      ? payload.occKey.trim().slice(0, 32)
      : '';

  const options = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
    renotify: false,
    requireInteraction: true,
    vibrate: [200, 100, 200],
    data: {
      url: sanitizeTargetUrl(payload.url),
      ...(reminderId ? { reminderId } : {}),
      ...(occKey ? { occKey } : {}),
    },
    ...(reminderId && occKey
      ? { actions: [{ action: 'done', title: 'Đã xong hôm nay' }] }
      : {}),
  };

  event.waitUntil(
    Promise.all([self.registration.showNotification(title, options), recordFiredTag(tag)])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const targetUrl = sanitizeTargetUrl(data.url);
  const reminderId = typeof data.reminderId === 'string' ? data.reminderId : '';
  const occKey = typeof data.occKey === 'string' ? data.occKey : '';

  const tasks = [];
  if (reminderId && occKey) {
    tasks.push(recordAckedOccurrence(reminderId, occKey));
    tasks.push(ackOccurrenceOnServer(reminderId, occKey));
    tasks.push(closeMatchingNotifications(reminderId, occKey));
  }

  // If user tapped the explicit "Đã xong hôm nay" action button, silently complete without forcing open
  if (event.action !== 'done') {
    tasks.push(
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
  }

  event.waitUntil(Promise.all(tasks));
});
