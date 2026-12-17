import { ReminderItem, ReminderRepeat } from '../types/hub';

export const REPEAT_LABELS: Record<ReminderRepeat, string> = {
  none: 'Không lặp',
  weekly: 'Lặp 1 tuần',
  monthly: 'Lặp 1 tháng',
  yearly: 'Lặp 1 năm',
};

export const LEAD_TIME_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: 'Đúng giờ' },
  { value: 5, label: 'Trước 5 phút' },
  { value: 10, label: 'Trước 10 phút' },
  { value: 15, label: 'Trước 15 phút' },
  { value: 30, label: 'Trước 30 phút' },
  { value: 60, label: 'Trước 1 giờ' },
];

export function formatLocalDateTimeInput(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

export function parseLocalDateTime(dtStr: string): Date {
  const [datePart, timePart = '09:00'] = dtStr.split('T');
  const [y, m, d] = (datePart || '').split('-').map(Number);
  const [hh, mm] = (timePart || '').split(':').map(Number);
  if (!y || !m || !d) return new Date(dtStr);
  return new Date(y, m - 1, d, isNaN(hh) ? 9 : hh, isNaN(mm) ? 0 : mm, 0, 0);
}

export function getScheduledTimestamp(remindAt: string): number {
  return parseLocalDateTime(remindAt).getTime();
}

export function getTriggerTimestamp(remindAt: string, leadMinutes: number): number {
  return getScheduledTimestamp(remindAt) - Math.max(0, leadMinutes) * 60_000;
}

export function advanceRemindAt(remindAt: string, repeat: ReminderRepeat): string {
  if (repeat === 'none') return remindAt;
  const base = parseLocalDateTime(remindAt);
  const origDay = base.getDate();

  if (repeat === 'weekly') {
    base.setDate(base.getDate() + 7);
  } else if (repeat === 'monthly') {
    const targetMonth = base.getMonth() + 1;
    base.setDate(1);
    base.setMonth(targetMonth);
    const maxDay = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    base.setDate(Math.min(origDay, maxDay));
  } else if (repeat === 'yearly') {
    const targetYear = base.getFullYear() + 1;
    const origMonth = base.getMonth();
    base.setDate(1);
    base.setFullYear(targetYear, origMonth);
    const maxDay = new Date(targetYear, origMonth + 1, 0).getDate();
    base.setDate(Math.min(origDay, maxDay));
  }

  return formatLocalDateTimeInput(base);
}

export function formatReminderDisplay(remindAt: string): string {
  const d = parseLocalDateTime(remindAt);
  if (isNaN(d.getTime())) return remindAt;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${min} · ${dd}/${mm}/${yyyy}`;
}

export function formatRelativeCountdown(remindAt: string, nowMs = Date.now()): string {
  const diffMs = getScheduledTimestamp(remindAt) - nowMs;
  if (diffMs < 0) {
    const pastMins = Math.abs(Math.round(diffMs / 60_000));
    if (pastMins < 60) return `Đã qua ${pastMins} phút`;
    const pastHours = Math.floor(pastMins / 60);
    if (pastHours < 24) return `Đã qua ${pastHours} giờ`;
    return `Đã qua ${Math.floor(pastHours / 24)} ngày`;
  }
  const mins = Math.ceil(diffMs / 60_000);
  if (mins <= 1) return 'Sắp đến giờ';
  if (mins < 60) return `Còn ${mins} phút`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours < 24) {
    return remMins > 0 ? `Còn ${hours}g ${remMins}p` : `Còn ${hours} giờ`;
  }
  const days = Math.floor(hours / 24);
  return `Còn ${days} ngày`;
}

export async function requestDeviceNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

export async function sendLockScreenNotification(
  title: string,
  body: string,
  tag?: string
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const options = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: tag || `rem_${Date.now()}`,
    renotify: true,
    requireInteraction: true,
    vibrate: [200, 100, 200],
  } as NotificationOptions;

  try {
    if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1200)),
      ]);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // Fallback to Notification constructor below
  }

  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

function toIcsLocalStamp(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}00`;
}

export function downloadReminderIcs(reminder: ReminderItem): void {
  const start = parseLocalDateTime(reminder.remindAt);
  const end = new Date(start.getTime() + 15 * 60_000);
  const lead = Math.max(0, reminder.leadMinutes || 0);
  const rrule =
    reminder.repeat === 'weekly'
      ? 'RRULE:FREQ=WEEKLY'
      : reminder.repeat === 'monthly'
      ? 'RRULE:FREQ=MONTHLY'
      : reminder.repeat === 'yearly'
      ? 'RRULE:FREQ=YEARLY'
      : '';

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//QuanLyTaiChinh//NhacNho//VI',
    'BEGIN:VEVENT',
    `UID:${reminder.id}@taichinh.local`,
    `DTSTART:${toIcsLocalStamp(start)}`,
    `DTEND:${toIcsLocalStamp(end)}`,
    `SUMMARY:${reminder.title.replace(/\n/g, ' ')}`,
    reminder.note ? `DESCRIPTION:${reminder.note.replace(/\n/g, ' ')}` : '',
    rrule,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${reminder.title.replace(/\n/g, ' ')}`,
    `TRIGGER:-PT${lead}M`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');

  const blob = new Blob([lines], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `nhacnho_${reminder.title.slice(0, 20).replace(/[^a-zA-Z0-9\u00C0-\u1EF9]+/g, '_')}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
