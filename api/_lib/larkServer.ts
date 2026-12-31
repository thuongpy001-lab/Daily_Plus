const ALLOWED_LARK_BASES = new Set<string>([
  'https://open.larksuite.com',
  'https://open.feishu.cn',
]);

const TOKEN_RE = /^[a-zA-Z0-9_-]{4,128}$/;
const ENTRY_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const DATE_ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export const LARK_HEADER_ROW = [
  'Mã khoản',
  'Ngày',
  'Tên phiếu',
  'Số tiền',
  'Chi tiết',
  'Ảnh',
  'Cập nhật',
];

export interface LarkConfig {
  appId: string;
  appSecret: string;
  spreadsheetToken: string;
  sheetId: string;
  baseUrl: string;
}

export interface LarkExpenseInput {
  entryId: string;
  sessionDate: string;
  ticketTitle: string;
  amount: number;
  detail: string;
  hasImage: boolean;
  updatedAt: string;
}

interface LarkTokenCache {
  key: string;
  token: string;
  expiresAt: number;
}

let cachedToken: LarkTokenCache | null = null;

function resolveBaseUrl(raw?: string): string {
  const cleaned = (raw || '').trim().replace(/\/+$/, '');
  if (!cleaned) return 'https://open.larksuite.com';
  return ALLOWED_LARK_BASES.has(cleaned) ? cleaned : 'https://open.larksuite.com';
}

export function getLarkConfig(): LarkConfig | null {
  const appId = (process.env.LARK_APP_ID || '').trim();
  const appSecret = (process.env.LARK_APP_SECRET || '').trim();
  const spreadsheetToken = (process.env.LARK_SPREADSHEET_TOKEN || '').trim();
  const sheetId = (process.env.LARK_SHEET_ID || '').trim();
  const baseUrl = resolveBaseUrl(process.env.LARK_BASE_URL);

  if (!appId || !appSecret || !TOKEN_RE.test(spreadsheetToken)) {
    return null;
  }
  if (sheetId && !TOKEN_RE.test(sheetId)) {
    return null;
  }

  return { appId, appSecret, spreadsheetToken, sheetId, baseUrl };
}

export function isLarkConfigured(): boolean {
  return Boolean(getLarkConfig());
}

export function isAllowedLarkSheetHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  return (
    host === 'larksuite.com' ||
    host.endsWith('.larksuite.com') ||
    host === 'feishu.cn' ||
    host.endsWith('.feishu.cn')
  );
}

export function buildLarkSheetUrl(config: LarkConfig): string | null {
  const overrideRaw = (process.env.LARK_SHEET_URL || '').trim();
  if (overrideRaw) {
    try {
      const parsed = new URL(overrideRaw);
      if (
        parsed.protocol === 'https:' &&
        !parsed.username &&
        !parsed.password &&
        isAllowedLarkSheetHost(parsed.hostname)
      ) {
        return parsed.toString();
      }
    } catch {
      // fall through to derived URL
    }
  }

  const host =
    config.baseUrl === 'https://open.feishu.cn'
      ? 'https://www.feishu.cn'
      : 'https://www.larksuite.com';
  const base = `${host}/sheets/${encodeURIComponent(config.spreadsheetToken)}`;
  return config.sheetId ? `${base}?sheet=${encodeURIComponent(config.sheetId)}` : base;
}

function sanitizeSheetText(raw: string, maxLen: number): string {
  const trimmed = raw.trim().slice(0, maxLen);
  if (!trimmed) return '';
  return FORMULA_PREFIX_RE.test(trimmed) ? `'${trimmed}` : trimmed;
}

function formatDateVN(isoDate: string): string {
  if (!DATE_ISO_RE.test(isoDate)) return isoDate;
  const parts = isoDate.split('-');
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatTimestampVN(rawIso: string): string {
  const d = rawIso ? new Date(rawIso) : new Date();
  const valid = Number.isNaN(d.getTime()) ? new Date() : d;
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(valid);
  } catch {
    return valid.toISOString();
  }
}

export function validateLarkExpense(raw: unknown): LarkExpenseInput | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const entryId = typeof obj.entryId === 'string' ? obj.entryId.trim() : '';
  if (!ENTRY_ID_RE.test(entryId)) return null;

  const sessionDateRaw = typeof obj.sessionDate === 'string' ? obj.sessionDate.trim() : '';
  const sessionDate = DATE_ISO_RE.test(sessionDateRaw) ? sessionDateRaw : '';

  const amountRaw = typeof obj.amount === 'number' ? obj.amount : Number(obj.amount);
  if (!Number.isFinite(amountRaw)) return null;
  const amount = Math.round(amountRaw);
  if (amount <= 0 || amount > 1_000_000_000_000_000) return null;

  const ticketTitle = typeof obj.ticketTitle === 'string' ? obj.ticketTitle.trim().slice(0, 120) : '';
  const detail = typeof obj.detail === 'string' ? obj.detail.trim().slice(0, 300) : '';
  const hasImage = Boolean(obj.hasImage);
  const updatedAt = typeof obj.updatedAt === 'string' ? obj.updatedAt.trim().slice(0, 64) : '';

  return { entryId, sessionDate, ticketTitle, amount, detail, hasImage, updatedAt };
}

export function validateEntryId(raw: unknown): string | null {
  const id = typeof raw === 'string' ? raw.trim() : '';
  return ENTRY_ID_RE.test(id) ? id : null;
}

function expenseToRow(item: LarkExpenseInput): (string | number)[] {
  return [
    item.entryId,
    item.sessionDate ? formatDateVN(item.sessionDate) : '',
    sanitizeSheetText(item.ticketTitle, 120),
    item.amount,
    sanitizeSheetText(item.detail, 300),
    item.hasImage ? 'Có ảnh' : '',
    formatTimestampVN(item.updatedAt),
  ];
}

async function fetchLarkJson<T = Record<string, unknown>>(
  url: string,
  init: RequestInit
): Promise<{ ok: boolean; status: number; code: number; msg: string; data?: T }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const resp = await fetch(url, { ...init, signal: controller.signal });
    const json = (await resp.json().catch(() => ({}))) as {
      code?: number;
      msg?: string;
      data?: T;
    };
    const code = typeof json.code === 'number' ? json.code : resp.ok ? 0 : resp.status;
    return {
      ok: resp.ok && code === 0,
      status: resp.status,
      code,
      msg: typeof json.msg === 'string' ? json.msg : resp.ok ? 'ok' : `HTTP ${resp.status}`,
      data: json.data,
    };
  } catch (err) {
    const msg = err instanceof Error && err.name === 'AbortError'
      ? 'Lark API timeout'
      : 'Không kết nối được Lark API';
    return { ok: false, status: 502, code: -1, msg };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchTenantAccessTokenSafe(config: LarkConfig): Promise<string> {
  const cacheKey = `${config.baseUrl}:${config.appId}`;
  const now = Date.now();
  if (cachedToken && cachedToken.key === cacheKey && cachedToken.expiresAt > now) {
    return cachedToken.token;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const resp = await fetch(`${config.baseUrl}/open-apis/auth/v3/tenant_access_token/internal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        app_id: config.appId,
        app_secret: config.appSecret,
      }),
      signal: controller.signal,
    });
    const json = (await resp.json().catch(() => ({}))) as {
      code?: number;
      msg?: string;
      tenant_access_token?: string;
      expire?: number;
    };
    if (!resp.ok || json.code !== 0 || !json.tenant_access_token) {
      throw new Error(`Xác thực Lark thất bại (${json.code ?? resp.status}): ${json.msg || 'Kiểm tra LARK_APP_ID / LARK_APP_SECRET'}`);
    }
    const ttlSec = Math.max(60, (typeof json.expire === 'number' ? json.expire : 3600) - 120);
    cachedToken = {
      key: cacheKey,
      token: json.tenant_access_token,
      expiresAt: now + ttlSec * 1000,
    };
    return json.tenant_access_token;
  } finally {
    clearTimeout(timer);
  }
}

async function querySheetsList(
  config: LarkConfig,
  token: string,
  spreadsheetToken: string
) {
  return fetchLarkJson<{
    sheets?: Array<{
      sheet_id?: string;
      title?: string;
      resource_type?: string;
    }>;
  }>(
    `${config.baseUrl}/open-apis/sheets/v3/spreadsheets/${encodeURIComponent(spreadsheetToken)}/sheets/query`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
}

async function resolveWikiNodeToSheetToken(
  config: LarkConfig,
  token: string,
  nodeToken: string
): Promise<string | null> {
  const res = await fetchLarkJson<{
    node?: {
      obj_type?: string;
      obj_token?: string;
    };
  }>(
    `${config.baseUrl}/open-apis/wiki/v2/spaces/get_node?token=${encodeURIComponent(nodeToken)}`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  if (!res.ok) return null;
  const objType = res.data?.node?.obj_type;
  const objToken = (res.data?.node?.obj_token || '').trim();
  if (objType !== 'sheet' || !TOKEN_RE.test(objToken)) return null;
  return objToken;
}

export async function resolveSheetInfo(
  config: LarkConfig,
  token: string
): Promise<{ sheetId: string; sheetTitle: string; resolvedConfig: LarkConfig }> {
  let activeConfig = config;
  let res = await querySheetsList(config, token, config.spreadsheetToken);

  if (!res.ok) {
    const wikiSheetToken = await resolveWikiNodeToSheetToken(config, token, config.spreadsheetToken);
    if (wikiSheetToken) {
      activeConfig = { ...config, spreadsheetToken: wikiSheetToken };
      res = await querySheetsList(activeConfig, token, wikiSheetToken);
    }
  }

  if (!res.ok) {
    throw new Error(`Không đọc được bảng tính Lark (${res.code}): ${res.msg}`);
  }

  const sheets = Array.isArray(res.data?.sheets) ? res.data.sheets : [];
  if (sheets.length === 0) {
    throw new Error('Spreadsheet Lark chưa có trang tính (sheet) nào');
  }

  if (activeConfig.sheetId) {
    const matched = sheets.find((s) => s.sheet_id === activeConfig.sheetId);
    if (!matched) {
      throw new Error('Không tìm thấy LARK_SHEET_ID trong bảng tính Lark');
    }
    return {
      sheetId: activeConfig.sheetId,
      sheetTitle: matched.title || activeConfig.sheetId,
      resolvedConfig: activeConfig,
    };
  }

  const firstGrid = sheets.find((s) => s.resource_type === 'sheet' && s.sheet_id) || sheets[0];
  if (!firstGrid?.sheet_id || !TOKEN_RE.test(firstGrid.sheet_id)) {
    throw new Error('Không xác định được sheet_id hợp lệ trong bảng tính Lark');
  }
  return {
    sheetId: firstGrid.sheet_id,
    sheetTitle: firstGrid.title || firstGrid.sheet_id,
    resolvedConfig: activeConfig,
  };
}

async function readSheetRows(
  config: LarkConfig,
  token: string,
  sheetId: string
): Promise<unknown[][]> {
  const range = encodeURIComponent(`${sheetId}!A1:G5000`);
  const res = await fetchLarkJson<{
    valueRange?: {
      values?: unknown[][];
    };
  }>(
    `${config.baseUrl}/open-apis/sheets/v2/spreadsheets/${encodeURIComponent(config.spreadsheetToken)}/values/${range}?valueRenderOption=ToString`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  if (!res.ok) {
    throw new Error(`Không đọc được dữ liệu sheet (${res.code}): ${res.msg}`);
  }

  const values = res.data?.valueRange?.values;
  return Array.isArray(values) ? values : [];
}

async function writeRowRange(
  config: LarkConfig,
  token: string,
  sheetId: string,
  startRow: number,
  rows: (string | number)[][]
): Promise<void> {
  const endRow = startRow + rows.length - 1;
  const res = await fetchLarkJson(
    `${config.baseUrl}/open-apis/sheets/v2/spreadsheets/${encodeURIComponent(config.spreadsheetToken)}/values`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify({
        valueRange: {
          range: `${sheetId}!A${startRow}:G${endRow}`,
          values: rows,
        },
      }),
    }
  );

  if (!res.ok) {
    throw new Error(`Không ghi được dữ liệu vào Lark Sheet (${res.code}): ${res.msg}`);
  }
}

function findNextDataRow(existingRows: unknown[][]): number {
  let lastNonEmptyIdx = 0; // index 0 = row 1 (header)
  for (let i = 1; i < existingRows.length; i++) {
    const row = existingRows[i];
    if (Array.isArray(row) && row.some((cell) => String(cell ?? '').trim().length > 0)) {
      lastNonEmptyIdx = i;
    }
  }
  return lastNonEmptyIdx + 2; // 1-based row number (>= 2)
}

async function appendRows(
  config: LarkConfig,
  token: string,
  sheetId: string,
  rows: (string | number)[][],
  nextRowNumber: number
): Promise<void> {
  if (rows.length === 0) return;

  // Match range dimensions (rows x 7 cols) to satisfy Lark Sheets v2 validation
  const appendRange = `${sheetId}!A1:G${Math.max(1, rows.length)}`;
  const res = await fetchLarkJson(
    `${config.baseUrl}/open-apis/sheets/v2/spreadsheets/${encodeURIComponent(config.spreadsheetToken)}/values_append?insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify({
        valueRange: {
          range: appendRange,
          values: rows,
        },
      }),
    }
  );

  if (res.ok) return;

  // Fallback to exact-row PUT if values_append rejects range dimensions (code 90202)
  if (res.code === 90202) {
    await writeRowRange(config, token, sheetId, Math.max(2, nextRowNumber), rows);
    return;
  }

  throw new Error(`Không thêm dòng vào Lark Sheet (${res.code}): ${res.msg}`);
}

async function deleteSheetRow(
  config: LarkConfig,
  token: string,
  sheetId: string,
  rowNumber1Based: number
): Promise<void> {
  // Never delete header row (row 1)
  if (rowNumber1Based < 2) return;
  const res = await fetchLarkJson(
    `${config.baseUrl}/open-apis/sheets/v2/spreadsheets/${encodeURIComponent(config.spreadsheetToken)}/dimension_range`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify({
        dimension: {
          sheetId,
          majorDimension: 'ROWS',
          startIndex: rowNumber1Based,
          // Lark Sheets v2 DELETE /dimension_range uses inclusive 1-based bounds
          endIndex: rowNumber1Based,
        },
      }),
    }
  );

  if (!res.ok) {
    throw new Error(`Không xóa được dòng trên Lark Sheet (${res.code}): ${res.msg}`);
  }
}

function rowHasHeader(row: unknown[] | undefined): boolean {
  if (!Array.isArray(row) || row.length === 0) return false;
  const first = String(row[0] ?? '').trim();
  return first === LARK_HEADER_ROW[0] || first.length > 0;
}

async function ensureHeaderAndReadRows(
  config: LarkConfig,
  token: string,
  sheetId: string
): Promise<unknown[][]> {
  const rows = await readSheetRows(config, token, sheetId);
  if (!rowHasHeader(rows[0])) {
    await writeRowRange(config, token, sheetId, 1, [LARK_HEADER_ROW]);
    if (rows.length === 0) return [LARK_HEADER_ROW];
    const next = [...rows];
    next[0] = LARK_HEADER_ROW;
    return next;
  }
  return rows;
}

export async function testLarkConnectionServer(): Promise<{
  sheetTitle: string;
  rowCount: number;
}> {
  const config = getLarkConfig();
  if (!config) {
    throw new Error('Chưa cấu hình biến môi trường Lark trên Vercel');
  }
  const token = await fetchTenantAccessTokenSafe(config);
  const { sheetId, sheetTitle, resolvedConfig } = await resolveSheetInfo(config, token);
  const rows = await ensureHeaderAndReadRows(resolvedConfig, token, sheetId);
  const dataRows = rows.slice(1).filter((r) => Array.isArray(r) && String(r[0] ?? '').trim().length > 0);
  return { sheetTitle, rowCount: dataRows.length };
}

export async function upsertLarkExpenseServer(
  item: LarkExpenseInput
): Promise<{ mode: 'updated' | 'appended'; row: number }> {
  const config = getLarkConfig();
  if (!config) {
    throw new Error('Chưa cấu hình biến môi trường Lark trên Vercel');
  }
  const token = await fetchTenantAccessTokenSafe(config);
  const { sheetId, resolvedConfig } = await resolveSheetInfo(config, token);
  const rows = await ensureHeaderAndReadRows(resolvedConfig, token, sheetId);

  const rowValues = expenseToRow(item);
  const matchIdx = rows.findIndex((r, idx) => idx >= 1 && Array.isArray(r) && String(r[0] ?? '').trim() === item.entryId);

  if (matchIdx >= 1) {
    const rowNumber = matchIdx + 1;
    await writeRowRange(resolvedConfig, token, sheetId, rowNumber, [rowValues]);
    return { mode: 'updated', row: rowNumber };
  }

  const nextRow = findNextDataRow(rows);
  await appendRows(resolvedConfig, token, sheetId, [rowValues], nextRow);
  return { mode: 'appended', row: nextRow };
}

export async function deleteLarkExpenseServer(entryIds: string[]): Promise<{ deleted: number }> {
  const config = getLarkConfig();
  if (!config) {
    throw new Error('Chưa cấu hình biến môi trường Lark trên Vercel');
  }
  const uniqueIds = new Set(entryIds);
  if (uniqueIds.size === 0) return { deleted: 0 };

  const token = await fetchTenantAccessTokenSafe(config);
  const { sheetId, resolvedConfig } = await resolveSheetInfo(config, token);
  const rows = await readSheetRows(resolvedConfig, token, sheetId);

  const matchedRows: number[] = [];
  for (let i = 1; i < rows.length; i++) {
    const id = Array.isArray(rows[i]) ? String(rows[i][0] ?? '').trim() : '';
    if (id && uniqueIds.has(id)) {
      matchedRows.push(i + 1);
    }
  }

  // Delete from bottom to top so earlier row indices stay valid
  matchedRows.sort((a, b) => b - a);
  for (const rowNum of matchedRows) {
    await deleteSheetRow(resolvedConfig, token, sheetId, rowNum);
  }
  return { deleted: matchedRows.length };
}

export async function batchSyncLarkExpensesServer(
  items: LarkExpenseInput[]
): Promise<{ updated: number; appended: number; sheetTitle: string }> {
  const config = getLarkConfig();
  if (!config) {
    throw new Error('Chưa cấu hình biến môi trường Lark trên Vercel');
  }
  const token = await fetchTenantAccessTokenSafe(config);
  const { sheetId, sheetTitle, resolvedConfig } = await resolveSheetInfo(config, token);
  const rows = await ensureHeaderAndReadRows(resolvedConfig, token, sheetId);

  const indexById = new Map<string, number>();
  for (let i = 1; i < rows.length; i++) {
    const id = Array.isArray(rows[i]) ? String(rows[i][0] ?? '').trim() : '';
    if (id && !indexById.has(id)) {
      indexById.set(id, i + 1);
    }
  }

  const toAppend: (string | number)[][] = [];
  let updated = 0;

  for (const item of items) {
    const rowValues = expenseToRow(item);
    const existingRowNum = indexById.get(item.entryId);
    if (existingRowNum) {
      await writeRowRange(resolvedConfig, token, sheetId, existingRowNum, [rowValues]);
      updated += 1;
    } else {
      toAppend.push(rowValues);
    }
  }

  if (toAppend.length > 0) {
    const nextRow = findNextDataRow(rows);
    await appendRows(resolvedConfig, token, sheetId, toAppend, nextRow);
  }

  return { updated, appended: toAppend.length, sheetTitle };
}
