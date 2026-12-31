const PUSH_FIRED_CACHE = 'qltc-push-fired-v1';
const PUSH_ACK_CACHE = 'qltc-push-ack-v1';
const PUSH_OPEN_CACHE = 'qltc-push-open-v1';

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function parseReminderFromTag(tag) {
  if (typeof tag !== 'string') return null;
  const match = tag.match(/^(?:pre|due|rep):([^:]+):(\d{4}-\d{2}-\d{2}@\d{2}:\d{2})(?::\d+)?$/);
  if (!match) return null;
  return { reminderId: match[1], occKey: match[2] };
}

function extractReminderMeta(notification) {
  const data = (notification && notification.data) || {};
  let reminderId = typeof data.reminderId === 'string' ? data.reminderId.trim() : '';
  let occKey = typeof data.occKey === 'string' ? data.occKey.trim() : '';
  if (!reminderId || !occKey) {
    const parsed = parseReminderFromTag(notification && notification.tag);
    if (parsed) {
      reminderId = reminderId || parsed.reminderId;
      occKey = occKey || parsed.occKey;
    }
  }
  return { reminderId, occKey };
}

function resolveRemindersTargetUrl(rawUrl, reminderId) {
  if (typeof rawUrl === 'string' && rawUrl.startsWith('/') && !rawUrl.startsWith('//')) {
    if (rawUrl.includes('section=reminders')) {
      if (reminderId && !rawUrl.includes('reminderId=')) {
        const sep = rawUrl.includes('?') ? '&' : '?';
        return `${rawUrl}${sep}reminderId=${encodeURIComponent(reminderId)}`;
      }
      return rawUrl;
    }
    if (rawUrl !== '/') {
      return rawUrl;
    }
  }
  return reminderId
    ? `/?tab=hub&section=reminders&reminderId=${encodeURIComponent(reminderId)}`
    : '/?tab=hub&section=reminders';
}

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

async function recordPendingOpenReminders(openMsg) {
  try {
    if ('caches' in self) {
      const cache = await self.caches.open(PUSH_OPEN_CACHE);
      await cache.put(
        new Request('/_push_open/latest'),
        new Response(JSON.stringify(openMsg), {
          headers: { 'Content-Type': 'application/json' },
        })
      );
    }
  } catch {
    // Ignore cache write errors
  }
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
    // Offline or transient error — URL/cache ack will sync when app opens
  }
}

async function closeMatchingNotifications(reminderId, occKey) {
  try {
    const list = await self.registration.getNotifications();
    for (const n of list) {
      const meta = extractReminderMeta(n);
      if (meta.reminderId === reminderId && meta.occKey === occKey) {
        n.close();
      }
    }
  } catch {
    // Ignore
  }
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
  const parsedFromTag = parseReminderFromTag(tag);
  const reminderId =
    (typeof payload.reminderId === 'string' && payload.reminderId.trim()
      ? payload.reminderId.trim().slice(0, 128)
      : '') || (parsedFromTag ? parsedFromTag.reminderId : '');
  const occKey =
    (typeof payload.occKey === 'string' && payload.occKey.trim()
      ? payload.occKey.trim().slice(0, 32)
      : '') || (parsedFromTag ? parsedFromTag.occKey : '');

  const repeat = payload.repeat === 'monthly' ? 'monthly' : 'weekly';
  const doneTitle = repeat === 'monthly' ? 'Đã xong tháng này' : 'Đã xong hôm nay';

  const options = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
    renotify: false,
    requireInteraction: true,
    vibrate: [200, 100, 200],
    data: {
      url: resolveRemindersTargetUrl(payload.url, reminderId),
      repeat,
      ...(reminderId ? { reminderId } : {}),
      ...(occKey ? { occKey } : {}),
    },
    ...(reminderId && occKey
      ? { actions: [{ action: 'done', title: doneTitle }] }
      : {}),
  };

  event.waitUntil(
    Promise.all([self.registration.showNotification(title, options), recordFiredTag(tag)])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const { reminderId, occKey } = extractReminderMeta(event.notification);
  const targetPath = resolveRemindersTargetUrl(data.url, reminderId);

  const run = async () => {
    // Only the explicit action button ("Đã xong hôm nay" / "Đã xong tháng này") silently completes it
    if (event.action === 'done') {
      const ackTasks = [];
      if (reminderId && occKey) {
        ackTasks.push(recordAckedOccurrence(reminderId, occKey));
        ackTasks.push(ackOccurrenceOnServer(reminderId, occKey));
        ackTasks.push(closeMatchingNotifications(reminderId, occKey));
      }
      await Promise.all(ackTasks);
      return;
    }

    const openId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const targetWithOpenId = targetPath.includes('?')
      ? `${targetPath}&openId=${encodeURIComponent(openId)}`
      : `${targetPath}?openId=${encodeURIComponent(openId)}`;
    const absoluteTargetUrl = new URL(targetWithOpenId, self.location.origin).href;

    // Persist intent BEFORE focusing/opening so frozen/cold-starting PWAs never drop navigation
    const openMsg = {
      type: 'PUSH_OPEN_REMINDERS',
      openId,
      at: Date.now(),
      ...(reminderId ? { reminderId } : {}),
      ...(occKey ? { occKey } : {}),
    };
    await recordPendingOpenReminders(openMsg);

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('qltc_push_events');
        channel.postMessage(openMsg);
        channel.close();
      }
    } catch {
      // Ignore BroadcastChannel errors
    }

    const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const sameOriginClients = clientList.filter(
      (c) => typeof c.url === 'string' && c.url.startsWith(self.location.origin)
    );
    const orderedClients = sameOriginClients.length > 0 ? sameOriginClients : clientList;

    for (const client of orderedClients) {
      try {
        client.postMessage(openMsg);
      } catch {
        // Ignore
      }
      if ('focus' in client) {
        try {
          await client.focus();
          return;
        } catch {
          // Continue to next client or openWindow
        }
      }
    }

    if (self.clients.openWindow) {
      await self.clients.openWindow(absoluteTargetUrl);
    }
  };

  event.waitUntil(run());
});
