import {
  DEFAULT_LOGIN_BG_URL,
  STORAGE_KEYS,
  TET_BANNER_URL,
  TET_CHIBI_BANNER_URL,
  TET_CHIBI_EMBLEM_URL,
  TET_CHIBI_LOGIN_BG_URL,
  TET_EMBLEM_URL,
  TET_LOGIN_BG_URL,
} from '../constants';
import { safeGetLocalStorage, safeSetLocalStorage } from './imageUtils';
import { solarToLunar } from './lunarCalendar';

export type AppTheme = 'tet-chibi' | 'tet2027' | 'classic';

export const DEFAULT_APP_THEME: AppTheme = 'tet-chibi';

export const isTetTheme = (theme: AppTheme): boolean =>
  theme === 'tet-chibi' || theme === 'tet2027';

export function getThemeAssets(theme: AppTheme) {
  if (theme === 'tet-chibi') {
    return {
      bannerUrl: TET_CHIBI_BANNER_URL,
      loginBgUrl: TET_CHIBI_LOGIN_BG_URL,
      emblemUrl: TET_CHIBI_EMBLEM_URL,
      emblemCropClass: 'object-cover',
    };
  }
  if (theme === 'tet2027') {
    return {
      bannerUrl: TET_BANNER_URL,
      loginBgUrl: TET_LOGIN_BG_URL,
      emblemUrl: TET_EMBLEM_URL,
      emblemCropClass: 'object-cover scale-[1.24]',
    };
  }
  return {
    bannerUrl: TET_BANNER_URL,
    loginBgUrl: DEFAULT_LOGIN_BG_URL,
    emblemUrl: TET_EMBLEM_URL,
    emblemCropClass: 'object-cover',
  };
}

// Mùng 1 Tết Đinh Mùi 2027 (verified via Hồ Ngọc Đức GMT+7 algorithm)
const TET_2027_SOLAR = { year: 2027, month: 2, day: 6 };

export function loadAppTheme(): AppTheme {
  const raw = safeGetLocalStorage(STORAGE_KEYS.APP_THEME);
  if (raw === 'tet-chibi' || raw === 'tet2027' || raw === 'classic') return raw;
  return DEFAULT_APP_THEME;
}

export function saveAppTheme(theme: AppTheme): void {
  safeSetLocalStorage(STORAGE_KEYS.APP_THEME, theme);
}

export function applyAppTheme(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute(
      'content',
      theme === 'tet-chibi' ? '#B91C22' : theme === 'tet2027' ? '#7B1117' : '#E85627'
    );
  }
}

export function loadTetPetalsEnabled(): boolean {
  const raw = safeGetLocalStorage(STORAGE_KEYS.TET_PETALS);
  if (raw === '0' || raw === 'false') return false;
  return true;
}

export function saveTetPetalsEnabled(enabled: boolean): void {
  safeSetLocalStorage(STORAGE_KEYS.TET_PETALS, enabled ? '1' : '0');
}

export function loadTetBannerDismissed(): boolean {
  const raw = safeGetLocalStorage(STORAGE_KEYS.TET_BANNER_DISMISSED);
  return raw === '1';
}

export function saveTetBannerDismissed(dismissed: boolean): void {
  safeSetLocalStorage(STORAGE_KEYS.TET_BANNER_DISMISSED, dismissed ? '1' : '0');
}

export interface TetCountdownInfo {
  lunarDay: number;
  lunarMonth: number;
  lunarYear: number;
  lunarIsLeap: boolean;
  lunarLabel: string;
  daysUntilTet: number;
  phase: 'countdown' | 'eve' | 'tet_days' | 'post_tet';
  headline: string;
  subtitle: string;
}

function getVietnamTodayParts(now: Date): { year: number; month: number; day: number } {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = fmt.formatToParts(now);
  const get = (t: string, fb: number) => {
    const v = parts.find((p) => p.type === t)?.value;
    const n = v ? parseInt(v, 10) : NaN;
    return Number.isFinite(n) ? n : fb;
  };
  return {
    year: get('year', now.getFullYear()),
    month: get('month', now.getMonth() + 1),
    day: get('day', now.getDate()),
  };
}

export function getTet2027Countdown(now: Date = new Date()): TetCountdownInfo {
  const today = getVietnamTodayParts(now);
  const lunar = solarToLunar(today.year, today.month, today.day);
  const todayUtc = Date.UTC(today.year, today.month - 1, today.day);
  const tetUtc = Date.UTC(TET_2027_SOLAR.year, TET_2027_SOLAR.month - 1, TET_2027_SOLAR.day);
  const daysUntilTet = Math.round((tetUtc - todayUtc) / 86_400_000);

  const lunarLabel = `${String(lunar.day).padStart(2, '0')}/${String(lunar.month).padStart(2, '0')}${
    lunar.isLeap ? ' nhuận' : ''
  } ÂL`;

  if (daysUntilTet > 1) {
    return {
      lunarDay: lunar.day,
      lunarMonth: lunar.month,
      lunarYear: lunar.year,
      lunarIsLeap: lunar.isLeap,
      lunarLabel,
      daysUntilTet,
      phase: 'countdown',
      headline: 'Xuân Đinh Mùi 2027',
      subtitle: 'An khang thịnh vượng · Vạn sự như ý',
    };
  }

  if (daysUntilTet === 1) {
    return {
      lunarDay: lunar.day,
      lunarMonth: lunar.month,
      lunarYear: lunar.year,
      lunarIsLeap: lunar.isLeap,
      lunarLabel,
      daysUntilTet,
      phase: 'eve',
      headline: 'Đón Giao Thừa Đinh Mùi',
      subtitle: 'Ngày mai Mùng 1 Tết · Sum vầy đầm ấm',
    };
  }

  if (daysUntilTet <= 0 && daysUntilTet >= -9) {
    const mungDay = 1 - daysUntilTet;
    return {
      lunarDay: lunar.day,
      lunarMonth: lunar.month,
      lunarYear: lunar.year,
      lunarIsLeap: lunar.isLeap,
      lunarLabel,
      daysUntilTet: 0,
      phase: 'tet_days',
      headline: `Mùng ${mungDay} Tết Đinh Mùi`,
      subtitle: 'Chúc mừng năm mới · Tài lộc dồi dào',
    };
  }

  return {
    lunarDay: lunar.day,
    lunarMonth: lunar.month,
    lunarYear: lunar.year,
    lunarIsLeap: lunar.isLeap,
    lunarLabel,
    daysUntilTet: 0,
    phase: 'post_tet',
    headline: 'Năm Mới Đinh Mùi 2027',
    subtitle: 'Quản lý tài chính vững vàng suốt cả năm',
  };
}
