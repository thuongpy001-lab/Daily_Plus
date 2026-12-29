import {
  type ApiRequest,
  type ApiResponse,
  DEVICES_HASH_KEY,
  DEVICE_STALE_MS,
  isPushServerConfigured,
  parseDeviceRecord,
  redisCommand,
  redisPipeline,
  sendJson,
  sendWebPushNotification,
  verifyCronAuth,
} from '../_lib/pushServer.js';
import { collectDueServerNotifications } from '../_lib/schedule.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const authStatus = verifyCronAuth(req);
  if (authStatus === 'unconfigured') {
    sendJson(res, 503, { error: 'Cron secret is not configured' });
    return;
  }
  if (authStatus === 'unauthorized') {
    sendJson(res, 401, { error: 'Unauthorized' });
    return;
  }

  if (!isPushServerConfigured()) {
    sendJson(res, 503, { error: 'Background push is not configured' });
    return;
  }

  const nowMs = Date.now();

  try {
    const lockAcquired = await redisCommand<string | null>([
      'SET',
      'qltc:push:ticklock',
      String(nowMs),
      'EX',
      30,
      'NX',
    ]);
    if (lockAcquired !== 'OK') {
      sendJson(res, 200, { ok: true, skipped: true });
      return;
    }

    const rawList = await redisCommand<string[] | null>(['HGETALL', DEVICES_HASH_KEY]);
    const entries: Array<[string, string]> = [];
    if (Array.isArray(rawList)) {
      for (let i = 0; i + 1 < rawList.length; i += 2) {
        entries.push([rawList[i], rawList[i + 1]]);
      }
    }

    const writes: Array<Array<string | number>> = [];
    let checked = 0;
    let sent = 0;
    let removed = 0;

    for (const [deviceId, rawJson] of entries) {
      checked += 1;
      const record = parseDeviceRecord(rawJson);
      if (!record || nowMs - record.updatedAt > DEVICE_STALE_MS) {
        writes.push(['HDEL', DEVICES_HASH_KEY, deviceId]);
        removed += 1;
        continue;
      }

      if (record.reminders.length === 0) {
        continue;
      }

      const { notifications, fired, dirty } = collectDueServerNotifications(
        record.reminders,
        record.fired,
        nowMs
      );

      let deviceGone = false;
      for (const note of notifications) {
        const result = await sendWebPushNotification(
          record.subscription,
          {
            title: note.title,
            body: note.body,
            tag: note.tag,
            url: `/?tab=hub&section=reminders&reminderId=${encodeURIComponent(note.reminderId)}`,
            repeat: note.repeat,
            reminderId: note.reminderId,
            occKey: note.occKey,
          },
          req
        );
        if (result === 'ok') {
          sent += 1;
        } else if (result === 'gone') {
          deviceGone = true;
          break;
        } else {
          delete fired[note.tag];
        }
      }

      if (deviceGone) {
        writes.push(['HDEL', DEVICES_HASH_KEY, deviceId]);
        removed += 1;
      } else if (dirty) {
        let baseRecord = record;
        let nextFired = fired;
        try {
          const latestRaw = await redisCommand<string | null>(['HGET', DEVICES_HASH_KEY, deviceId]);
          const latest = parseDeviceRecord(latestRaw);
          if (latest && latest.updatedAt !== record.updatedAt) {
            baseRecord = latest;
            const mergedFired: Record<string, number> = { ...latest.fired };
            const validIds = new Set(latest.reminders.map((r) => r.id));
            for (const [tag, ts] of Object.entries(fired)) {
              const remId = tag.split(':')[1];
              if (remId && validIds.has(remId) && !Object.prototype.hasOwnProperty.call(mergedFired, tag)) {
                mergedFired[tag] = ts;
              }
            }
            nextFired = mergedFired;
          }
        } catch {
          // Fall back to snapshot if re-read fails transiently
        }
        writes.push([
          'HSET',
          DEVICES_HASH_KEY,
          deviceId,
          JSON.stringify({ ...baseRecord, fired: nextFired }),
        ]);
      }
    }

    if (writes.length > 0) {
      await redisPipeline(writes);
    }

    sendJson(res, 200, { ok: true, checked, sent, removed });
  } catch {
    sendJson(res, 502, { error: 'Tick execution failed' });
  }
}
