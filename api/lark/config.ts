import {
  type ApiRequest,
  type ApiResponse,
  sendJson,
} from '../_lib/pushServer.js';
import { buildLarkSheetUrl, getLarkConfig } from '../_lib/larkServer.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const config = getLarkConfig();
  sendJson(res, 200, {
    configured: Boolean(config),
    hasSheetId: Boolean(config?.sheetId),
    sheetUrl: config ? buildLarkSheetUrl(config) : null,
  });
}
