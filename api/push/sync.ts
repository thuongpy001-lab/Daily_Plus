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
import { mergeFiredMapOnSync, sanitizeReminders } from '../_lib/schedule.js';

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

  const deviceId = computeDeviceId(subscription.endpoint);
  const authHash = computeAuthHash(subscription);
  const nextReminders = sanitizeReminders(body.reminders);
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

    const fired = mergeFiredMapOnSync(
      existing ? existing.reminders : [],
      nextReminders,
      existing ? existing.fired : {},
      nowMs
    );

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
