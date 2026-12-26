export interface LarkExpensePayload {
  entryId: string;
  sessionDate: string;
  ticketTitle: string;
  amount: number;
  detail: string;
  hasImage: boolean;
  updatedAt: string;
}

export interface LarkConfigStatus {
  configured: boolean;
  hasSheetId: boolean;
  sheetUrl: string | null;
}

function sanitizeLarkSheetUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const allowedHost =
      host === 'larksuite.com' ||
      host.endsWith('.larksuite.com') ||
      host === 'feishu.cn' ||
      host.endsWith('.feishu.cn');
    if (
      parsed.protocol === 'https:' &&
      !parsed.username &&
      !parsed.password &&
      allowedHost
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export interface LarkActionResult {
  ok: boolean;
  message: string;
  sheetTitle?: string;
  rowCount?: number;
  updated?: number;
  appended?: number;
}

async function parseJsonSafe(resp: Response): Promise<Record<string, unknown>> {
  try {
    const data = await resp.json();
    return data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 15_000
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchLarkConfig(): Promise<LarkConfigStatus> {
  try {
    const resp = await fetchWithTimeout(
      '/api/lark/config',
      {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      },
      8_000
    );
    if (!resp.ok) return { configured: false, hasSheetId: false, sheetUrl: null };
    const data = await parseJsonSafe(resp);
    return {
      configured: Boolean(data.configured),
      hasSheetId: Boolean(data.hasSheetId),
      sheetUrl: sanitizeLarkSheetUrl(data.sheetUrl),
    };
  } catch {
    return { configured: false, hasSheetId: false, sheetUrl: null };
  }
}

export async function testLarkConnection(): Promise<LarkActionResult> {
  try {
    const resp = await fetchWithTimeout('/api/lark/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const data = await parseJsonSafe(resp);
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        message: typeof data.error === 'string' ? data.error : 'Không kết nối được Lark Sheet.',
      };
    }
    const sheetTitle = typeof data.sheetTitle === 'string' ? data.sheetTitle : 'Lark Sheet';
    const rowCount = typeof data.rowCount === 'number' ? data.rowCount : 0;
    return {
      ok: true,
      sheetTitle,
      rowCount,
      message: `Kết nối tốt "${sheetTitle}" (${rowCount} dòng).`,
    };
  } catch {
    return { ok: false, message: 'Không gọi được máy chủ đồng bộ Lark.' };
  }
}

export async function upsertLarkExpense(entry: LarkExpensePayload): Promise<LarkActionResult> {
  try {
    const resp = await fetchWithTimeout('/api/lark/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'upsert', entry }),
    });
    const data = await parseJsonSafe(resp);
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        message: typeof data.error === 'string' ? data.error : 'Chưa đồng bộ được lên Lark Sheet.',
      };
    }
    return {
      ok: true,
      message: data.mode === 'updated' ? 'Đã cập nhật Lark Sheet.' : 'Đã ghi vào Lark Sheet.',
    };
  } catch {
    return { ok: false, message: 'Lỗi mạng khi đồng bộ Lark Sheet.' };
  }
}

export async function deleteLarkExpenses(entryIds: string[]): Promise<LarkActionResult> {
  if (entryIds.length === 0) return { ok: true, message: '' };
  try {
    const resp = await fetchWithTimeout('/api/lark/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', entryIds }),
    });
    const data = await parseJsonSafe(resp);
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        message: typeof data.error === 'string' ? data.error : 'Chưa xóa được dòng trên Lark Sheet.',
      };
    }
    return { ok: true, message: 'Đã cập nhật Lark Sheet.' };
  } catch {
    return { ok: false, message: 'Lỗi mạng khi xóa trên Lark Sheet.' };
  }
}

export async function syncAllExpensesToLark(
  entries: LarkExpensePayload[]
): Promise<LarkActionResult> {
  try {
    const resp = await fetchWithTimeout(
      '/api/lark/sync',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync_all', entries }),
      },
      25_000
    );
    const data = await parseJsonSafe(resp);
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        message: typeof data.error === 'string' ? data.error : 'Đồng bộ tất cả thất bại.',
      };
    }
    const appended = typeof data.appended === 'number' ? data.appended : 0;
    const updated = typeof data.updated === 'number' ? data.updated : 0;
    const sheetTitle = typeof data.sheetTitle === 'string' ? data.sheetTitle : 'Lark Sheet';
    return {
      ok: true,
      appended,
      updated,
      sheetTitle,
      message: `Đã đồng bộ "${sheetTitle}" (+${appended} mới, ${updated} cập nhật).`,
    };
  } catch {
    return { ok: false, message: 'Lỗi mạng khi đồng bộ Lark Sheet.' };
  }
}
