/**
 * Vietnamese Lunar Calendar converter based on the classic Hồ Ngọc Đức astronomical algorithm
 * (standalone copy for Vercel Serverless Functions; default timezone offset = +7 for Vietnam).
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
