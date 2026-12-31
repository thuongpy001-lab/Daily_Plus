import { ReminderCalendarType, ReminderItem, ReminderRepeat } from '../types/hub';
import {
  clampMonthDay,
  formatMonthKey,
  getEffectiveDayInMonth,
  parseMonthlyRemindAt,
} from './monthlyReminders';
import {
  LunarDate,
  getLunarMonthlyOccurrenceDates,
  isSameLunarMonth,
  solarToLunar,
} from './lunarCalendar';

export const MAX_REPEAT_AFTER_MINUTES = 60;
export const MAX_REPEAT_WINDOW_MS = MAX_REPEAT_AFTER_MINUTES * 60_000;
const DUE_GRACE_MS = 10 * 60_000;
const FIRED_STORAGE_KEY = 'qltc_reminder_fired_v2';
const FIRED_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Ordered Monday -> Sunday for Vietnam UX; values match JS Date.getDay() (0=Sun..6=Sat)
export const WEEKDAY_OPTIONS: ReadonlyArray<{
  value: number;
  short: string;
  label: string;
  ics: string;
}> = [
  { value: 1, short: 'T2', label: 'Thứ 2', ics: 'MO' },
  { value: 2, short: 'T3', label: 'Thứ 3', ics: 'TU' },
  { value: 3, short: 'T4', label: 'Thứ 4', ics: 'WE' },
  { value: 4, short: 'T5', label: 'Thứ 5', ics: 'TH' },
  { value: 5, short: 'T6', label: 'Thứ 6', ics: 'FR' },
  { value: 6, short: 'T7', label: 'Thứ 7', ics: 'SA' },
  { value: 0, short: 'CN', label: 'Chủ nhật', ics: 'SU' },
];

export const COMMON_TIMEZONES: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'Asia/Ho_Chi_Minh', label: 'Việt Nam (GMT+7)' },
  { value: 'Asia/Bangkok', label: 'Thái Lan (GMT+7)' },
  { value: 'Asia/Singapore', label: 'Singapore (GMT+8)' },
  { value: 'Asia/Taipei', label: 'Đài Loan (GMT+8)' },
  { value: 'Asia/Tokyo', label: 'Nhật Bản (GMT+9)' },
  { value: 'Asia/Seoul', label: 'Hàn Quốc (GMT+9)' },
  { value: 'Australia/Sydney', label: 'Úc · Sydney' },
  { value: 'Asia/Kolkata', label: 'Ấn Độ (GMT+5:30)' },
  { value: 'Asia/Dubai', label: 'Dubai (GMT+4)' },
  { value: 'Europe/London', label: 'Anh · London' },
  { value: 'Europe/Paris', label: 'Pháp · Paris' },
  { value: 'Europe/Berlin', label: 'Đức · Berlin' },
  { value: 'America/New_York', label: 'Mỹ · New York' },
  { value: 'America/Chicago', label: 'Mỹ · Chicago' },
  { value: 'America/Los_Angeles', label: 'Mỹ · Los Angeles' },
  { value: 'America/Toronto', label: 'Canada · Toronto' },
  { value: 'UTC', label: 'UTC (GMT+0)' },
];

const WEEKDAY_NAME_TO_NUM: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function isValidTimezone(tz: string): boolean {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function getDefaultTimezone(): string {
  try {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (detected && isValidTimezone(detected)) return detected;
  } catch {
    // Fallback
  }
  return 'Asia/Ho_Chi_Minh';
}

export function getTimezoneOptions(extraTz?: string): { value: string; label: string }[] {
  const list = [...COMMON_TIMEZONES];
  const candidates = [getDefaultTimezone(), extraTz].filter(
    (tz): tz is string => Boolean(tz && isValidTimezone(tz))
  );
  for (const tz of candidates) {
    if (!list.some((item) => item.value === tz)) {
      list.unshift({ value: tz, label: `${tz} (${getTimezoneShortOffset(tz)})` });
    }
  }
  return list;
}

export function getTimezoneShortOffset(timeZone: string, date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset',
    }).formatToParts(date);
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value;
    if (tzPart) return tzPart;
  } catch {
    // Fallback
  }
  return timeZone;
}

export function getTimezoneDisplayLabel(timeZone: string): string {
  const match = COMMON_TIMEZONES.find((t) => t.value === timeZone);
  if (match) return match.label;
  return `${timeZone} (${getTimezoneShortOffset(timeZone)})`;
}

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  weekday: number; // 0=Sun..6=Sat
  hour: number;
  minute: number;
  second: number;
}

export function getZonedParts(utcMs: number, timeZone: string): ZonedParts {
  const safeTz = isValidTimezone(timeZone) ? timeZone : getDefaultTimezone();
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

export function zonedWallTimeToUtcMs(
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

export function to12Hour(hour24: number, minute: number): {
  hour12: number;
  minute: number;
  period: 'AM' | 'PM';
} {
  const h = Math.min(23, Math.max(0, Math.floor(hour24) || 0));
  const m = Math.min(59, Math.max(0, Math.floor(minute) || 0));
  const period: 'AM' | 'PM' = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return { hour12, minute: m, period };
}

export function to24HourString(hour12: number, minute: number, period: 'AM' | 'PM'): string {
  const h12 = Math.min(12, Math.max(1, Math.floor(hour12) || 12));
  const m = Math.min(59, Math.max(0, Math.floor(minute) || 0));
  let h24 = h12 % 12;
  if (period === 'PM') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function parseTimeOfDay(remindAt: string): { hour24: number; minute: number; timeStr: string } {
  const raw = String(remindAt || '').trim();
  const monthlyParsed = parseMonthlyRemindAt(raw);
  if (monthlyParsed) {
    return {
      hour24: monthlyParsed.hour24,
      minute: monthlyParsed.minute,
      timeStr: monthlyParsed.timeStr,
    };
  }
  const timePart = raw.includes('T') ? raw.split('T')[1] || '' : raw;
  const match = timePart.match(/^(\d{1,2}):(\d{1,2})/);
  if (match) {
    const h = Math.min(23, Math.max(0, parseInt(match[1], 10)));
    const m = Math.min(59, Math.max(0, parseInt(match[2], 10)));
    return {
      hour24: h,
      minute: m,
      timeStr: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
    };
  }
  return { hour24: 9, minute: 0, timeStr: '09:00' };
}

export function formatTime12h(remindAt: string): string {
  const { hour24, minute } = parseTimeOfDay(remindAt);
  const { hour12, period } = to12Hour(hour24, minute);
  return `${String(hour12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`;
}

export function normalizeWeekdays(weekdays: unknown, fallbackRemindAt?: string): number[] {
  if (Array.isArray(weekdays)) {
    const unique = new Set<number>();
    for (const v of weekdays) {
      const n = typeof v === 'number' ? Math.floor(v) : parseInt(String(v), 10);
      if (Number.isInteger(n) && n >= 0 && n <= 6) {
        unique.add(n);
      }
    }
    if (unique.size > 0) {
      return WEEKDAY_OPTIONS.map((o) => o.value).filter((d) => unique.has(d));
    }
  }
  // Legacy fallback: derive weekday from legacy YYYY-MM-DDTHH:mm if present
  if (fallbackRemindAt && fallbackRemindAt.includes('T')) {
    const [datePart] = fallbackRemindAt.split('T');
    const [y, m, d] = (datePart || '').split('-').map(Number);
    if (y && m && d) {
      const dt = new Date(y, m - 1, d);
      if (!isNaN(dt.getTime())) return [dt.getDay()];
    }
  }
  return [];
}

export function formatWeekdaysSummary(weekdays: number[]): string {
  if (weekdays.length === 0) return 'Chưa chọn ngày';
  if (weekdays.length === 7) return 'Hằng ngày';
  const sorted = [...weekdays].sort((a, b) => a - b);
  if (sorted.length === 5 && sorted.join(',') === '1,2,3,4,5') return 'T2 – T6';
  if (sorted.length === 2 && sorted.join(',') === '0,6') return 'T7, CN';
  return WEEKDAY_OPTIONS.filter((o) => weekdays.includes(o.value))
    .map((o) => o.short)
    .join(', ');
}

export interface NormalizedReminderSchedule {
  repeat: ReminderRepeat;
  calendarType: ReminderCalendarType;
  timeStr: string;
  hour24: number;
  minute: number;
  timezone: string;
  weekdays: number[];
  monthDay: number; // 1..31 (solar) or 1..30 (lunar)
  leadMinutes: number;
  repeatAfterMinutes: number;
}

export function normalizeReminderSchedule(rem: ReminderItem): NormalizedReminderSchedule {
  const monthlyParsed = parseMonthlyRemindAt(rem.remindAt);
  const repeat: ReminderRepeat =
    rem.repeat === 'monthly' || monthlyParsed ? 'monthly' : 'weekly';
  const calendarType: ReminderCalendarType =
    repeat === 'monthly' &&
    (rem.calendarType === 'lunar' || monthlyParsed?.calendarType === 'lunar')
      ? 'lunar'
      : 'solar';
  const { hour24, minute, timeStr } = monthlyParsed
    ? {
        hour24: monthlyParsed.hour24,
        minute: monthlyParsed.minute,
        timeStr: monthlyParsed.timeStr,
      }
    : parseTimeOfDay(rem.remindAt);
  const timezone =
    rem.timezone && isValidTimezone(rem.timezone) ? rem.timezone : getDefaultTimezone();
  const weekdays = normalizeWeekdays(rem.weekdays, rem.remindAt);
  const defaultDay =
    calendarType === 'lunar'
      ? (() => {
          const p = getZonedParts(Date.now(), timezone);
          return solarToLunar(p.year, p.month, p.day).day;
        })()
      : getZonedParts(Date.now(), timezone).day;
  const monthDay = clampMonthDay(
    rem.monthDay ?? monthlyParsed?.monthDay ?? defaultDay,
    1,
    calendarType
  );
  const leadMinutes = Math.min(720, Math.max(0, Math.floor(Number(rem.leadMinutes) || 0)));
  // Monthly reminders strictly notify ONCE per month (never repeat-spam)
  const repeatAfterMinutes =
    repeat === 'monthly'
      ? 0
      : Math.min(
          MAX_REPEAT_AFTER_MINUTES,
          Math.max(0, Math.floor(Number(rem.repeatAfterMinutes) || 0))
        );
  return {
    repeat,
    calendarType,
    timeStr,
    hour24,
    minute,
    timezone,
    weekdays,
    monthDay,
    leadMinutes,
    repeatAfterMinutes,
  };
}

export interface ReminderOccurrence {
  occKey: string; // YYYY-MM-DD@HH:mm in reminder timezone (Gregorian date even for lunar reminders)
  year: number;
  month: number;
  day: number;
  weekday: number;
  scheduledMs: number;
  lunar?: LunarDate;
  lunarLabel?: string;
}

function formatLunarShortLabel(lunar: LunarDate): string {
  const leapSuffix = lunar.isLeap ? ' nhuận' : '';
  return `${lunar.day}/${lunar.month}${leapSuffix} ÂL`;
}

export function getReminderOccurrences(
  sched: NormalizedReminderSchedule,
  nowMs: number,
  daysBack = 1,
  daysForward = 8
): ReminderOccurrence[] {
  if (sched.repeat === 'monthly') {
    const nowParts = getZonedParts(nowMs, sched.timezone);
    const out: ReminderOccurrence[] = [];
    if (sched.calendarType === 'lunar') {
      const lunarOccs = getLunarMonthlyOccurrenceDates(
        nowParts.year,
        nowParts.month,
        nowParts.day,
        sched.monthDay,
        1,
        2
      );
      for (const lo of lunarOccs) {
        const { year: y, month: m, day: d } = lo.solar;
        const scheduledMs = zonedWallTimeToUtcMs(
          y,
          m,
          d,
          sched.hour24,
          sched.minute,
          sched.timezone
        );
        const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
        const occKey = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}@${sched.timeStr}`;
        out.push({
          occKey,
          year: y,
          month: m,
          day: d,
          weekday: wd,
          scheduledMs,
          lunar: lo.lunar,
          lunarLabel: formatLunarShortLabel(lo.lunar),
        });
      }
      return out.sort((a, b) => a.scheduledMs - b.scheduledMs);
    }
    // Probe previous month, current month, and next 2 months (solar)
    for (let monthOffset = -1; monthOffset <= 2; monthOffset += 1) {
      const ref = new Date(Date.UTC(nowParts.year, nowParts.month - 1 + monthOffset, 1));
      const y = ref.getUTCFullYear();
      const m = ref.getUTCMonth() + 1;
      const d = getEffectiveDayInMonth(y, m, sched.monthDay);
      const scheduledMs = zonedWallTimeToUtcMs(y, m, d, sched.hour24, sched.minute, sched.timezone);
      const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      const occKey = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}@${sched.timeStr}`;
      out.push({ occKey, year: y, month: m, day: d, weekday: wd, scheduledMs });
    }
    return out.sort((a, b) => a.scheduledMs - b.scheduledMs);
  }

  if (sched.weekdays.length === 0) return [];
  const weekdaySet = new Set(sched.weekdays);
  const nowParts = getZonedParts(nowMs, sched.timezone);
  const baseUtcDay = Date.UTC(nowParts.year, nowParts.month - 1, nowParts.day, 12, 0, 0);
  const out: ReminderOccurrence[] = [];

  for (let offset = -daysBack; offset <= daysForward; offset += 1) {
    const probe = new Date(baseUtcDay + offset * 86_400_000);
    const y = probe.getUTCFullYear();
    const m = probe.getUTCMonth() + 1;
    const d = probe.getUTCDate();
    const wd = probe.getUTCDay();
    if (!weekdaySet.has(wd)) continue;

    const scheduledMs = zonedWallTimeToUtcMs(y, m, d, sched.hour24, sched.minute, sched.timezone);
    const occKey = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}@${sched.timeStr}`;
    out.push({ occKey, year: y, month: m, day: d, weekday: wd, scheduledMs });
  }

  return out.sort((a, b) => a.scheduledMs - b.scheduledMs);
}

export interface MonthlyReminderStatus {
  state: 'upcoming' | 'due_today' | 'overdue' | 'completed';
  calendarType: ReminderCalendarType;
  monthKey: string; // Solar YYYY-MM of the due date (for local completion history)
  currentOccKey: string; // This month's occurrence key
  effectiveDay: number; // Effective day (1..31 solar or 1..30 lunar)
  currentSolarDate: { year: number; month: number; day: number };
  currentLunar?: LunarDate;
  currentScheduledMs: number;
  nextScheduledMs: number;
  nextSolarDate: { year: number; month: number; day: number };
  nextLunar?: LunarDate;
  daysUntilDue: number;
  daysOverdue: number;
  isMonthDone: boolean;
}

export function isMonthlyDoneForMonth(rem: ReminderItem, monthKey: string): boolean {
  if (!rem.lastNotifiedFor || !rem.lastNotifiedFor.startsWith('done:')) return false;
  const doneOcc = rem.lastNotifiedFor.slice(5);
  return doneOcc.startsWith(`${monthKey}-`);
}

function isDoneInSameLunarMonth(lastNotifiedFor: string | undefined, targetLunar: LunarDate): boolean {
  if (!lastNotifiedFor || !lastNotifiedFor.startsWith('done:')) return false;
  const doneOcc = lastNotifiedFor.slice(5);
  const match = doneOcc.match(/^(\d{4})-(\d{2})-(\d{2})@/);
  if (!match) return false;
  const doneLunar = solarToLunar(Number(match[1]), Number(match[2]), Number(match[3]));
  return isSameLunarMonth(doneLunar, targetLunar);
}

export function getMonthlyReminderStatus(
  rem: ReminderItem,
  nowMs = Date.now(),
  localCompletionExists = false
): MonthlyReminderStatus {
  const sched = normalizeReminderSchedule(rem);
  const nowParts = getZonedParts(nowMs, sched.timezone);
  const todayMidnightUtc = Date.UTC(nowParts.year, nowParts.month - 1, nowParts.day);

  if (sched.calendarType === 'lunar') {
    const lunarOccs = getLunarMonthlyOccurrenceDates(
      nowParts.year,
      nowParts.month,
      nowParts.day,
      sched.monthDay,
      0,
      1
    );
    const curr = lunarOccs[0];
    const next = lunarOccs[1] || lunarOccs[0];
    const monthKey = formatMonthKey(curr.solar.year, curr.solar.month);
    const currentOccKey = `${monthKey}-${String(curr.solar.day).padStart(2, '0')}@${sched.timeStr}`;
    const currentScheduledMs = zonedWallTimeToUtcMs(
      curr.solar.year,
      curr.solar.month,
      curr.solar.day,
      sched.hour24,
      sched.minute,
      sched.timezone
    );
    const nextScheduledMs = zonedWallTimeToUtcMs(
      next.solar.year,
      next.solar.month,
      next.solar.day,
      sched.hour24,
      sched.minute,
      sched.timezone
    );
    const isMonthDone =
      isDoneInSameLunarMonth(rem.lastNotifiedFor, curr.lunar) || localCompletionExists;
    if (isMonthDone) {
      return {
        state: 'completed',
        calendarType: 'lunar',
        monthKey,
        currentOccKey,
        effectiveDay: curr.lunar.day,
        currentSolarDate: curr.solar,
        currentLunar: curr.lunar,
        currentScheduledMs,
        nextScheduledMs,
        nextSolarDate: next.solar,
        nextLunar: next.lunar,
        daysUntilDue: Math.max(0, Math.ceil((nextScheduledMs - nowMs) / 86_400_000)),
        daysOverdue: 0,
        isMonthDone: true,
      };
    }

    const dueMidnightUtc = Date.UTC(curr.solar.year, curr.solar.month - 1, curr.solar.day);
    const dayDiff = Math.round((todayMidnightUtc - dueMidnightUtc) / 86_400_000);
    if (dayDiff > 0) {
      return {
        state: 'overdue',
        calendarType: 'lunar',
        monthKey,
        currentOccKey,
        effectiveDay: curr.lunar.day,
        currentSolarDate: curr.solar,
        currentLunar: curr.lunar,
        currentScheduledMs,
        nextScheduledMs,
        nextSolarDate: next.solar,
        nextLunar: next.lunar,
        daysUntilDue: 0,
        daysOverdue: dayDiff,
        isMonthDone: false,
      };
    }
    if (dayDiff === 0) {
      return {
        state: 'due_today',
        calendarType: 'lunar',
        monthKey,
        currentOccKey,
        effectiveDay: curr.lunar.day,
        currentSolarDate: curr.solar,
        currentLunar: curr.lunar,
        currentScheduledMs,
        nextScheduledMs: currentScheduledMs >= nowMs ? currentScheduledMs : nextScheduledMs,
        nextSolarDate: next.solar,
        nextLunar: next.lunar,
        daysUntilDue: 0,
        daysOverdue: 0,
        isMonthDone: false,
      };
    }
    return {
      state: 'upcoming',
      calendarType: 'lunar',
      monthKey,
      currentOccKey,
      effectiveDay: curr.lunar.day,
      currentSolarDate: curr.solar,
      currentLunar: curr.lunar,
      currentScheduledMs,
      nextScheduledMs: currentScheduledMs,
      nextSolarDate: curr.solar,
      nextLunar: curr.lunar,
      daysUntilDue: Math.abs(dayDiff),
      daysOverdue: 0,
      isMonthDone: false,
    };
  }

  const monthKey = formatMonthKey(nowParts.year, nowParts.month);
  const effectiveDay = getEffectiveDayInMonth(nowParts.year, nowParts.month, sched.monthDay);
  const currentSolarDate = { year: nowParts.year, month: nowParts.month, day: effectiveDay };
  const currentOccKey = `${monthKey}-${String(effectiveDay).padStart(2, '0')}@${sched.timeStr}`;
  const currentScheduledMs = zonedWallTimeToUtcMs(
    nowParts.year,
    nowParts.month,
    effectiveDay,
    sched.hour24,
    sched.minute,
    sched.timezone
  );

  const nextRef = new Date(Date.UTC(nowParts.year, nowParts.month, 1));
  const nextY = nextRef.getUTCFullYear();
  const nextM = nextRef.getUTCMonth() + 1;
  const nextD = getEffectiveDayInMonth(nextY, nextM, sched.monthDay);
  const nextSolarDate = { year: nextY, month: nextM, day: nextD };
  const nextMonthScheduledMs = zonedWallTimeToUtcMs(
    nextY,
    nextM,
    nextD,
    sched.hour24,
    sched.minute,
    sched.timezone
  );

  const isMonthDone = isMonthlyDoneForMonth(rem, monthKey) || localCompletionExists;
  if (isMonthDone) {
    return {
      state: 'completed',
      calendarType: 'solar',
      monthKey,
      currentOccKey,
      effectiveDay,
      currentSolarDate,
      currentScheduledMs,
      nextScheduledMs: nextMonthScheduledMs,
      nextSolarDate,
      daysUntilDue: Math.max(0, Math.ceil((nextMonthScheduledMs - nowMs) / 86_400_000)),
      daysOverdue: 0,
      isMonthDone: true,
    };
  }

  const dueMidnightUtc = Date.UTC(nowParts.year, nowParts.month - 1, effectiveDay);
  const dayDiff = Math.round((todayMidnightUtc - dueMidnightUtc) / 86_400_000);

  if (dayDiff > 0) {
    return {
      state: 'overdue',
      calendarType: 'solar',
      monthKey,
      currentOccKey,
      effectiveDay,
      currentSolarDate,
      currentScheduledMs,
      nextScheduledMs: nextMonthScheduledMs,
      nextSolarDate,
      daysUntilDue: 0,
      daysOverdue: dayDiff,
      isMonthDone: false,
    };
  }

  if (dayDiff === 0) {
    return {
      state: 'due_today',
      calendarType: 'solar',
      monthKey,
      currentOccKey,
      effectiveDay,
      currentSolarDate,
      currentScheduledMs,
      nextScheduledMs: currentScheduledMs >= nowMs ? currentScheduledMs : nextMonthScheduledMs,
      nextSolarDate,
      daysUntilDue: 0,
      daysOverdue: 0,
      isMonthDone: false,
    };
  }

  return {
    state: 'upcoming',
    calendarType: 'solar',
    monthKey,
    currentOccKey,
    effectiveDay,
    currentSolarDate,
    currentScheduledMs,
    nextScheduledMs: currentScheduledMs,
    nextSolarDate: currentSolarDate,
    daysUntilDue: Math.abs(dayDiff),
    daysOverdue: 0,
    isMonthDone: false,
  };
}

export function isOccurrenceDismissed(rem: ReminderItem, occKey: string): boolean {
  if (rem.lastNotifiedFor === `done:${occKey}`) return true;
  if (rem.repeat === 'monthly' && rem.lastNotifiedFor?.startsWith('done:')) {
    const monthlyParsed = parseMonthlyRemindAt(rem.remindAt);
    const isLunar = rem.calendarType === 'lunar' || monthlyParsed?.calendarType === 'lunar';
    if (isLunar) {
      const m = occKey.match(/^(\d{4})-(\d{2})-(\d{2})@/);
      if (m) {
        const occLunar = solarToLunar(Number(m[1]), Number(m[2]), Number(m[3]));
        return isDoneInSameLunarMonth(rem.lastNotifiedFor, occLunar);
      }
      return false;
    }
    const monthPrefix = occKey.slice(0, 7); // YYYY-MM
    if (monthPrefix.length === 7 && rem.lastNotifiedFor.slice(5).startsWith(`${monthPrefix}-`)) {
      return true;
    }
  }
  return false;
}

export function makeDismissedKey(occKey: string): string {
  return `done:${occKey}`.slice(0, 40);
}

export function getActiveSessionOccKey(rem: ReminderItem, nowMs = Date.now()): string | null {
  if (rem.deletedAt || !rem.enabled) return null;
  const sched = normalizeReminderSchedule(rem);
  if (sched.repeat === 'monthly') {
    const status = getMonthlyReminderStatus(rem, nowMs);
    if (status.isMonthDone) return null;
    if (status.state === 'due_today' || status.state === 'overdue') {
      return status.currentOccKey;
    }
    return null;
  }

  if (sched.weekdays.length === 0) return null;

  const nowParts = getZonedParts(nowMs, sched.timezone);
  const todayPrefix = `${nowParts.year}-${String(nowParts.month).padStart(2, '0')}-${String(
    nowParts.day
  ).padStart(2, '0')}@`;

  const occurrences = getReminderOccurrences(sched, nowMs, 1, 2);
  const leadMs = sched.leadMinutes * 60_000;
  const repeatMs = sched.repeatAfterMinutes * 60_000;
  const endWindowMs = repeatMs > 0 ? MAX_REPEAT_WINDOW_MS : DUE_GRACE_MS;

  for (const occ of occurrences) {
    if (isOccurrenceDismissed(rem, occ.occKey)) continue;
    const endMs = occ.scheduledMs + endWindowMs;
    const isToday = occ.occKey.startsWith(todayPrefix);
    if ((isToday && nowMs <= endMs) || (nowMs >= occ.scheduledMs - leadMs && nowMs <= endMs)) {
      return occ.occKey;
    }
  }
  return null;
}

export function getDismissedTodayOccKey(rem: ReminderItem, nowMs = Date.now()): string | null {
  if (rem.deletedAt || !rem.enabled) return null;
  if (!rem.lastNotifiedFor || !rem.lastNotifiedFor.startsWith('done:')) return null;
  const sched = normalizeReminderSchedule(rem);
  const nowParts = getZonedParts(nowMs, sched.timezone);
  if (sched.repeat === 'monthly') {
    const monthPrefix = `${formatMonthKey(nowParts.year, nowParts.month)}-`;
    const doneOcc = rem.lastNotifiedFor.slice(5);
    return doneOcc.startsWith(monthPrefix) ? doneOcc : null;
  }
  const todayPrefix = `${nowParts.year}-${String(nowParts.month).padStart(2, '0')}-${String(
    nowParts.day
  ).padStart(2, '0')}@`;
  const doneOcc = rem.lastNotifiedFor.slice(5);
  return doneOcc.startsWith(todayPrefix) ? doneOcc : null;
}

export interface NextPushInfo {
  targetMs: number;
  scheduledMs: number;
  kind: 'pre' | 'due' | 'repeat';
  occKey: string;
}

export function getNextPushInfo(rem: ReminderItem, nowMs = Date.now()): NextPushInfo | null {
  const sched = normalizeReminderSchedule(rem);
  if (sched.repeat !== 'monthly' && sched.weekdays.length === 0) return null;

  const occurrences = getReminderOccurrences(sched, nowMs, 1, 8);
  const leadMs = sched.leadMinutes * 60_000;
  const repeatMs = sched.repeatAfterMinutes * 60_000;

  for (const occ of occurrences) {
    if (isOccurrenceDismissed(rem, occ.occKey)) continue;

    if (nowMs >= occ.scheduledMs) {
      const elapsed = nowMs - occ.scheduledMs;
      if (sched.repeat !== 'monthly' && repeatMs > 0 && elapsed <= MAX_REPEAT_WINDOW_MS) {
        const nextStep = Math.floor(elapsed / repeatMs) + 1;
        const nextRepeatMs = occ.scheduledMs + nextStep * repeatMs;
        if (nextRepeatMs <= occ.scheduledMs + MAX_REPEAT_WINDOW_MS) {
          return {
            targetMs: nextRepeatMs,
            scheduledMs: occ.scheduledMs,
            kind: 'repeat',
            occKey: occ.occKey,
          };
        }
      }
      continue;
    }

    if (leadMs > 0) {
      const preMs = occ.scheduledMs - leadMs;
      if (nowMs < preMs) {
        return {
          targetMs: preMs,
          scheduledMs: occ.scheduledMs,
          kind: 'pre',
          occKey: occ.occKey,
        };
      }
    }

    return {
      targetMs: occ.scheduledMs,
      scheduledMs: occ.scheduledMs,
      kind: 'due',
      occKey: occ.occKey,
    };
  }

  return null;
}

export function formatCountdownLive(targetMs: number, nowMs = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  if (diffSec === 0) return '00s';
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;

  if (days > 0) {
    return `${days} ngày ${String(hours).padStart(2, '0')}g ${String(mins).padStart(2, '0')}p`;
  }
  if (hours > 0) {
    return `${hours}g ${String(mins).padStart(2, '0')}p ${String(secs).padStart(2, '0')}s`;
  }
  if (mins > 0) {
    return `${mins}p ${String(secs).padStart(2, '0')}s`;
  }
  return `${secs}s`;
}

export function getNextPushLabel(info: NextPushInfo, nowMs = Date.now()): string {
  const text = formatCountdownLive(info.targetMs, nowMs);
  if (info.kind === 'pre') return `Báo trước sau ${text}`;
  if (info.kind === 'repeat') return `Nhắc lại sau ${text}`;
  return `Push sau ${text}`;
}

export function getReminderSortTimestamp(rem: ReminderItem, nowMs = Date.now()): number {
  const sched = normalizeReminderSchedule(rem);
  if (sched.repeat === 'monthly') {
    const status = getMonthlyReminderStatus(rem, nowMs);
    // Keep overdue & due_today monthly reminders right near the top
    if (status.state === 'overdue') return nowMs - 86_400_000 - status.daysOverdue;
    if (status.state === 'due_today') return status.currentScheduledMs;
    if (status.state === 'upcoming') return status.currentScheduledMs;
    return status.nextScheduledMs + 365 * 86_400_000;
  }
  const info = getNextPushInfo(rem, nowMs);
  return info ? info.targetMs : Number.MAX_SAFE_INTEGER;
}

// --- Synchronous single-fire deduplication acrossStrictMode, events, and browser tabs ---
const firedMemory = new Set<string>();

function readFiredMap(nowMs: number): Record<string, number> {
  const map: Record<string, number> = {};
  try {
    const raw = localStorage.getItem(FIRED_STORAGE_KEY);
    if (!raw) return map;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === 'number' && nowMs - v < FIRED_TTL_MS) {
          map[k] = v;
        }
      }
    }
  } catch {
    // Ignore storage parse error
  }
  return map;
}

function writeFiredMap(map: Record<string, number>): void {
  try {
    localStorage.setItem(FIRED_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota error
  }
}

function hasFiredSlot(slotKey: string, map: Record<string, number>): boolean {
  return firedMemory.has(slotKey) || Object.prototype.hasOwnProperty.call(map, slotKey);
}

function markSlotFired(slotKey: string, map: Record<string, number>, nowMs: number): void {
  firedMemory.add(slotKey);
  map[slotKey] = nowMs;
}

const PUSH_FIRED_CACHE = 'qltc-push-fired-v1';
const PUSH_ACK_CACHE = 'qltc-push-ack-v1';
const PUSH_OPEN_CACHE = 'qltc-push-open-v1';
const PENDING_OPEN_TTL_MS = 5 * 60_000;

export interface PendingOpenReminders {
  openId?: string;
  reminderId?: string;
  occKey?: string;
  at: number;
}

export async function consumeOpenRemindersFromSwCache(
  nowMs = Date.now()
): Promise<PendingOpenReminders | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await window.caches.open(PUSH_OPEN_CACHE);
    const req = new Request('/_push_open/latest');
    const res = await cache.match(req);
    if (!res) return null;
    await cache.delete(req);
    const parsed = (await res.json()) as Partial<PendingOpenReminders> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    const at = typeof parsed.at === 'number' && Number.isFinite(parsed.at) ? parsed.at : nowMs;
    if (nowMs - at > PENDING_OPEN_TTL_MS) return null;
    return {
      openId: typeof parsed.openId === 'string' ? parsed.openId : undefined,
      reminderId:
        typeof parsed.reminderId === 'string' && parsed.reminderId.trim()
          ? parsed.reminderId.trim()
          : undefined,
      occKey:
        typeof parsed.occKey === 'string' && parsed.occKey.trim()
          ? parsed.occKey.trim()
          : undefined,
      at,
    };
  } catch {
    return null;
  }
}

export interface AckedOccurrence {
  reminderId: string;
  occKey: string;
}

const OCC_KEY_FORMAT_RE = /^\d{4}-\d{2}-\d{2}@\d{2}:\d{2}$/;

export function parseReminderFromTag(tag: string | undefined | null): AckedOccurrence | null {
  if (typeof tag !== 'string') return null;
  const match = tag.match(/^(?:pre|due|rep):([^:]+):(\d{4}-\d{2}-\d{2}@\d{2}:\d{2})(?::\d+)?$/);
  if (!match) return null;
  return { reminderId: match[1], occKey: match[2] };
}

export function consumeAckFromUrlParams(): AckedOccurrence | null {
  if (typeof window === 'undefined') return null;
  try {
    const url = new URL(window.location.href);
    const reminderId = (url.searchParams.get('ackRem') || '').trim();
    const occKey = (url.searchParams.get('ackOcc') || '').trim();
    if (!url.searchParams.has('ackRem') && !url.searchParams.has('ackOcc')) {
      return null;
    }
    url.searchParams.delete('ackRem');
    url.searchParams.delete('ackOcc');
    const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(window.history.state, '', cleanUrl || '/');
    if (reminderId && OCC_KEY_FORMAT_RE.test(occKey)) {
      return { reminderId, occKey };
    }
  } catch {
    // Ignore URL parsing errors
  }
  return null;
}

export async function closeReminderNotifications(
  reminderId: string,
  occKey: string
): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if (!reminderId || !occKey) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    if (!reg || typeof reg.getNotifications !== 'function') return;
    const list = await reg.getNotifications();
    for (const n of list) {
      const data = (n.data || {}) as { reminderId?: unknown; occKey?: unknown };
      let nRem = typeof data.reminderId === 'string' ? data.reminderId : '';
      let nOcc = typeof data.occKey === 'string' ? data.occKey : '';
      if (!nRem || !nOcc) {
        const parsed = parseReminderFromTag(n.tag);
        if (parsed) {
          nRem = nRem || parsed.reminderId;
          nOcc = nOcc || parsed.occKey;
        }
      }
      if (nRem === reminderId && nOcc === occKey) {
        n.close();
      }
    }
  } catch {
    // Ignore
  }
}

export async function syncAckedOccurrencesFromSwCache(
  nowMs = Date.now()
): Promise<AckedOccurrence[]> {
  if (typeof window === 'undefined' || !('caches' in window)) return [];
  const results: AckedOccurrence[] = [];
  try {
    const cache = await window.caches.open(PUSH_ACK_CACHE);
    const requests = await cache.keys();
    if (requests.length === 0) return [];

    for (const req of requests) {
      const idx = req.url.indexOf('/_push_ack/');
      if (idx === -1) continue;
      const tail = req.url.slice(idx + '/_push_ack/'.length);
      const slashIdx = tail.indexOf('/');
      if (slashIdx === -1) {
        await cache.delete(req);
        continue;
      }

      let reminderId = '';
      let occKey = '';
      try {
        reminderId = decodeURIComponent(tail.slice(0, slashIdx));
        occKey = decodeURIComponent(tail.slice(slashIdx + 1));
      } catch {
        await cache.delete(req);
        continue;
      }

      const res = await cache.match(req);
      const tsText = res ? await res.text() : '';
      const ts = parseInt(tsText, 10);
      const validTs = Number.isFinite(ts) ? ts : nowMs;

      await cache.delete(req);
      if (nowMs - validTs >= FIRED_TTL_MS) continue;
      if (reminderId && OCC_KEY_FORMAT_RE.test(occKey)) {
        results.push({ reminderId, occKey });
      }
    }
  } catch {
    // Ignore cache access errors
  }
  return results;
}

export function markReminderSlotFired(slotKey: string, nowMs = Date.now()): void {
  if (!slotKey) return;
  if (firedMemory.has(slotKey)) return;
  const map = readFiredMap(nowMs);
  if (!Object.prototype.hasOwnProperty.call(map, slotKey)) {
    markSlotFired(slotKey, map, nowMs);
    writeFiredMap(map);
  } else {
    firedMemory.add(slotKey);
  }
}

export async function syncFiredTagsFromSwCache(nowMs = Date.now()): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await window.caches.open(PUSH_FIRED_CACHE);
    const requests = await cache.keys();
    if (requests.length === 0) return;

    const map = readFiredMap(nowMs);
    let dirty = false;

    for (const req of requests) {
      const idx = req.url.indexOf('/_push_fired/');
      if (idx === -1) continue;
      const encoded = req.url.slice(idx + '/_push_fired/'.length);
      let tag = '';
      try {
        tag = decodeURIComponent(encoded);
      } catch {
        continue;
      }

      const res = await cache.match(req);
      const tsText = res ? await res.text() : '';
      const ts = parseInt(tsText, 10);
      const validTs = Number.isFinite(ts) ? ts : nowMs;

      if (nowMs - validTs >= FIRED_TTL_MS) {
        await cache.delete(req);
        continue;
      }

      if (tag && !hasFiredSlot(tag, map)) {
        markSlotFired(tag, map, validTs);
        dirty = true;
      }
    }

    if (dirty) {
      writeFiredMap(map);
    }
  } catch {
    // Ignore cache access errors
  }
}

export function clearReminderFiredSlots(reminderId: string): void {
  const needle = `:${reminderId}:`;
  for (const key of Array.from(firedMemory)) {
    if (key.includes(needle)) firedMemory.delete(key);
  }
  try {
    const raw = localStorage.getItem(FIRED_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, number>;
      let changed = false;
      for (const key of Object.keys(parsed)) {
        if (key.includes(needle)) {
          delete parsed[key];
          changed = true;
        }
      }
      if (changed) writeFiredMap(parsed);
    }
  } catch {
    // Ignore
  }

  if (typeof window !== 'undefined' && 'caches' in window) {
    void window.caches
      .open(PUSH_FIRED_CACHE)
      .then(async (cache) => {
        const requests = await cache.keys();
        for (const req of requests) {
          const idx = req.url.indexOf('/_push_fired/');
          if (idx === -1) continue;
          try {
            const tag = decodeURIComponent(req.url.slice(idx + '/_push_fired/'.length));
            if (tag.includes(needle)) {
              await cache.delete(req);
            }
          } catch {
            // Ignore
          }
        }
      })
      .catch(() => {
        // Ignore
      });
  }
}

export interface DueReminderNotification {
  reminderId: string;
  occKey: string;
  stage: 'pre' | 'due' | 'repeat';
  title: string;
  body: string;
  tag: string;
  repeat?: 'weekly' | 'monthly';
}

export function collectDueReminderNotifications(
  reminders: ReminderItem[],
  nowMs = Date.now(),
  minElapsedMs = 0
): DueReminderNotification[] {
  if (!reminders || reminders.length === 0) return [];

  const firedMap = readFiredMap(nowMs);
  let mapDirty = false;
  const toSend: DueReminderNotification[] = [];

  for (const rem of reminders) {
    if (rem.deletedAt || !rem.enabled) continue;
    const sched = normalizeReminderSchedule(rem);
    if (sched.repeat !== 'monthly' && sched.weekdays.length === 0) continue;

    const occurrences = getReminderOccurrences(sched, nowMs, 1, 2);
    const leadMs = sched.leadMinutes * 60_000;
    const repeatMs = sched.repeat === 'monthly' ? 0 : sched.repeatAfterMinutes * 60_000;
    const timeLabel = formatTime12h(sched.timeStr);
    const noteSuffix = rem.note ? ` — ${rem.note}` : '';

    for (const occ of occurrences) {
      if (isOccurrenceDismissed(rem, occ.occKey)) continue;

      const preKey = `pre:${rem.id}:${occ.occKey}`;
      const dueKey = `due:${rem.id}:${occ.occKey}`;

      if (nowMs >= occ.scheduledMs) {
        const elapsed = nowMs - occ.scheduledMs;

        // Suppress stale pre-alert once due time has arrived
        if (!hasFiredSlot(preKey, firedMap)) {
          markSlotFired(preKey, firedMap, nowMs);
          mapDirty = true;
        }

        if (repeatMs > 0) {
          // Hard stop: never re-push once past 1 hour after scheduled time
          if (elapsed > MAX_REPEAT_WINDOW_MS) continue;

          const step = Math.floor(elapsed / repeatMs);
          const stepStartMs = occ.scheduledMs + step * repeatMs;
          if (nowMs - stepStartMs < minElapsedMs) continue;

          // Silently mark earlier skipped slots so unlocking never spams multiple alerts
          if (step > 0) {
            if (!hasFiredSlot(dueKey, firedMap)) {
              markSlotFired(dueKey, firedMap, nowMs);
              mapDirty = true;
            }
            for (let k = 1; k < step; k += 1) {
              const prevKey = `rep:${rem.id}:${occ.occKey}:${k}`;
              if (!hasFiredSlot(prevKey, firedMap)) {
                markSlotFired(prevKey, firedMap, nowMs);
                mapDirty = true;
              }
            }
          }

          const latestKey = step === 0 ? dueKey : `rep:${rem.id}:${occ.occKey}:${step}`;
          if (!hasFiredSlot(latestKey, firedMap)) {
            markSlotFired(latestKey, firedMap, nowMs);
            mapDirty = true;
            const elapsedMins = Math.max(1, Math.round(elapsed / 60_000));
            toSend.push({
              reminderId: rem.id,
              occKey: occ.occKey,
              stage: step === 0 ? 'due' : 'repeat',
              title: step === 0 ? rem.title : `Nhắc lại: ${rem.title}`,
              body:
                step === 0
                  ? `Đến giờ hẹn (${timeLabel})${noteSuffix}`
                  : `Lúc ${timeLabel} (trễ ${elapsedMins} phút)${noteSuffix}`,
              tag: latestKey,
            });
          }
        } else if (elapsed <= DUE_GRACE_MS) {
          if (elapsed < minElapsedMs) continue;
          if (!hasFiredSlot(dueKey, firedMap)) {
            markSlotFired(dueKey, firedMap, nowMs);
            mapDirty = true;
            toSend.push({
              reminderId: rem.id,
              occKey: occ.occKey,
              stage: 'due',
              title: rem.title,
              body:
                sched.repeat === 'monthly'
                  ? sched.calendarType === 'lunar' && occ.lunarLabel
                    ? `Nhắc định kỳ ngày ${occ.lunarLabel} (${occ.day}/${occ.month} · ${timeLabel})${noteSuffix}`
                    : `Nhắc định kỳ ngày ${occ.day}/${occ.month} (${timeLabel})${noteSuffix}`
                  : `Đến giờ hẹn (${timeLabel})${noteSuffix}`,
              tag: dueKey,
              repeat: sched.repeat === 'monthly' ? 'monthly' : 'weekly',
            });
          }
        }
      } else if (leadMs > 0 && nowMs >= occ.scheduledMs - leadMs + minElapsedMs) {
        if (!hasFiredSlot(preKey, firedMap)) {
          markSlotFired(preKey, firedMap, nowMs);
          mapDirty = true;
          const minsLeft = Math.max(1, Math.round((occ.scheduledMs - nowMs) / 60_000));
          toSend.push({
            reminderId: rem.id,
            occKey: occ.occKey,
            stage: 'pre',
            title: `Sắp đến giờ (${minsLeft}p nữa): ${rem.title}`,
            body:
              sched.calendarType === 'lunar' && occ.lunarLabel
                ? `Ngày ${occ.lunarLabel} lúc ${timeLabel}${noteSuffix}`
                : `Lúc ${timeLabel}${noteSuffix}`,
            tag: preKey,
            repeat: sched.repeat === 'monthly' ? 'monthly' : 'weekly',
          });
        }
      }
    }
  }

  if (mapDirty) {
    writeFiredMap(firedMap);
  }

  return toSend;
}

export async function requestDeviceNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function sendLockScreenNotification(
  title: string,
  body: string,
  tag?: string,
  meta?: { reminderId?: string; occKey?: string; repeat?: 'weekly' | 'monthly' }
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const reminderId = meta?.reminderId || '';
  const occKey = meta?.occKey || '';
  const repeat = meta?.repeat === 'monthly' ? 'monthly' : 'weekly';
  const targetUrl = reminderId
    ? `/?tab=hub&section=reminders&reminderId=${encodeURIComponent(reminderId)}`
    : '/?tab=hub&section=reminders';
  const doneLabel = repeat === 'monthly' ? 'Đã xong tháng này' : 'Đã xong hôm nay';

  const options = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: tag || `rem_${Date.now()}`,
    renotify: false,
    requireInteraction: true,
    vibrate: [200, 100, 200],
    data: {
      url: targetUrl,
      repeat,
      ...(reminderId ? { reminderId } : {}),
      ...(occKey ? { occKey } : {}),
    },
    ...(reminderId && occKey
      ? { actions: [{ action: 'done', title: doneLabel }] }
      : {}),
  } as NotificationOptions;

  if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    try {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1800)),
      ]);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    } catch {
      // Fall through to window.Notification
    }
  }

  try {
    const notif = new Notification(title, options);
    notif.onclick = () => {
      notif.close();
      try {
        window.focus();
      } catch {
        // Ignore
      }
      window.dispatchEvent(
        new CustomEvent('qltc:notif_open_reminders', {
          detail: { reminderId: reminderId || undefined },
        })
      );
    };
    return true;
  } catch {
    return false;
  }
}

function escapeIcsText(text: string): string {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function downloadReminderIcs(reminder: ReminderItem): void {
  const sched = normalizeReminderSchedule(reminder);
  const nowMs = Date.now();
  const upcoming = getReminderOccurrences(sched, nowMs, 0, 8).find(
    (occ) => occ.scheduledMs >= nowMs
  );
  const parts = upcoming
    ? {
        year: upcoming.year,
        month: upcoming.month,
        day: upcoming.day,
        hour: sched.hour24,
        minute: sched.minute,
      }
    : getZonedParts(nowMs, sched.timezone);

  const stamp = `${parts.year}${String(parts.month).padStart(2, '0')}${String(parts.day).padStart(
    2,
    '0'
  )}T${String(sched.hour24).padStart(2, '0')}${String(sched.minute).padStart(2, '0')}00`;

  const endDate = new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day, sched.hour24, sched.minute + 15)
  );
  const endStamp = `${endDate.getUTCFullYear()}${String(endDate.getUTCMonth() + 1).padStart(
    2,
    '0'
  )}${String(endDate.getUTCDate()).padStart(2, '0')}T${String(endDate.getUTCHours()).padStart(
    2,
    '0'
  )}${String(endDate.getUTCMinutes()).padStart(2, '0')}00`;

  const byDay = WEEKDAY_OPTIONS.filter((o) => sched.weekdays.includes(o.value))
    .map((o) => o.ics)
    .join(',');

  const alarms: string[] = [];
  const isLunarMonthly = sched.repeat === 'monthly' && sched.calendarType === 'lunar';
  const summary = escapeIcsText(
    isLunarMonthly && upcoming?.lunarLabel
      ? `${reminder.title} (${upcoming.lunarLabel})`
      : reminder.title
  );

  if (sched.leadMinutes > 0) {
    alarms.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:Sắp đến giờ (${sched.leadMinutes}p nữa): ${summary}`,
      `TRIGGER:-PT${sched.leadMinutes}M`,
      'END:VALARM'
    );
  }

  alarms.push(
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${summary}`,
    'TRIGGER:PT0M',
    'END:VALARM'
  );

  if (sched.repeatAfterMinutes > 0) {
    for (
      let offset = sched.repeatAfterMinutes;
      offset <= MAX_REPEAT_AFTER_MINUTES;
      offset += sched.repeatAfterMinutes
    ) {
      alarms.push(
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:Nhắc lại: ${summary}`,
        `TRIGGER:PT${offset}M`,
        'END:VALARM'
      );
    }
  }

  // Standard .ics RRULE has no native Vietnamese Lunar calendar support — export the exact next solar date
  const rruleLine = isLunarMonthly
    ? ''
    : sched.repeat === 'monthly'
    ? `RRULE:FREQ=MONTHLY;BYMONTHDAY=${sched.monthDay}`
    : byDay
    ? `RRULE:FREQ=WEEKLY;BYDAY=${byDay}`
    : '';

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HuTaiChinh//NhacNho//VI',
    'BEGIN:VEVENT',
    `UID:${reminder.id}@hutaichinh.app`,
    `DTSTART;TZID=${sched.timezone}:${stamp}`,
    `DTEND;TZID=${sched.timezone}:${endStamp}`,
    `SUMMARY:${summary}`,
    reminder.note ? `DESCRIPTION:${escapeIcsText(reminder.note)}` : '',
    rruleLine,
    ...alarms,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');

  const blob = new Blob([lines], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `nhacnho_${reminder.title
    .slice(0, 20)
    .replace(/[^a-zA-Z0-9\u00C0-\u1EF9]+/g, '_')}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
