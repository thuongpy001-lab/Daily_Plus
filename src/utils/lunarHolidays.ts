export interface HolidayBadge {
  name: string;
  style: 'tet' | 'lunar' | 'solar';
  icon: string;
  tag?: string;
}

// Exact Vietnamese Lunar major festival dates mapped to Gregorian YYYY-MM-DD (2024–2031)
const TET_MUNG_1: Record<number, string> = {
  2024: '2024-02-10',
  2025: '2025-01-29',
  2026: '2026-02-17',
  2027: '2027-02-06',
  2028: '2028-01-26',
  2029: '2029-02-13',
  2030: '2030-02-03',
  2031: '2031-01-23',
};

const HUNG_KINGS: Record<number, string> = {
  2024: '2024-04-18',
  2025: '2025-04-07',
  2026: '2026-04-26',
  2027: '2027-04-16',
  2028: '2028-04-04',
  2029: '2029-04-23',
  2030: '2030-04-12',
  2031: '2031-04-02',
};

const MID_AUTUMN: Record<number, string> = {
  2024: '2024-09-17',
  2025: '2025-10-06',
  2026: '2026-09-25',
  2027: '2027-09-15',
  2028: '2028-10-03',
  2029: '2029-09-22',
  2030: '2030-09-12',
  2031: '2031-10-01',
};

const SOLAR_HOLIDAYS: Record<string, HolidayBadge> = {
  '01-01': { name: 'Tết Dương Lịch', style: 'solar', icon: '🎆' },
  '02-14': { name: 'Lễ Tình Nhân', style: 'solar', icon: '💝' },
  '03-08': { name: 'Quốc Tế Phụ Nữ', style: 'solar', icon: '💐' },
  '04-30': { name: 'Giải Phóng Miền Nam', style: 'solar', icon: '🇻🇳' },
  '05-01': { name: 'Quốc Tế Lao Động', style: 'solar', icon: '⚒️' },
  '06-01': { name: 'Quốc Tế Thiếu Nhi', style: 'solar', icon: '🎈' },
  '09-02': { name: 'Quốc Khánh 2/9', style: 'solar', icon: '🇻🇳' },
  '10-20': { name: 'Phụ Nữ Việt Nam', style: 'solar', icon: '🌷' },
  '11-20': { name: 'Nhà Giáo Việt Nam', style: 'solar', icon: '📚' },
  '12-25': { name: 'Giáng Sinh', style: 'solar', icon: '🎄' },
};

function addDaysToIso(iso: string, offset: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + offset);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function toIsoDate(dt: Date): string {
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function getHolidaysForDate(isoDate: string): HolidayBadge[] {
  const year = Number(isoDate.slice(0, 4));
  const mmdd = isoDate.slice(5);
  const list: HolidayBadge[] = [];

  const tetStart = TET_MUNG_1[year];
  if (tetStart) {
    for (let i = 0; i < 3; i++) {
      if (addDaysToIso(tetStart, i) === isoDate) {
        list.push({
          name: `Tết Nguyên Đán (Mùng ${i + 1})`,
          style: 'tet',
          icon: '🧧',
          tag: `M${i + 1}`,
        });
      }
    }
    if (addDaysToIso(tetStart, -1) === isoDate) {
      list.push({
        name: 'Giao Thừa (30/29 Tết)',
        style: 'tet',
        icon: '🌸',
        tag: 'GT',
      });
    }
  }

  if (HUNG_KINGS[year] === isoDate) {
    list.push({ name: 'Giỗ Tổ Hùng Vương (10/3 ÂL)', style: 'lunar', icon: '🏮' });
  }
  if (MID_AUTUMN[year] === isoDate) {
    list.push({ name: 'Tết Trung Thu (15/8 ÂL)', style: 'lunar', icon: '🌕' });
  }

  if (SOLAR_HOLIDAYS[mmdd]) {
    list.push(SOLAR_HOLIDAYS[mmdd]);
  }

  return list;
}

export function getDayDiffFromToday(targetIso: string, repeatYearly = false): number {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = targetIso.split('-').map(Number);
  if (!y || !m || !d) return 0;

  let target = new Date(y, m - 1, d);
  if (repeatYearly) {
    target = new Date(today.getFullYear(), m - 1, d);
    if (target.getTime() < today.getTime()) {
      target = new Date(today.getFullYear() + 1, m - 1, d);
    }
  }

  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function getUpcomingFestivals(limit = 5): { date: string; name: string; icon: string; daysLeft: number }[] {
  const now = new Date();
  const todayIso = toIsoDate(now);
  const results: { date: string; name: string; icon: string; daysLeft: number }[] = [];

  for (let offset = 0; offset <= 365; offset++) {
    const iso = addDaysToIso(todayIso, offset);
    const holidays = getHolidaysForDate(iso);
    for (const h of holidays) {
      if (h.tag === 'M2' || h.tag === 'M3') continue; // Group Tet into M1
      results.push({
        date: iso,
        name: h.name,
        icon: h.icon,
        daysLeft: offset,
      });
      if (results.length >= limit) return results;
    }
  }
  return results;
}

export function downloadIcsEvent(title: string, isoDate: string, note?: string) {
  const cleanDate = isoDate.replace(/-/g, '');
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//QuanLyTaiChinh//KhoCaNhan//VI',
    'BEGIN:VEVENT',
    `DTSTART;VALUE=DATE:${cleanDate}`,
    `DTEND;VALUE=DATE:${addDaysToIso(isoDate, 1).replace(/-/g, '')}`,
    `SUMMARY:${title.replace(/\n/g, ' ')}`,
    note ? `DESCRIPTION:${note.replace(/\n/g, ' ')}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${title.slice(0, 25).replace(/[^a-zA-Z0-9\u00C0-\u1EF9]+/g, '_')}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
