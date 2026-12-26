import {
  type ApiRequest,
  type ApiResponse,
  isSameOriginRequest,
  sendJson,
} from '../_lib/pushServer.js';
import { isLarkConfigured, testLarkConnectionServer } from '../_lib/larkServer.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  if (!isSameOriginRequest(req)) {
    sendJson(res, 403, { error: 'Forbidden origin' });
    return;
  }

  if (!isLarkConfigured()) {
    sendJson(res, 503, { error: 'Chưa cấu hình biến môi trường Lark Sheet trên Vercel.' });
    return;
  }

  try {
    const result = await testLarkConnectionServer();
    sendJson(res, 200, { ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không kiểm tra được kết nối Lark Sheet';
    sendJson(res, 502, { ok: false, error: message });
  }
}
