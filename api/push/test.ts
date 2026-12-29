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
  sendWebPushNotification,
  timingSafeStringEqual,
  validatePushSubscription,
} from '../_lib/pushServer.js';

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

  const deviceId = computeDeviceId(subscription.endpoint);
  const authHash = computeAuthHash(subscription);

  try {
    const existingRaw = await redisCommand<string | null>(['HGET', DEVICES_HASH_KEY, deviceId]);
    const existing = parseDeviceRecord(existingRaw);
    if (!existing || !timingSafeStringEqual(existing.authHash, authHash)) {
      sendJson(res, 404, { error: 'Thiết bị chưa bật thông báo nền, hãy bật lại trước khi thử.' });
      return;
    }

    const rateKey = `qltc:push:rl:${deviceId}`;
    const acquired = await redisCommand<string | null>(['SET', rateKey, '1', 'EX', 10, 'NX']);
    if (acquired !== 'OK') {
      sendJson(res, 429, { error: 'Vui lòng chờ vài giây trước khi thử lại.' });
      return;
    }

    const result = await sendWebPushNotification(
      subscription,
      {
        title: 'Thử đẩy nền · Hũ Tài Chính',
        body: 'Kết nối máy chủ đẩy thành công! Nhắc nhở sẽ báo kể cả khi tắt màn hình.',
        tag: `test_bg_${Date.now()}`,
        url: '/?tab=hub&section=reminders',
      },
      req
    );

    if (result === 'gone') {
      sendJson(res, 410, { error: 'Đăng ký thông báo đã hết hạn, hãy bật lại.' });
      return;
    }
    if (result !== 'ok') {
      sendJson(res, 502, { error: 'Không gửi được thông báo thử nghiệm.' });
      return;
    }

    sendJson(res, 200, { ok: true });
  } catch {
    sendJson(res, 502, { error: 'Push test failed' });
  }
}
