import {
  type ApiRequest,
  type ApiResponse,
  getVapidPublicKey,
  isPushServerConfigured,
  sendJson,
} from '../_lib/pushServer.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const configured = isPushServerConfigured();
  sendJson(res, 200, {
    configured,
    publicKey: configured ? getVapidPublicKey() : null,
  });
}
