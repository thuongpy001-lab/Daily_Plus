import { STORAGE_KEYS } from '../constants';
import { MonthlyCompletionRecord, MonthlyPresetItem, ReminderCalendarType } from '../types/hub';

const MONTHLY_ENCODED_RE = /^([ML])(\d{1,2})@(\d{1,2}):(\d{1,2})$/;
const MONTH_KEY_RE = /^\d{4}-\d{2}$/;

export const DEFAULT_MONTHLY_PRESETS: MonthlyPresetItem[] = [
  {
    id: 'preset_rent',
    title: 'Tiền nhà',
    monthDay: 5,
    remindAt: '09:00',
    note: 'Thanh toán tiền thuê nhà hàng tháng',
  },
  {
    id: 'preset_phone_installment',
    title: 'Tiền trả góp điện thoại',
    monthDay: 10,
    remindAt: '09:00',
    note: 'Đóng kỳ trả góp điện thoại đúng hạn',
  },
  {
    id: 'preset_homecredit',
    title: 'Tiền trả góp Home Credit',
    monthDay: 15,
    remindAt: '09:00',
    note: 'Đóng kỳ trả góp Home Credit đúng hạn',
  },
];

export function clampMonthDay(
  value: unknown,
  fallback = 1,
  calendarType: ReminderCalendarType = 'solar'
): number {
  const maxDay = calendarType === 'lunar' ? 30 : 31;
  const n = typeof value === 'number' ? Math.floor(value) : parseInt(String(value ?? ''), 10);
  if (Number.isInteger(n) && n >= 1 && n <= maxDay) return n;
  return Math.min(maxDay, Math.max(1, Math.floor(fallback) || 1));
}

export function normalizeTimeHHMM(raw: unknown, fallback = '09:00'): string {
  const match = String(raw ?? '').trim().match(/^(\d{1,2}):(\d{1,2})/);
  if (!match) return fallback;
  const h = Math.min(23, Math.max(0, parseInt(match[1], 10)));
  const m = Math.min(59, Math.max(0, parseInt(match[2], 10)));
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function encodeMonthlyRemindAt(
  monthDay: number,
  timeStr: string,
  calendarType: ReminderCalendarType = 'solar'
): string {
  const prefix = calendarType === 'lunar' ? 'L' : 'M';
  const d = clampMonthDay(monthDay, 1, calendarType);
  const t = normalizeTimeHHMM(timeStr, '09:00');
  return `${prefix}${String(d).padStart(2, '0')}@${t}`;
}

export function parseMonthlyRemindAt(
  raw: unknown
): {
  monthDay: number;
  timeStr: string;
  hour24: number;
  minute: number;
  calendarType: ReminderCalendarType;
} | null {
  if (typeof raw !== 'string') return null;
  const match = raw.trim().match(MONTHLY_ENCODED_RE);
  if (!match) return null;
  const calendarType: ReminderCalendarType = match[1] === 'L' ? 'lunar' : 'solar';
  const maxDay = calendarType === 'lunar' ? 30 : 31;
  const d = parseInt(match[2], 10);
  const h = parseInt(match[3], 10);
  const m = parseInt(match[4], 10);
  if (!Number.isInteger(d) || d < 1 || d > maxDay) return null;
  if (!Number.isInteger(h) || h < 0 || h > 23) return null;
  if (!Number.isInteger(m) || m < 0 || m > 59) return null;
  return {
    monthDay: d,
    hour24: h,
    minute: m,
    timeStr: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
    calendarType,
  };
}

export function getDaysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

export function getEffectiveDayInMonth(year: number, month1Based: number, targetDay: number): number {
  const safeDay = clampMonthDay(targetDay, 1);
  return Math.min(safeDay, getDaysInMonth(year, month1Based));
}

export function formatMonthKey(year: number, month1Based: number): string {
  return `${year}-${String(month1Based).padStart(2, '0')}`;
}

export function extractMonthKeyFromOccKey(occKey: string | undefined | null): string | null {
  if (typeof occKey !== 'string') return null;
  const match = occKey.match(/^(\d{4}-\d{2})-\d{2}@/);
  return match ? match[1] : null;
}

// --- Configurable Monthly Quick-Create Presets ---
function sanitizePreset(raw: unknown, idx: number): MonthlyPresetItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 120) : '';
  if (!title) return null;
  const id =
    typeof obj.id === 'string' && obj.id.trim()
      ? obj.id.trim().slice(0, 64)
      : `preset_${Date.now()}_${idx}`;
  const calendarType: ReminderCalendarType = obj.calendarType === 'lunar' ? 'lunar' : 'solar';
  const monthDay = clampMonthDay(obj.monthDay, 1, calendarType);
  const remindAt = normalizeTimeHHMM(obj.remindAt, '09:00');
  const amtRaw =
    typeof obj.defaultAmount === 'number' ? obj.defaultAmount : Number(obj.defaultAmount);
  const defaultAmount =
    Number.isFinite(amtRaw) && amtRaw > 0
      ? Math.min(1_000_000_000_000, Math.round(amtRaw))
      : undefined;
  const note = typeof obj.note === 'string' ? obj.note.trim().slice(0, 300) : '';
  return {
    id,
    title,
    monthDay,
    ...(calendarType === 'lunar' ? { calendarType: 'lunar' as const } : {}),
    remindAt,
    ...(defaultAmount ? { defaultAmount } : {}),
    ...(note ? { note } : {}),
  };
}

export function loadMonthlyPresets(): MonthlyPresetItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.MONTHLY_PRESETS);
    if (!raw) return DEFAULT_MONTHLY_PRESETS.map((p) => ({ ...p }));
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_MONTHLY_PRESETS.map((p) => ({ ...p }));
    return parsed
      .map((item, idx) => sanitizePreset(item, idx))
      .filter((item): item is MonthlyPresetItem => Boolean(item));
  } catch {
    return DEFAULT_MONTHLY_PRESETS.map((p) => ({ ...p }));
  }
}

export function saveMonthlyPresets(presets: MonthlyPresetItem[]): MonthlyPresetItem[] {
  const cleaned = presets
    .map((item, idx) => sanitizePreset(item, idx))
    .filter((item): item is MonthlyPresetItem => Boolean(item))
    .slice(0, 30);
  try {
    localStorage.setItem(STORAGE_KEYS.MONTHLY_PRESETS, JSON.stringify(cleaned));
    window.dispatchEvent(new CustomEvent('qltc:monthly_presets_updated'));
  } catch {
    // Ignore storage quota error
  }
  return cleaned;
}

export function resetMonthlyPresets(): MonthlyPresetItem[] {
  const defaults = DEFAULT_MONTHLY_PRESETS.map((p) => ({ ...p }));
  return saveMonthlyPresets(defaults);
}

// --- Local Monthly Completion History (amount + note per reminder per YYYY-MM) ---
export type MonthlyCompletionsMap = Record<string, Record<string, MonthlyCompletionRecord>>;

export function loadMonthlyCompletions(): MonthlyCompletionsMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.MONTHLY_COMPLETIONS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as MonthlyCompletionsMap;
  } catch {
    return {};
  }
}

function writeMonthlyCompletions(map: MonthlyCompletionsMap): void {
  try {
    localStorage.setItem(STORAGE_KEYS.MONTHLY_COMPLETIONS, JSON.stringify(map));
  } catch {
    // Ignore storage quota error
  }
}

export function recordMonthlyCompletion(
  reminderId: string,
  monthKey: string,
  extra?: { amount?: number; note?: string }
): MonthlyCompletionsMap {
  const map = loadMonthlyCompletions();
  if (!reminderId || !MONTH_KEY_RE.test(monthKey)) return map;

  const amountVal =
    typeof extra?.amount === 'number' && Number.isFinite(extra.amount) && extra.amount > 0
      ? Math.min(1_000_000_000_000, Math.round(extra.amount))
      : undefined;
  const noteVal = typeof extra?.note === 'string' ? extra.note.trim().slice(0, 240) : '';

  const prevForRem = map[reminderId] ? { ...map[reminderId] } : {};
  prevForRem[monthKey] = {
    monthKey,
    completedAt: new Date().toISOString(),
    ...(amountVal ? { amount: amountVal } : {}),
    ...(noteVal ? { note: noteVal } : {}),
  };

  // Keep latest 24 months per reminder
  const sortedKeys = Object.keys(prevForRem).sort((a, b) => b.localeCompare(a));
  const pruned: Record<string, MonthlyCompletionRecord> = {};
  for (const k of sortedKeys.slice(0, 24)) {
    pruned[k] = prevForRem[k];
  }

  const next = { ...map, [reminderId]: pruned };
  writeMonthlyCompletions(next);
  return next;
}

export function removeMonthlyCompletion(
  reminderId: string,
  monthKey: string
): MonthlyCompletionsMap {
  const map = loadMonthlyCompletions();
  if (!reminderId || !map[reminderId] || !map[reminderId][monthKey]) return map;
  const nextForRem = { ...map[reminderId] };
  delete nextForRem[monthKey];
  const next = { ...map };
  if (Object.keys(nextForRem).length === 0) {
    delete next[reminderId];
  } else {
    next[reminderId] = nextForRem;
  }
  writeMonthlyCompletions(next);
  return next;
}

export function getMonthlyHistoryForReminder(
  map: MonthlyCompletionsMap,
  reminderId: string
): MonthlyCompletionRecord[] {
  const entry = map[reminderId];
  if (!entry) return [];
  return Object.values(entry).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
}

export function formatMonthKeyLabel(monthKey: string): string {
  const match = monthKey.match(/^(\d{4})-(\d{2})$/);
  if (!match) return monthKey;
  return `Tháng ${parseInt(match[2], 10)}/${match[1]}`;
}
