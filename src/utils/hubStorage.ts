import { HubData } from '../types/hub';

export const HUB_STORAGE_KEY = 'khocanhan_hub_data_v1';
export const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export const DEFAULT_HUB_DATA: HubData = {
  notes: [],
  deadlines: [],
  events: [],
  tracks: [],
  quizzes: [],
  docs: [],
  quickDrops: [],
  notifications: [],
  pinHash: null,
  soundEnabled: true,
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

    // Auto-purge items older than 30 days in trash & notifications older than 7 days
    const pruneTrash = <T extends { deletedAt?: number }>(arr: T[] = []) =>
      arr.filter((item) => !item.deletedAt || now - item.deletedAt < THIRTY_DAYS_MS);

    return {
      notes: pruneTrash(Array.isArray(parsed.notes) ? parsed.notes : []),
      deadlines: pruneTrash(Array.isArray(parsed.deadlines) ? parsed.deadlines : []),
      events: pruneTrash(Array.isArray(parsed.events) ? parsed.events : []),
      tracks: pruneTrash(Array.isArray(parsed.tracks) ? parsed.tracks : []),
      quizzes: pruneTrash(Array.isArray(parsed.quizzes) ? parsed.quizzes : []),
      docs: pruneTrash(Array.isArray(parsed.docs) ? parsed.docs : []),
      quickDrops: Array.isArray(parsed.quickDrops) ? parsed.quickDrops : [],
      notifications: Array.isArray(parsed.notifications)
        ? parsed.notifications.filter(
            (n: any) => !n.createdAt || now - new Date(n.createdAt).getTime() < SEVEN_DAYS_MS
          ).slice(0, 30)
        : [],
      pinHash: typeof parsed.pinHash === 'string' ? parsed.pinHash : null,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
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

export function playIphoneTing(): void {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046.5, ctx.currentTime); // C6
    osc.frequency.exponentialRampToValueAtTime(1318.5, ctx.currentTime + 0.08); // E6
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // Ignore audio errors
  }
}
