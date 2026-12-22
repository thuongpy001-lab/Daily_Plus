import {
  type ApiRequest,
  type ApiResponse,
  DEVICES_HASH_KEY,
  MAX_DEVICES,
  computeAuthHash,
  computeDeviceId,
  isPushServerConfigured,
  isSameOriginRequest,
  parseDeviceRecord,
  readJsonBody,
  redisCommand,
  sendJson,
  timingSafeStringEqual,
  validatePushSubscription,
} from '../_lib/pushServer.js';
import {
  mergeFiredMapOnSync,
  reminderScheduleFingerprint,
  sanitizeReminders,
} from '../_lib/schedule.js';

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

function isRecentDoneKey(doneValue: string, nowMs: number): boolean {
  if (!doneValue.startsWith('done:')) return false;
  const datePart = doneValue.slice(5, 15);
  const parsed = Date.parse(`${datePart}T12:00:00Z`);
  if (!Number.isFinite(parsed)) return false;
  const diff = nowMs - parsed;
  return diff >= -36 * 60 * 60 * 1000 && diff <= 48 * 60 * 60 * 1000;
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  if (!isPushServerConfigured()) {
    sendJson(res, 503, { error: 'Background push is not configured' });
    return;
  }

  if (!isSameOriginRequest(req)) {
    sendJson(res, 403, { error: 'Forbidden origin' });
    return;
  }

  const parsedBody = await readJsonBody(req, 32_768);
  if (!parsedBody.ok) {
    sendJson(res, parsedBody.status ?? 400, { error: parsedBody.error ?? 'Invalid JSON' });
    return;
  }

  const body =
    parsedBody.data && typeof parsedBody.data === 'object' && !Array.isArray(parsedBody.data)
      ? (parsedBody.data as Record<string, unknown>)
      : {};

  const subscription = validatePushSubscription(body.subscription);
  if (!subscription) {
    sendJson(res, 400, { error: 'Invalid push subscription' });
    return;
  }

  const resetDoneSet = new Set<string>();
  if (Array.isArray(body.resetDoneIds)) {
    for (const rawId of body.resetDoneIds) {
      if (resetDoneSet.size >= 50) break;
      if (typeof rawId === 'string') {
        const trimmed = rawId.trim();
        if (VALID_ID_RE.test(trimmed)) resetDoneSet.add(trimmed);
      }
    }
  }

  const deviceId = computeDeviceId(subscription.endpoint);
  const authHash = computeAuthHash(subscription);
  const rawNextReminders = sanitizeReminders(body.reminders);
  const nowMs = Date.now();

  try {
    const existingRaw = await redisCommand<string | null>(['HGET', DEVICES_HASH_KEY, deviceId]);
    const existing = parseDeviceRecord(existingRaw);

    if (existing) {
      if (!timingSafeStringEqual(existing.authHash, authHash)) {
        sendJson(res, 403, { error: 'Subscription ownership mismatch' });
        return;
      }
    } else {
      const totalDevices = await redisCommand<number>(['HLEN', DEVICES_HASH_KEY]);
      if (typeof totalDevices === 'number' && totalDevices >= MAX_DEVICES) {
        sendJson(res, 507, { error: 'Device capacity reached' });
        return;
      }
    }

    const existingById = new Map((existing ? existing.reminders : []).map((r) => [r.id, r]));
    const nextReminders = rawNextReminders.map((nextRem) => {
      if (resetDoneSet.has(nextRem.id)) {
        return { ...nextRem, lastNotifiedFor: undefined };
      }
      const prevRem = existingById.get(nextRem.id);
      if (
        !prevRem ||
        !prevRem.lastNotifiedFor ||
        reminderScheduleFingerprint(prevRem) !== reminderScheduleFingerprint(nextRem) ||
        !isRecentDoneKey(prevRem.lastNotifiedFor, nowMs)
      ) {
        return nextRem;
      }
      const prevOcc = prevRem.lastNotifiedFor.slice(5);
      const nextOcc =
        nextRem.lastNotifiedFor && nextRem.lastNotifiedFor.startsWith('done:')
          ? nextRem.lastNotifiedFor.slice(5)
          : '';
      if (!nextOcc || prevOcc > nextOcc) {
        return { ...nextRem, lastNotifiedFor: prevRem.lastNotifiedFor };
      }
      return nextRem;
    });

    const fired = mergeFiredMapOnSync(
      existing ? existing.reminders : [],
      nextReminders,
      existing ? existing.fired : {},
      nowMs
    );
    if (resetDoneSet.size > 0) {
      for (const key of Object.keys(fired)) {
        const remId = key.split(':')[1];
        if (remId && resetDoneSet.has(remId)) {
          delete fired[key];
        }
      }
    }

    const record = {
      subscription,
      authHash,
      reminders: nextReminders,
      fired,
      updatedAt: nowMs,
    };

    await redisCommand(['HSET', DEVICES_HASH_KEY, deviceId, JSON.stringify(record)]);
    sendJson(res, 200, { ok: true, count: nextReminders.length });
  } catch {
    sendJson(res, 502, { error: 'Failed to sync push schedule' });
  }
}
