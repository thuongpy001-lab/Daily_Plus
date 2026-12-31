import {
  getLunarMonthlyOccurrenceDates,
  isSameLunarMonth,
  solarToLunar,
} from './lunarCalendar.js';

export const MAX_LEAD_MINUTES = 720;
export const MAX_REPEAT_AFTER_MINUTES = 60;
export const MAX_REPEAT_WINDOW_MS = MAX_REPEAT_AFTER_MINUTES * 60_000;
export const DUE_GRACE_MS = 10 * 60_000;
export const FIRED_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_REMINDERS_PER_DEVICE = 50;

const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
const WEEKDAY_NAME_TO_NUM: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export interface SyncedReminder {
  id: string;
  title: string;
  note?: string;
  repeat?: 'weekly' | 'monthly';
  monthDay?: number; // 1..31 solar or 1..30 lunar for monthly reminders
  calendarType?: 'solar' | 'lunar';
  remindAt: string; // HH:mm in timezone
  timezone: string;
  weekdays: number[]; // unique 0..6, ordered Mon..Sun
  leadMinutes: number;
  repeatAfterMinutes: number;
  lastNotifiedFor?: string; // done:YYYY-MM-DD@HH:mm
}

export interface ServerPushNotification {
  reminderId: string;
  occKey: string;
  stage: 'pre' | 'due' | 'repeat';
  title: string;
  body: string;
  tag: string;
  repeat?: 'weekly' | 'monthly';
}

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  weekday: number;
  hour: number;
  minute: number;
  second: number;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export function isValidTimezone(tz: string): boolean {
  if (!tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function parseTimeOfDay(rawInput: unknown): { hour24: number; minute: number; timeStr: string } | null {
  if (typeof rawInput !== 'string') return null;
  const raw = rawInput.trim();
  const timePart = raw.includes('T') ? raw.split('T')[1] || '' : raw;
  const match = timePart.match(/^(\d{1,2}):(\d{1,2})/);
  if (!match) return null;
  const h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (!Number.isInteger(h) || h < 0 || h > 23) return null;
  if (!Number.isInteger(m) || m < 0 || m > 59) return null;
  return {
    hour24: h,
    minute: m,
    timeStr: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
  };
}

function formatTime12h(hour24: number, minute: number): string {
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${String(hour12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`;
}

export function sanitizeReminders(raw: unknown): SyncedReminder[] {
  if (!Array.isArray(raw)) return [];
  const out: SyncedReminder[] = [];
  const seenIds = new Set<string>();

  for (const item of raw) {
    if (out.length >= MAX_REMINDERS_PER_DEVICE) break;
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;

    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    if (!VALID_ID_RE.test(id) || seenIds.has(id)) continue;

    const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 160) : '';
    if (!title) continue;

    const parsedTime = parseTimeOfDay(obj.remindAt);
    if (!parsedTime) continue;

    const rawTz = typeof obj.timezone === 'string' ? obj.timezone.trim() : '';
    const timezone = isValidTimezone(rawTz) ? rawTz : 'Asia/Ho_Chi_Minh';

    const rawRepeat = typeof obj.repeat === 'string' ? obj.repeat.trim().toLowerCase() : 'weekly';
    const isMonthly = rawRepeat === 'monthly';
    const rawCal =
      typeof obj.calendarType === 'string' ? obj.calendarType.trim().toLowerCase() : 'solar';
    const calendarType: 'solar' | 'lunar' = isMonthly && rawCal === 'lunar' ? 'lunar' : 'solar';
    const maxMonthDay = calendarType === 'lunar' ? 30 : 31;
    const monthDayRaw = typeof obj.monthDay === 'number' ? obj.monthDay : Number(obj.monthDay);
    const monthDay =
      isMonthly && Number.isFinite(monthDayRaw)
        ? Math.min(maxMonthDay, Math.max(1, Math.floor(monthDayRaw)))
        : undefined;
    if (isMonthly && !monthDay) continue;

    const daySet = new Set<number>();
    if (Array.isArray(obj.weekdays)) {
      for (const v of obj.weekdays) {
        const n = typeof v === 'number' ? v : Number(v);
        if (Number.isInteger(n) && n >= 0 && n <= 6) {
          daySet.add(n);
        }
      }
    }
    const weekdays = isMonthly ? [0] : WEEKDAY_ORDER.filter((d) => daySet.has(d));
    if (!isMonthly && weekdays.length === 0) continue;

    const leadRaw = typeof obj.leadMinutes === 'number' ? obj.leadMinutes : Number(obj.leadMinutes);
    const leadMinutes = Number.isFinite(leadRaw)
      ? Math.min(MAX_LEAD_MINUTES, Math.max(0, Math.floor(leadRaw)))
      : 0;

    const repRaw =
      typeof obj.repeatAfterMinutes === 'number'
        ? obj.repeatAfterMinutes
        : Number(obj.repeatAfterMinutes);
    const repeatAfterMinutes = isMonthly
      ? 0
      : Number.isFinite(repRaw)
      ? Math.min(MAX_REPEAT_AFTER_MINUTES, Math.max(0, Math.floor(repRaw)))
      : 0;

    const note = typeof obj.note === 'string' ? obj.note.trim().slice(0, 300) : '';
    const lastNotifiedFor =
      typeof obj.lastNotifiedFor === 'string' ? obj.lastNotifiedFor.trim().slice(0, 40) : '';

    seenIds.add(id);
    out.push({
      id,
      title,
      ...(note ? { note } : {}),
      repeat: isMonthly ? 'monthly' : 'weekly',
      ...(isMonthly && monthDay ? { monthDay, calendarType } : {}),
      remindAt: parsedTime.timeStr,
      timezone,
      weekdays,
      leadMinutes,
      repeatAfterMinutes,
      ...(lastNotifiedFor ? { lastNotifiedFor } : {}),
    });
  }

  return out;
}

export function reminderScheduleFingerprint(rem: SyncedReminder): string {
  const mode =
    rem.repeat === 'monthly'
      ? `${rem.calendarType === 'lunar' ? 'L' : 'M'}${rem.monthDay || 1}`
      : `W${rem.weekdays.join(',')}`;
  return `${rem.remindAt}|${rem.timezone}|${mode}|${rem.leadMinutes}|${rem.repeatAfterMinutes}`;
}

export function pruneFiredMap(raw: unknown, nowMs: number): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 1000) break;
    if (typeof k === 'string' && k.length <= 200 && typeof v === 'number' && Number.isFinite(v)) {
      if (nowMs - v < FIRED_TTL_MS && v <= nowMs + 60_000) {
        out[k] = v;
        count += 1;
      }
    }
  }
  return out;
}

export function mergeFiredMapOnSync(
  prevReminders: SyncedReminder[],
  nextReminders: SyncedReminder[],
  prevFired: Record<string, number>,
  nowMs: number
): Record<string, number> {
  const prevFpById = new Map<string, string>();
  for (const r of prevReminders) {
    prevFpById.set(r.id, reminderScheduleFingerprint(r));
  }

  const keepIds = new Set<string>();
  const changedIds = new Set<string>();
  for (const r of nextReminders) {
    keepIds.add(r.id);
    const prevFp = prevFpById.get(r.id);
    if (prevFp !== undefined && prevFp !== reminderScheduleFingerprint(r)) {
      changedIds.add(r.id);
    }
  }

  const cleaned = pruneFiredMap(prevFired, nowMs);
  for (const key of Object.keys(cleaned)) {
    const parts = key.split(':');
    const remId = parts[1];
    if (!remId || !keepIds.has(remId) || changedIds.has(remId)) {
      delete cleaned[key];
    }
  }
  return cleaned;
}

function getZonedParts(utcMs: number, timeZone: string): ZonedParts {
  const safeTz = isValidTimezone(timeZone) ? timeZone : 'Asia/Ho_Chi_Minh';
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = fmt.formatToParts(new Date(utcMs));
  const getNum = (type: Intl.DateTimeFormatPartTypes, fallback = 0) => {
    const raw = parts.find((p) => p.type === type)?.value;
    const n = raw ? parseInt(raw, 10) : NaN;
    return Number.isFinite(n) ? n : fallback;
  };
  const weekdayStr = parts.find((p) => p.type === 'weekday')?.value || 'Sun';
  const rawHour = getNum('hour', 0);
  return {
    year: getNum('year', 2026),
    month: getNum('month', 1),
    day: getNum('day', 1),
    weekday: WEEKDAY_NAME_TO_NUM[weekdayStr] ?? 0,
    hour: rawHour === 24 ? 0 : rawHour,
    minute: getNum('minute', 0),
    second: getNum('second', 0),
  };
}

function zonedWallTimeToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string
): number {
  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let guess = targetAsUtc;
  for (let i = 0; i < 2; i += 1) {
    const observed = getZonedParts(guess, timeZone);
    const observedAsUtc = Date.UTC(
      observed.year,
      observed.month - 1,
      observed.day,
      observed.hour,
      observed.minute,
      observed.second,
      0
    );
    const diff = targetAsUtc - observedAsUtc;
    guess += diff;
    if (diff === 0) break;
  }
  return guess;
}

export function collectDueServerNotifications(
  reminders: SyncedReminder[],
  rawFired: Record<string, number>,
  nowMs: number
): {
  notifications: ServerPushNotification[];
  fired: Record<string, number>;
  dirty: boolean;
} {
  const fired = pruneFiredMap(rawFired, nowMs);
  let dirty = Object.keys(fired).length !== Object.keys(rawFired || {}).length;
  const notifications: ServerPushNotification[] = [];

  for (const rem of reminders) {
    const parsedTime = parseTimeOfDay(rem.remindAt);
    const isMonthly = rem.repeat === 'monthly';
    if (!parsedTime || (!isMonthly && rem.weekdays.length === 0)) continue;

    const { hour24, minute, timeStr } = parsedTime;
    const weekdaySet = new Set(rem.weekdays);
    const nowParts = getZonedParts(nowMs, rem.timezone);
    const baseUtcDay = Date.UTC(nowParts.year, nowParts.month - 1, nowParts.day, 12, 0, 0);
    const leadMs = rem.leadMinutes * 60_000;
    const repeatMs = isMonthly ? 0 : rem.repeatAfterMinutes * 60_000;
    const timeLabel = formatTime12h(hour24, minute);
    const noteSuffix = rem.note ? ` — ${rem.note}` : '';

    const isLunarMonthly = isMonthly && rem.calendarType === 'lunar';
    const candidateDates: Array<{ y: number; m: number; d: number; lunarLabel?: string }> = [];
    if (isLunarMonthly) {
      const targetDay = Math.min(30, Math.max(1, Math.floor(rem.monthDay || 1)));
      const lunarOccs = getLunarMonthlyOccurrenceDates(
        nowParts.year,
        nowParts.month,
        nowParts.day,
        targetDay,
        1,
        1
      );
      for (const lo of lunarOccs) {
        const leapSuffix = lo.lunar.isLeap ? ' nhuận' : '';
        candidateDates.push({
          y: lo.solar.year,
          m: lo.solar.month,
          d: lo.solar.day,
          lunarLabel: `${lo.lunar.day}/${lo.lunar.month}${leapSuffix} ÂL`,
        });
      }
    } else if (isMonthly) {
      const targetDay = Math.min(31, Math.max(1, Math.floor(rem.monthDay || 1)));
      for (let monthOffset = -1; monthOffset <= 1; monthOffset += 1) {
        const ref = new Date(Date.UTC(nowParts.year, nowParts.month - 1 + monthOffset, 1));
        const y = ref.getUTCFullYear();
        const m = ref.getUTCMonth() + 1;
        const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
        candidateDates.push({ y, m, d: Math.min(targetDay, daysInMonth) });
      }
    } else {
      for (let offset = -1; offset <= 2; offset += 1) {
        const probe = new Date(baseUtcDay + offset * 86_400_000);
        if (!weekdaySet.has(probe.getUTCDay())) continue;
        candidateDates.push({
          y: probe.getUTCFullYear(),
          m: probe.getUTCMonth() + 1,
          d: probe.getUTCDate(),
        });
      }
    }

    for (const { y, m, d, lunarLabel } of candidateDates) {
      const scheduledMs = zonedWallTimeToUtcMs(y, m, d, hour24, minute, rem.timezone);
      const monthKey = `${y}-${String(m).padStart(2, '0')}`;
      const occKey = `${monthKey}-${String(d).padStart(2, '0')}@${timeStr}`;
      if (rem.lastNotifiedFor === `done:${occKey}`) continue;
      if (isMonthly && rem.lastNotifiedFor?.startsWith('done:')) {
        const doneOcc = rem.lastNotifiedFor.slice(5);
        if (isLunarMonthly) {
          const dm = doneOcc.match(/^(\d{4})-(\d{2})-(\d{2})@/);
          if (dm) {
            const doneLunar = solarToLunar(Number(dm[1]), Number(dm[2]), Number(dm[3]));
            const occLunar = solarToLunar(y, m, d);
            if (isSameLunarMonth(doneLunar, occLunar)) continue;
          }
        } else if (doneOcc.startsWith(`${monthKey}-`)) {
          continue;
        }
      }

      const preKey = `pre:${rem.id}:${occKey}`;
      const dueKey = `due:${rem.id}:${occKey}`;

      if (nowMs >= scheduledMs) {
        const elapsed = nowMs - scheduledMs;

        if (!Object.prototype.hasOwnProperty.call(fired, preKey)) {
          fired[preKey] = nowMs;
          dirty = true;
        }

        if (repeatMs > 0) {
          if (elapsed > MAX_REPEAT_WINDOW_MS) continue;

          const step = Math.floor(elapsed / repeatMs);
          if (step > 0) {
            if (!Object.prototype.hasOwnProperty.call(fired, dueKey)) {
              fired[dueKey] = nowMs;
              dirty = true;
            }
            for (let k = 1; k < step; k += 1) {
              const prevKey = `rep:${rem.id}:${occKey}:${k}`;
              if (!Object.prototype.hasOwnProperty.call(fired, prevKey)) {
                fired[prevKey] = nowMs;
                dirty = true;
              }
            }
          }

          const latestKey = step === 0 ? dueKey : `rep:${rem.id}:${occKey}:${step}`;
          if (!Object.prototype.hasOwnProperty.call(fired, latestKey)) {
            fired[latestKey] = nowMs;
            dirty = true;
            const elapsedMins = Math.max(1, Math.round(elapsed / 60_000));
            notifications.push({
              reminderId: rem.id,
              occKey,
              stage: step === 0 ? 'due' : 'repeat',
              title: step === 0 ? rem.title : `Nhắc lại: ${rem.title}`,
              body:
                step === 0
                  ? `Đến giờ hẹn (${timeLabel})${noteSuffix}`
                  : `Lúc ${timeLabel} (trễ ${elapsedMins} phút)${noteSuffix}`,
              tag: latestKey,
              repeat: 'weekly',
            });
          }
        } else if (elapsed <= DUE_GRACE_MS) {
          if (!Object.prototype.hasOwnProperty.call(fired, dueKey)) {
            fired[dueKey] = nowMs;
            dirty = true;
            notifications.push({
              reminderId: rem.id,
              occKey,
              stage: 'due',
              title: rem.title,
              body: isMonthly
                ? isLunarMonthly && lunarLabel
                  ? `Nhắc định kỳ ngày ${lunarLabel} (${d}/${m} · ${timeLabel})${noteSuffix}`
                  : `Nhắc định kỳ ngày ${d}/${m} (${timeLabel})${noteSuffix}`
                : `Đến giờ hẹn (${timeLabel})${noteSuffix}`,
              tag: dueKey,
              repeat: isMonthly ? 'monthly' : 'weekly',
            });
          }
        }
      } else if (leadMs > 0 && nowMs >= scheduledMs - leadMs) {
        if (!Object.prototype.hasOwnProperty.call(fired, preKey)) {
          fired[preKey] = nowMs;
          dirty = true;
          const minsLeft = Math.max(1, Math.round((scheduledMs - nowMs) / 60_000));
          notifications.push({
            reminderId: rem.id,
            occKey,
            stage: 'pre',
            title: `Sắp đến giờ (${minsLeft}p nữa): ${rem.title}`,
            body:
              isLunarMonthly && lunarLabel
                ? `Ngày ${lunarLabel} lúc ${timeLabel}${noteSuffix}`
                : `Lúc ${timeLabel}${noteSuffix}`,
            tag: preKey,
            repeat: isMonthly ? 'monthly' : 'weekly',
          });
        }
      }
    }
  }

  return { notifications, fired, dirty };
}
