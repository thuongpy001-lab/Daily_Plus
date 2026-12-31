import { ReminderItem } from '../types/hub';
import { normalizeReminderSchedule, requestDeviceNotificationPermission } from './reminders';

export type BackgroundPushStatus =
  | 'loading'
  | 'active'
  | 'ready'
  | 'unconfigured'
  | 'denied'
  | 'ios_browser'
  | 'unsupported';

export interface PushServerConfig {
  configured: boolean;
  publicKey: string | null;
}

export interface PushStatusSnapshot {
  status: BackgroundPushStatus;
  configured: boolean;
  publicKey: string | null;
}

let cachedConfig: PushServerConfig | null = null;
let cachedSnapshot: PushStatusSnapshot = {
  status: 'loading',
  configured: false,
  publicKey: null,
};
let lastSyncedKey = '';
const pendingResetDoneIds = new Set<string>();
const listeners = new Set<(snapshot: PushStatusSnapshot) => void>();

export function markReminderResetDone(reminderId: string): void {
  if (reminderId) {
    pendingResetDoneIds.add(reminderId);
    lastSyncedKey = '';
  }
}

function emitSnapshot(next: PushStatusSnapshot): void {
  const changed =
    cachedSnapshot.status !== next.status ||
    cachedSnapshot.configured !== next.configured ||
    cachedSnapshot.publicKey !== next.publicKey;
  cachedSnapshot = next;
  if (changed) {
    for (const cb of Array.from(listeners)) {
      cb(next);
    }
  }
}

export function getPushStatusSnapshot(): PushStatusSnapshot {
  return cachedSnapshot;
}

export function isBackgroundPushActive(): boolean {
  return cachedSnapshot.status === 'active';
}

export function subscribePushStatus(cb: (snapshot: PushStatusSnapshot) => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPad|iPhone|iPod/i.test(ua)) return true;
  return navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1;
}

function isStandaloneDisplayMode(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
  return Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
}

export function isWebPushSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.protocol.startsWith('http') &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function arrayBuffersEqual(a: ArrayBuffer | null, b: Uint8Array): boolean {
  if (!a || a.byteLength !== b.byteLength) return false;
  const viewA = new Uint8Array(a);
  for (let i = 0; i < viewA.length; i += 1) {
    if (viewA[i] !== b[i]) return false;
  }
  return true;
}

async function getReadyServiceWorker(timeoutMs = 2500): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), timeoutMs)),
    ]);
    return reg;
  } catch {
    return null;
  }
}

export async function getActivePushSubscription(): Promise<PushSubscription | null> {
  if (!isWebPushSupported()) return null;
  const reg = await getReadyServiceWorker();
  if (!reg || !reg.pushManager) return null;
  try {
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function fetchPushServerConfig(force = false): Promise<PushServerConfig> {
  if (cachedConfig && !force) return cachedConfig;
  if (typeof window === 'undefined' || !window.location.protocol.startsWith('http')) {
    cachedConfig = { configured: false, publicKey: null };
    return cachedConfig;
  }

  try {
    const res = await fetch('/api/push/config', {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) {
      return { configured: false, publicKey: null };
    }
    const data = (await res.json()) as Partial<PushServerConfig>;
    const configured = Boolean(data.configured && typeof data.publicKey === 'string' && data.publicKey);
    cachedConfig = {
      configured,
      publicKey: configured && data.publicKey ? data.publicKey : null,
    };
    return cachedConfig;
  } catch {
    return { configured: false, publicKey: null };
  }
}

export async function refreshPushStatus(forceConfig = false): Promise<PushStatusSnapshot> {
  if (!isWebPushSupported()) {
    const snap: PushStatusSnapshot = {
      status: isIosDevice() && !isStandaloneDisplayMode() ? 'ios_browser' : 'unsupported',
      configured: false,
      publicKey: null,
    };
    emitSnapshot(snap);
    return snap;
  }

  if (Notification.permission === 'denied') {
    const snap: PushStatusSnapshot = { status: 'denied', configured: false, publicKey: null };
    emitSnapshot(snap);
    return snap;
  }

  const config = await fetchPushServerConfig(forceConfig);
  if (!config.configured || !config.publicKey) {
    const snap: PushStatusSnapshot = {
      status: 'unconfigured',
      configured: false,
      publicKey: null,
    };
    emitSnapshot(snap);
    return snap;
  }

  const sub = await getActivePushSubscription();
  const isActive = Boolean(sub && Notification.permission === 'granted');
  const snap: PushStatusSnapshot = {
    status: isActive ? 'active' : 'ready',
    configured: true,
    publicKey: config.publicKey,
  };
  emitSnapshot(snap);
  return snap;
}

function buildSyncPayload(reminders: ReminderItem[]) {
  return reminders
    .filter((r) => !r.deletedAt && r.enabled)
    .map((r) => {
      const sched = normalizeReminderSchedule(r);
      const isMonthly = sched.repeat === 'monthly';
      return {
        id: r.id,
        title: r.title.trim().slice(0, 160),
        ...(r.note ? { note: r.note.trim().slice(0, 300) } : {}),
        repeat: isMonthly ? ('monthly' as const) : ('weekly' as const),
        ...(isMonthly
          ? { monthDay: sched.monthDay, calendarType: sched.calendarType }
          : {}),
        remindAt: sched.timeStr,
        timezone: sched.timezone,
        weekdays: isMonthly ? [0] : sched.weekdays,
        leadMinutes: sched.leadMinutes,
        repeatAfterMinutes: isMonthly ? 0 : sched.repeatAfterMinutes,
        ...(r.lastNotifiedFor ? { lastNotifiedFor: r.lastNotifiedFor.slice(0, 40) } : {}),
      };
    })
    .filter((r) => r.title.length > 0 && (r.repeat === 'monthly' || r.weekdays.length > 0))
    .slice(0, 50);
}

export async function syncRemindersToPushServer(
  reminders: ReminderItem[],
  options?: { force?: boolean; subscription?: PushSubscription | null; resetDoneIds?: string[] }
): Promise<boolean> {
  if (!isWebPushSupported() || Notification.permission !== 'granted') return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;

  const config = await fetchPushServerConfig(false);
  if (!config.configured || !config.publicKey) return false;

  const sub =
    options?.subscription !== undefined ? options.subscription : await getActivePushSubscription();
  if (!sub) return false;

  const payload = buildSyncPayload(reminders);
  const resetIdsSet = new Set<string>([...pendingResetDoneIds, ...(options?.resetDoneIds || [])]);
  const resetDoneIds = Array.from(resetIdsSet).slice(0, 50);
  const subJson = sub.toJSON();
  const syncKey = JSON.stringify({ endpoint: subJson.endpoint, payload, resetDoneIds });
  if (!options?.force && resetDoneIds.length === 0 && syncKey === lastSyncedKey) {
    return true;
  }

  try {
    const res = await fetch('/api/push/sync', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        subscription: subJson,
        reminders: payload,
        ...(resetDoneIds.length > 0 ? { resetDoneIds } : {}),
      }),
    });
    if (!res.ok) return false;
    for (const id of resetDoneIds) {
      pendingResetDoneIds.delete(id);
    }
    lastSyncedKey = JSON.stringify({ endpoint: subJson.endpoint, payload, resetDoneIds: [] });
    if (cachedSnapshot.status !== 'active') {
      emitSnapshot({ status: 'active', configured: true, publicKey: config.publicKey });
    }
    return true;
  } catch {
    return false;
  }
}

export async function enableBackgroundPush(
  reminders: ReminderItem[]
): Promise<{ ok: boolean; message: string }> {
  if (!isWebPushSupported()) {
    if (isIosDevice() && !isStandaloneDisplayMode()) {
      return {
        ok: false,
        message: 'Trên iPhone, hãy mở ứng dụng từ biểu tượng đã thêm ra Màn hình chính.',
      };
    }
    return {
      ok: false,
      message: 'Trình duyệt này chưa hỗ trợ thông báo đẩy nền.',
    };
  }

  const perm = await requestDeviceNotificationPermission();
  if (perm !== 'granted') {
    await refreshPushStatus(false);
    return {
      ok: false,
      message:
        perm === 'denied'
          ? 'Quyền thông báo đang bị chặn. Hãy bật lại trong Cài đặt.'
          : 'Bạn chưa cấp quyền thông báo cho ứng dụng.',
    };
  }

  const config = await fetchPushServerConfig(true);
  if (!config.configured || !config.publicKey) {
    await refreshPushStatus(false);
    return {
      ok: false,
      message: 'Máy chủ đẩy nền chưa được cấu hình biến môi trường trên Vercel.',
    };
  }

  const reg = await getReadyServiceWorker(5000);
  if (!reg || !reg.pushManager) {
    return {
      ok: false,
      message: 'Service Worker chưa sẵn sàng. Hãy tải lại trang rồi thử lại.',
    };
  }

  try {
    const appServerKey = urlBase64ToUint8Array(config.publicKey);
    let sub = await reg.pushManager.getSubscription();
    if (sub && sub.options?.applicationServerKey) {
      if (!arrayBuffersEqual(sub.options.applicationServerKey, appServerKey)) {
        await sub.unsubscribe().catch(() => undefined);
        sub = null;
      }
    }

    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey,
      });
    }

    lastSyncedKey = '';
    const synced = await syncRemindersToPushServer(reminders, { force: true, subscription: sub });
    if (!synced) {
      return {
        ok: false,
        message: 'Đã đăng ký máy nhưng chưa đồng bộ được lịch lên máy chủ đẩy. Hãy thử lại.',
      };
    }

    emitSnapshot({ status: 'active', configured: true, publicKey: config.publicKey });
    return {
      ok: true,
      message: 'Đã bật thông báo nền! Nhắc nhở sẽ báo kể cả khi tắt màn hình.',
    };
  } catch {
    return {
      ok: false,
      message: 'Không thể bật thông báo nền trên thiết bị này. Hãy thử tải lại ứng dụng.',
    };
  }
}

export async function disableBackgroundPush(): Promise<{ ok: boolean; message: string }> {
  const sub = await getActivePushSubscription();
  if (sub) {
    try {
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });
    } catch {
      // Best-effort server cleanup
    }
    try {
      await sub.unsubscribe();
    } catch {
      // Ignore
    }
  }

  lastSyncedKey = '';
  const snap = await refreshPushStatus(false);
  return {
    ok: true,
    message:
      snap.status === 'ready'
        ? 'Đã tắt thông báo đẩy nền trên thiết bị này.'
        : 'Đã cập nhật trạng thái thông báo.',
  };
}

export async function sendTestBackgroundPush(): Promise<{ ok: boolean; message: string }> {
  const sub = await getActivePushSubscription();
  if (!sub) {
    return { ok: false, message: 'Hãy bật thông báo nền trước khi thử.' };
  }

  try {
    const res = await fetch('/api/push/test', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ subscription: sub.toJSON() }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (res.status === 410 || res.status === 404) {
      lastSyncedKey = '';
      await refreshPushStatus(false);
      return {
        ok: false,
        message: data.error || 'Đăng ký đã hết hạn, hãy bật lại thông báo nền.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        message: data.error || 'Không gửi được thông báo thử nghiệm.',
      };
    }
    return {
      ok: true,
      message: 'Đã gửi 1 thông báo đẩy nền qua máy chủ. Bạn sẽ nhận được sau vài giây.',
    };
  } catch {
    return { ok: false, message: 'Lỗi kết nối khi gửi thông báo thử nghiệm.' };
  }
}
