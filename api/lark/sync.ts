import {
  type ApiRequest,
  type ApiResponse,
  isSameOriginRequest,
  readJsonBody,
  sendJson,
} from '../_lib/pushServer.js';
import {
  batchSyncLarkExpensesServer,
  deleteLarkExpenseServer,
  isLarkConfigured,
  upsertLarkExpenseServer,
  validateEntryId,
  validateLarkExpense,
} from '../_lib/larkServer.js';

const MAX_SYNC_BATCH = 500;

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

  const parsedBody = await readJsonBody(req, 262_144);
  if (!parsedBody.ok) {
    sendJson(res, parsedBody.status ?? 400, { error: parsedBody.error ?? 'Invalid JSON' });
    return;
  }

  const body =
    parsedBody.data && typeof parsedBody.data === 'object' && !Array.isArray(parsedBody.data)
      ? (parsedBody.data as Record<string, unknown>)
      : {};

  const action = typeof body.action === 'string' ? body.action.trim() : '';

  try {
    if (action === 'upsert') {
      const expense = validateLarkExpense(body.entry);
      if (!expense) {
        sendJson(res, 400, { error: 'Dữ liệu khoản chi không hợp lệ.' });
        return;
      }
      const result = await upsertLarkExpenseServer(expense);
      sendJson(res, 200, { ok: true, ...result });
      return;
    }

    if (action === 'delete') {
      const rawIds = Array.isArray(body.entryIds)
        ? body.entryIds
        : body.entryId
          ? [body.entryId]
          : [];
      if (rawIds.length === 0 || rawIds.length > MAX_SYNC_BATCH) {
        sendJson(res, 400, { error: 'Danh sách mã khoản chi không hợp lệ.' });
        return;
      }
      const validIds: string[] = [];
      for (const raw of rawIds) {
        const id = validateEntryId(raw);
        if (id) validIds.push(id);
      }
      if (validIds.length === 0) {
        sendJson(res, 400, { error: 'Không có mã khoản chi hợp lệ.' });
        return;
      }
      const result = await deleteLarkExpenseServer(validIds);
      sendJson(res, 200, { ok: true, ...result });
      return;
    }

    if (action === 'sync_all') {
      const rawEntries = Array.isArray(body.entries) ? body.entries : [];
      if (rawEntries.length > MAX_SYNC_BATCH) {
        sendJson(res, 400, { error: `Tối đa ${MAX_SYNC_BATCH} khoản chi mỗi lần đồng bộ.` });
        return;
      }
      const validEntries = rawEntries
        .map((item) => validateLarkExpense(item))
        .filter((item): item is NonNullable<typeof item> => Boolean(item));

      const result = await batchSyncLarkExpensesServer(validEntries);
      sendJson(res, 200, { ok: true, ...result, total: validEntries.length });
      return;
    }

    sendJson(res, 400, { error: 'Hành động đồng bộ không hợp lệ.' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Đồng bộ Lark Sheet thất bại.';
    sendJson(res, 502, { ok: false, error: message });
  }
}
