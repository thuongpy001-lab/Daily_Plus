import {
  type ApiRequest,
  type ApiResponse,
  DEVICES_HASH_KEY,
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

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const OCC_KEY_RE = /^\d{4}-\d{2}-\d{2}@\d{2}:\d{2}$/;

function hasExplicitCrossOrigin(req: ApiRequest): boolean {
  const origin = req.headers.origin;
  const hasOrigin = Array.isArray(origin)
    ? Boolean(origin[0] && origin[0].trim())
    : typeof origin === 'string' && Boolean(origin.trim());
  if (!hasOrigin) return false;
  return !isSameOriginRequest(req);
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

  // Service Worker fetches on iOS Safari may omit Origin; block explicit cross-origin requests
  if (hasExplicitCrossOrigin(req)) {
    sendJson(res, 403, { error: 'Forbidden origin' });
    return;
  }

  const parsedBody = await readJsonBody(req, 8_192);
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

  const reminderId = typeof body.reminderId === 'string' ? body.reminderId.trim() : '';
  const occKey = typeof body.occKey === 'string' ? body.occKey.trim() : '';
  if (!VALID_ID_RE.test(reminderId) || !OCC_KEY_RE.test(occKey)) {
    sendJson(res, 400, { error: 'Invalid reminder acknowledgement payload' });
    return;
  }

  const deviceId = computeDeviceId(subscription.endpoint);
  const authHash = computeAuthHash(subscription);
  const nextDone = `done:${occKey}`;

  try {
    const existingRaw = await redisCommand<string | null>(['HGET', DEVICES_HASH_KEY, deviceId]);
    const existing = parseDeviceRecord(existingRaw);
    if (!existing) {
      sendJson(res, 404, { error: 'Device not registered' });
      return;
    }

    if (!timingSafeStringEqual(existing.authHash, authHash)) {
      sendJson(res, 403, { error: 'Subscription ownership mismatch' });
      return;
    }

    let matched = false;
    let changed = false;
    const updatedReminders = existing.reminders.map((rem) => {
      if (rem.id !== reminderId) return rem;
      matched = true;
      const curDone = rem.lastNotifiedFor && rem.lastNotifiedFor.startsWith('done:')
        ? rem.lastNotifiedFor.slice(5)
        : '';
      if (curDone && curDone >= occKey) {
        return rem;
      }
      changed = true;
      return { ...rem, lastNotifiedFor: nextDone };
    });

    if (matched && changed) {
      const nextRecord = {
        ...existing,
        reminders: updatedReminders,
        updatedAt: Date.now(),
      };
      await redisCommand(['HSET', DEVICES_HASH_KEY, deviceId, JSON.stringify(nextRecord)]);
    }

    sendJson(res, 200, { ok: true, reminderId, occKey, updated: changed });
  } catch {
    sendJson(res, 502, { error: 'Failed to acknowledge reminder' });
  }
}
