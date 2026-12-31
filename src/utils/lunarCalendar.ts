/**
 * Vietnamese Lunar Calendar converter based on the classic Hồ Ngọc Đức astronomical algorithm
 * (default timezone offset = +7 for Vietnam standard time).
 */

export interface LunarDate {
  day: number; // 1..30
  month: number; // 1..12
  year: number;
  isLeap: boolean;
}

export interface SolarDate {
  day: number; // 1..31
  month: number; // 1..12
  year: number;
}

export interface LunarMonthlyOccurrence {
  solar: SolarDate;
  lunar: LunarDate;
  daysInLunarMonth: number;
}

const PI = Math.PI;
const DEFAULT_VN_TZ = 7;

function intDiv(x: number): number {
  return Math.floor(x);
}

/** Compute Julian Day Number from Gregorian date. */
function jdFromDate(dd: number, mm: number, yy: number): number {
  const a = intDiv((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd =
    dd +
    intDiv((153 * m + 2) / 5) +
    365 * y +
    intDiv(y / 4) -
    intDiv(y / 100) +
    intDiv(y / 400) -
    32045;
  if (jd < 2299161) {
    jd = dd + intDiv((153 * m + 2) / 5) + 365 * y + intDiv(y / 4) - 32083;
  }
  return jd;
}

/** Convert Julian Day Number back to Gregorian date. */
function jdToDate(jd: number): SolarDate {
  let a: number;
  let b: number;
  let c: number;
  if (jd > 2299160) {
    a = jd + 32044;
    b = intDiv((4 * a + 3) / 146097);
    c = a - intDiv((b * 146097) / 4);
  } else {
    b = 0;
    c = jd + 32082;
  }
  const d = intDiv((4 * c + 3) / 1461);
  const e = c - intDiv((1461 * d) / 4);
  const m = intDiv((5 * e + 2) / 153);
  const day = e - intDiv((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * intDiv(m / 10);
  const year = b * 100 + d - 4800 + intDiv(m / 10);
  return { day, month, year };
}

/** Compute the day of the k-th new moon since Jan 1, 1900 in local timezone. */
function getNewMoonDay(k: number, timeZone: number): number {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = PI / 180;
  let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 -= 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 -= 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 += 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
  C1 -= 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
  C1 -= 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 += 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  const deltat =
    T < -11
      ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
      : -0.000278 + 0.000265 * T + 0.000262 * T2;
  const JdNew = Jd1 + C1 - deltat;
  return intDiv(JdNew + 0.5 + timeZone / 24);
}

/** Compute the sun longitude sector (0..11) at midnight local time for a given Julian Day Number. */
function getSunLongitude(jdn: number, timeZone: number): number {
  const T = (jdn - 2451545.5 - timeZone / 24) / 36525;
  const T2 = T * T;
  const dr = PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) * dr;
  L -= PI * 2 * intDiv(L / (PI * 2));
  return intDiv((L / PI) * 6);
}

/** Find the start JDN of the 11th lunar month containing the winter solstice in year yy. */
function getLunarMonth11(yy: number, timeZone: number): number {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = intDiv(off / 29.530588853);
  let nm = getNewMoonDay(k, timeZone);
  const sunLong = getSunLongitude(nm, timeZone);
  if (sunLong >= 9) {
    nm = getNewMoonDay(k - 1, timeZone);
  }
  return nm;
}

/** Find the index of the leap month starting after month 11 of a lunar year. */
function getLeapMonthOffset(a11: number, timeZone: number): number {
  const k = intDiv((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0;
  let i = 1;
  let arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  do {
    last = arc;
    i += 1;
    arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  } while (arc !== last && i < 14);
  return i - 1;
}

/** Convert a Gregorian date to Vietnamese Lunar date (timezone default GMT+7). */
export function solarToLunar(
  yy: number,
  mm: number,
  dd: number,
  timeZone = DEFAULT_VN_TZ
): LunarDate {
  const dayNumber = jdFromDate(dd, mm, yy);
  const k = intDiv((dayNumber - 2415021.076998695) / 29.530588853);
  let monthStart = getNewMoonDay(k + 1, timeZone);
  if (monthStart > dayNumber) {
    monthStart = getNewMoonDay(k, timeZone);
  }
  let a11 = getLunarMonth11(yy, timeZone);
  let b11 = a11;
  let lunarYear: number;
  if (a11 >= monthStart) {
    lunarYear = yy;
    a11 = getLunarMonth11(yy - 1, timeZone);
  } else {
    lunarYear = yy + 1;
    b11 = getLunarMonth11(yy + 1, timeZone);
  }
  const lunarDay = dayNumber - monthStart + 1;
  const diff = intDiv((monthStart - a11) / 29);
  let isLeap = false;
  let lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const leapMonthDiff = getLeapMonthOffset(a11, timeZone);
    if (diff >= leapMonthDiff) {
      lunarMonth = diff + 10;
      if (diff === leapMonthDiff) {
        isLeap = true;
      }
    }
  }
  if (lunarMonth > 12) {
    lunarMonth -= 12;
  }
  if (lunarMonth >= 11 && diff < 4) {
    lunarYear -= 1;
  }
  return { day: lunarDay, month: lunarMonth, year: lunarYear, isLeap };
}

/** Convert a Vietnamese Lunar date to Gregorian date (timezone default GMT+7). */
export function lunarToSolar(
  lunarYear: number,
  lunarMonth: number,
  lunarDay: number,
  isLeap = false,
  timeZone = DEFAULT_VN_TZ
): SolarDate | null {
  let a11: number;
  let b11: number;
  if (lunarMonth < 11) {
    a11 = getLunarMonth11(lunarYear - 1, timeZone);
    b11 = getLunarMonth11(lunarYear, timeZone);
  } else {
    a11 = getLunarMonth11(lunarYear, timeZone);
    b11 = getLunarMonth11(lunarYear + 1, timeZone);
  }
  const k = intDiv(0.5 + (a11 - 2415021.076998695) / 29.530588853);
  let off = lunarMonth - 11;
  if (off < 0) off += 12;
  if (b11 - a11 > 365) {
    const leapOff = getLeapMonthOffset(a11, timeZone);
    let leapMonth = leapOff - 2;
    if (leapMonth < 0) leapMonth += 12;
    if (isLeap && lunarMonth !== leapMonth) {
      return null;
    }
    if (isLeap || off >= leapOff) {
      off += 1;
    }
  } else if (isLeap) {
    return null;
  }
  const monthStart = getNewMoonDay(k + off, timeZone);
  return jdToDate(monthStart + lunarDay - 1);
}

/** Find the length (29 or 30 days) of the lunar month containing the given Gregorian date. */
export function getLunarMonthLengthForSolar(
  solarYear: number,
  solarMonth: number,
  solarDay: number,
  timeZone = DEFAULT_VN_TZ
): number {
  const dayNumber = jdFromDate(solarDay, solarMonth, solarYear);
  const k = intDiv((dayNumber - 2415021.076998695) / 29.530588853);
  let startIdx = k + 1;
  let monthStart = getNewMoonDay(startIdx, timeZone);
  if (monthStart > dayNumber) {
    startIdx = k;
    monthStart = getNewMoonDay(startIdx, timeZone);
  }
  const nextMonthStart = getNewMoonDay(startIdx + 1, timeZone);
  return nextMonthStart - monthStart;
}

/** Build a unique key for a lunar month (including leap month indicator). */
export function formatLunarMonthKey(lunar: Pick<LunarDate, 'year' | 'month' | 'isLeap'>): string {
  return `L${lunar.year}-${String(lunar.month).padStart(2, '0')}${lunar.isLeap ? 'N' : ''}`;
}

/**
 * Return the occurrence dates for a lunar monthly target day around a reference Gregorian date.
 * Includes offsets from previous month through next months (handles 29/30-day & leap months cleanly).
 */
export function getLunarMonthlyOccurrenceDates(
  refYear: number,
  refMonth: number,
  refDay: number,
  targetLunarDay: number,
  monthsBack = 1,
  monthsForward = 2,
  timeZone = DEFAULT_VN_TZ
): LunarMonthlyOccurrence[] {
  const safeTarget = Math.min(30, Math.max(1, Math.floor(targetLunarDay) || 1));
  const refJd = jdFromDate(refDay, refMonth, refYear);
  const k = intDiv((refJd - 2415021.076998695) / 29.530588853);
  let currentIdx = k + 1;
  let currentStart = getNewMoonDay(currentIdx, timeZone);
  if (currentStart > refJd) {
    currentIdx = k;
    currentStart = getNewMoonDay(currentIdx, timeZone);
  }

  const out: LunarMonthlyOccurrence[] = [];
  for (let offset = -monthsBack; offset <= monthsForward; offset += 1) {
    const startJd = getNewMoonDay(currentIdx + offset, timeZone);
    const nextStartJd = getNewMoonDay(currentIdx + offset + 1, timeZone);
    const daysInLunarMonth = nextStartJd - startJd;
    const effectiveDay = Math.min(safeTarget, daysInLunarMonth);
    const startSolar = jdToDate(startJd);
    const lunarInfo = solarToLunar(startSolar.year, startSolar.month, startSolar.day, timeZone);
    const solar = jdToDate(startJd + effectiveDay - 1);
    out.push({
      solar,
      lunar: {
        day: effectiveDay,
        month: lunarInfo.month,
        year: lunarInfo.year,
        isLeap: lunarInfo.isLeap,
      },
      daysInLunarMonth,
    });
  }
  return out;
}

export function isSameLunarMonth(a: LunarDate, b: LunarDate): boolean {
  return a.year === b.year && a.month === b.month && a.isLeap === b.isLeap;
}
