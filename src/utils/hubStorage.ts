import { HubData } from '../types/hub';

export const HUB_STORAGE_KEY = 'khocanhan_hub_data_v1';
export const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export const DEFAULT_HUB_DATA: HubData = {
  notes: [],
  deadlines: [],
  events: [],
  reminders: [],
  quizzes: [],
  docs: [],
  pinHash: null,
  brand: {
    name: 'Quản Lý Tài Chính',
    avatarType: 'emoji',
    avatarValue: '',
  },
};

export function loadHubData(): HubData {
  try {
    const raw = localStorage.getItem(HUB_STORAGE_KEY);
    if (!raw) return DEFAULT_HUB_DATA;
    const parsed = JSON.parse(raw);
    const now = Date.now();

    // Auto-purge items older than 30 days in trash
    const pruneTrash = <T extends { deletedAt?: number }>(arr: T[] = []) =>
      arr.filter((item) => !item.deletedAt || now - item.deletedAt < THIRTY_DAYS_MS);

    return {
      notes: pruneTrash(Array.isArray(parsed.notes) ? parsed.notes : []),
      deadlines: pruneTrash(Array.isArray(parsed.deadlines) ? parsed.deadlines : []),
      events: pruneTrash(Array.isArray(parsed.events) ? parsed.events : []),
      reminders: pruneTrash(Array.isArray(parsed.reminders) ? parsed.reminders : []),
      quizzes: pruneTrash(Array.isArray(parsed.quizzes) ? parsed.quizzes : []),
      docs: pruneTrash(Array.isArray(parsed.docs) ? parsed.docs : []),
      pinHash: typeof parsed.pinHash === 'string' ? parsed.pinHash : null,
      brand: parsed.brand?.name
        ? parsed.brand
        : DEFAULT_HUB_DATA.brand,
    };
  } catch {
    return DEFAULT_HUB_DATA;
  }
}

export function saveHubData(data: HubData): void {
  try {
    localStorage.setItem(HUB_STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.error('Error saving hub data', e);
  }
}
