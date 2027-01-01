import {
  clampMonthDay,
  encodeMonthlyRemindAt,
  normalizeTimeHHMM,
  parseMonthlyRemindAt,
} from './monthlyReminders';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  Unsubscribe,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  isQuotaExceededError,
  OperationType,
} from '../firebase';
import {
  AllocationRecord,
  AppSettings,
  BudgetSession,
  DebtFund,
  FundAllocationResult,
  FundRule,
} from '../types';
import {
  BrandProfile,
  CalendarEventItem,
  DeadlineItem,
  DocItem,
  NoteColor,
  NoteItem,
  ReminderItem,
  ReminderRepeat,
} from '../types/hub';
import { DEFAULT_SETTINGS } from '../constants';
import { MAX_REPEAT_AFTER_MINUTES, normalizeWeekdays } from './reminders';

const MAX_NUM = 1_000_000_000_000;
const VALID_COLORS: NoteColor[] = ['default', 'red', 'amber', 'sky'];
const VALID_REPEATS: ReminderRepeat[] = ['none', 'weekly', 'monthly', 'yearly'];
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const HTTP_URL_RE = /^https?:\/\/.*$/;

export function sanitizeId(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned.length > 0 ? cleaned : `id_${Date.now()}`;
}

function clampNum(value: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function clampStr(value: unknown, maxLen: number, fallback = ''): string {
  const s = typeof value === 'string' ? value : value == null ? '' : String(value);
  return s.length > 0 ? s.slice(0, maxLen) : fallback;
}

function clampNonEmptyStr(value: unknown, maxLen: number, fallback: string): string {
  const s = clampStr(value, maxLen).trim();
  return s.length > 0 ? s.slice(0, maxLen) : fallback.slice(0, maxLen);
}

function clampEmoji(value: unknown): string {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s) return '';
  return Array.from(s).slice(0, 4).join('').slice(0, 8);
}

function sanitizeIsoDate(value: unknown): string {
  const s = typeof value === 'string' ? value.trim().slice(0, 10) : '';
  if (ISO_DATE_RE.test(s)) return s;
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function sanitizeOptionalEmail(value: unknown): string {
  const s = typeof value === 'string' ? value.trim() : '';
  if (s.length <= 160 && EMAIL_RE.test(s)) return s;
  return '';
}

function sanitizeOptionalPhotoUrl(value: unknown): string {
  const s = typeof value === 'string' ? value.trim() : '';
  if (s.length <= 1024 && HTTP_URL_RE.test(s)) return s;
  return '';
}

function deepClean<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : 0) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => deepClean(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = deepClean(v);
      }
    }
    return out as T;
  }
  return value;
}

export interface CloudUserProfile {
  displayName: string;
  email: string;
  photoUrl: string;
  brand: BrandProfile;
  pinHash: string | null;
  settings: AppSettings;
}

export interface UserProfileMutablePayload {
  displayName: string;
  email: string;
  photoUrl: string;
  brandName: string;
  brandEmoji: string;
  brandAvatarMode: 'logo' | 'emoji';
  pinHash: string;
  houseRent: number;
  houseRentStorage: string;
  funds: FundRule[];
}

export function serializeUserProfile(profile: CloudUserProfile): UserProfileMutablePayload {
  const mode: 'logo' | 'emoji' =
    profile.brand.avatarType === 'emoji' && clampEmoji(profile.brand.avatarValue)
      ? 'emoji'
      : 'logo';

  const funds = (Array.isArray(profile.settings.funds) ? profile.settings.funds : DEFAULT_SETTINGS.funds)
    .slice(0, 20)
    .map((f) =>
      deepClean({
        id: clampNonEmptyStr(f.id, 64, 'fund'),
        name: clampNonEmptyStr(f.name, 120, 'Quỹ'),
        percentage: clampNum(f.percentage, 0, 100, 0),
        description: clampStr(f.description, 300),
        iconName: clampStr(f.iconName, 64, 'Wallet'),
        colorClass: clampStr(f.colorClass, 40, 'amber'),
        isQuickTransferTarget: Boolean(f.isQuickTransferTarget),
        storageLocation: clampStr(f.storageLocation, 80, ''),
      })
    );

  return {
    displayName: clampNonEmptyStr(profile.displayName, 80, 'Người dùng'),
    email: sanitizeOptionalEmail(profile.email),
    photoUrl: sanitizeOptionalPhotoUrl(profile.photoUrl),
    brandName: clampNonEmptyStr(profile.brand.name, 80, 'Hũ Tài Chính'),
    brandEmoji: clampEmoji(profile.brand.avatarValue),
    brandAvatarMode: mode,
    pinHash: clampStr(profile.pinHash ?? '', 16),
    houseRent: clampNum(profile.settings.houseRent, 0, MAX_NUM, DEFAULT_SETTINGS.houseRent),
    houseRentStorage: clampStr(profile.settings.houseRentStorage, 80, 'SHB'),
    funds,
  };
}

export function deserializeUserProfile(data: Record<string, unknown>): CloudUserProfile {
  const avatarMode = data.brandAvatarMode === 'emoji' ? 'emoji' : 'logo';
  const avatarValue = clampEmoji(data.brandEmoji);
  const rawFunds = Array.isArray(data.funds) ? data.funds : DEFAULT_SETTINGS.funds;
  const funds: FundRule[] =
    rawFunds.length > 0
      ? rawFunds.map((raw) => {
          const f = (raw || {}) as Record<string, unknown>;
          return {
            id: clampNonEmptyStr(f.id, 64, 'fund'),
            name: clampNonEmptyStr(f.name, 120, 'Quỹ'),
            percentage: clampNum(f.percentage, 0, 100, 0),
            description: clampStr(f.description, 300),
            iconName: clampStr(f.iconName, 64, 'Wallet'),
            colorClass: clampStr(f.colorClass, 40, 'amber'),
            isQuickTransferTarget: Boolean(f.isQuickTransferTarget),
            storageLocation: clampStr(f.storageLocation, 80, ''),
          };
        })
      : DEFAULT_SETTINGS.funds;

  const pinStr = typeof data.pinHash === 'string' && data.pinHash.length > 0 ? data.pinHash : null;

  return {
    displayName: clampNonEmptyStr(data.displayName, 80, 'Người dùng'),
    email: sanitizeOptionalEmail(data.email),
    photoUrl: sanitizeOptionalPhotoUrl(data.photoUrl),
    brand: {
      name: clampNonEmptyStr(data.brandName, 80, 'Hũ Tài Chính'),
      avatarType: avatarMode === 'emoji' && avatarValue ? 'emoji' : 'logo',
      avatarValue,
    },
    pinHash: pinStr,
    settings: {
      houseRent: clampNum(data.houseRent, 0, MAX_NUM, DEFAULT_SETTINGS.houseRent),
      houseRentStorage: clampStr(data.houseRentStorage, 80, 'SHB'),
      funds,
    },
  };
}

export interface CollectionCodec<T extends { id: string }> {
  name: string;
  serialize: (item: T) => {
    createOnly?: Record<string, unknown>;
    mutable: Record<string, unknown>;
  };
  deserialize: (id: string, data: Record<string, unknown>) => T;
}

export const allocationRecordsCodec: CollectionCodec<AllocationRecord> = {
  name: 'allocationRecords',
  serialize: (rec) => {
    const nowIso = new Date().toISOString();
    const allocations: FundAllocationResult[] = (Array.isArray(rec.allocations) ? rec.allocations : [])
      .slice(0, 20)
      .map((a) =>
        deepClean({
          fundId: clampNonEmptyStr(a.fundId, 64, 'fund'),
          name: clampNonEmptyStr(a.name, 120, 'Quỹ'),
          percentage: clampNum(a.percentage, 0, 100, 0),
          amount: clampNum(a.amount, -MAX_NUM, MAX_NUM, 0),
          description: clampStr(a.description, 300),
          isQuickTransferTarget: Boolean(a.isQuickTransferTarget),
          iconName: clampStr(a.iconName, 64, 'Wallet'),
          colorClass: clampStr(a.colorClass, 40, 'amber'),
          storageLocation: clampStr(a.storageLocation, 80, ''),
          transferred: Boolean(a.transferred),
        })
      );
    return {
      mutable: {
        recordTimestamp: clampNonEmptyStr(rec.timestamp, 64, nowIso),
        formattedDate: clampNonEmptyStr(rec.formattedDate, 64, nowIso),
        totalIncome: clampNum(rec.totalIncome, 0, MAX_NUM, 0),
        houseRent: clampNum(rec.houseRent, 0, MAX_NUM, 0),
        houseRentStorage: clampStr(rec.houseRentStorage, 80, 'SHB'),
        houseRentTransferred: Boolean(rec.houseRentTransferred),
        remainingIncome: clampNum(rec.remainingIncome, -MAX_NUM, MAX_NUM, 0),
        allocations,
        quickTransferTotal: clampNum(rec.quickTransferTotal, 0, MAX_NUM, 0),
        note: clampStr(rec.note, 500, ''),
      },
    };
  },
  deserialize: (id, data) => ({
    id,
    timestamp: clampNonEmptyStr(data.recordTimestamp, 64, new Date().toISOString()),
    formattedDate: clampNonEmptyStr(data.formattedDate, 64, ''),
    totalIncome: clampNum(data.totalIncome, 0, MAX_NUM, 0),
    houseRent: clampNum(data.houseRent, 0, MAX_NUM, 0),
    houseRentStorage: clampStr(data.houseRentStorage, 80, 'SHB'),
    houseRentTransferred: Boolean(data.houseRentTransferred),
    remainingIncome: clampNum(data.remainingIncome, -MAX_NUM, MAX_NUM, 0),
    allocations: Array.isArray(data.allocations)
      ? (data.allocations as FundAllocationResult[]).map((a) => ({
          ...a,
          transferred: Boolean(a?.transferred),
        }))
      : [],
    quickTransferTotal: clampNum(data.quickTransferTotal, 0, MAX_NUM, 0),
    note: clampStr(data.note, 500, '') || undefined,
  }),
};

export const budgetSessionsCodec: CollectionCodec<BudgetSession> = {
  name: 'budgetSessions',
  serialize: (session) => {
    const nowIso = new Date().toISOString();
    const entries = (Array.isArray(session.entries) ? session.entries : [])
      .slice(0, 300)
      .map((entry) =>
        deepClean({
          id: clampNonEmptyStr(entry.id, 64, `e_${Date.now()}`),
          amount: clampNum(entry.amount, 0, MAX_NUM, 0),
          detail: clampStr(entry.detail, 300, ''),
          createdAt: clampStr(entry.createdAt, 64, nowIso),
        })
      );
    return {
      createOnly: {
        clientCreatedAt: clampStr(session.createdAt, 64, nowIso),
      },
      mutable: {
        title: clampStr(session.title, 160, ''),
        sessionDate: sanitizeIsoDate(session.sessionDate),
        budgetAmount: clampNum(session.budgetAmount, 0, MAX_NUM, 0),
        entries,
        clientUpdatedAt: clampStr(session.updatedAt, 64, nowIso),
      },
    };
  },
  deserialize: (id, data) => {
    const nowIso = new Date().toISOString();
    const rawEntries = Array.isArray(data.entries) ? data.entries : [];
    return {
      id,
      title: clampStr(data.title, 160, '') || undefined,
      sessionDate: sanitizeIsoDate(data.sessionDate),
      budgetAmount: clampNum(data.budgetAmount, 0, MAX_NUM, 0),
      entries: rawEntries.map((raw) => {
        const e = (raw || {}) as Record<string, unknown>;
        const detailStr = clampStr(e.detail, 300, '');
        return {
          id: clampNonEmptyStr(e.id, 64, `e_${Date.now()}`),
          amount: clampNum(e.amount, 0, MAX_NUM, 0),
          detail: detailStr || undefined,
          createdAt: clampStr(e.createdAt, 64, nowIso),
        };
      }),
      createdAt: clampStr(data.clientCreatedAt, 64, nowIso),
      updatedAt: clampStr(data.clientUpdatedAt, 64, nowIso),
    };
  },
};

export const debtFundsCodec: CollectionCodec<DebtFund> = {
  name: 'debtFunds',
  serialize: (fund) => {
    const nowIso = new Date().toISOString();
    const entries = (Array.isArray(fund.entries) ? fund.entries : [])
      .slice(0, 300)
      .map((entry) =>
        deepClean({
          id: clampNonEmptyStr(entry.id, 64, `d_${Date.now()}`),
          amount: clampNum(entry.amount, 0, MAX_NUM, 0),
          detail: clampStr(entry.detail, 300, ''),
          paid: Boolean(entry.paid),
          createdAt: clampStr(entry.createdAt, 64, nowIso),
        })
      );
    return {
      createOnly: {
        clientCreatedAt: clampStr(fund.createdAt, 64, nowIso),
      },
      mutable: {
        title: clampNonEmptyStr(fund.title, 160, 'Quỹ nợ'),
        fundDate: sanitizeIsoDate(fund.fundDate),
        note: clampStr(fund.note, 500, ''),
        entries,
        clientUpdatedAt: clampStr(fund.updatedAt, 64, nowIso),
      },
    };
  },
  deserialize: (id, data) => {
    const nowIso = new Date().toISOString();
    const rawEntries = Array.isArray(data.entries) ? data.entries : [];
    const noteStr = clampStr(data.note, 500, '');
    return {
      id,
      title: clampNonEmptyStr(data.title, 160, 'Quỹ nợ'),
      fundDate: sanitizeIsoDate(data.fundDate),
      ...(noteStr ? { note: noteStr } : {}),
      entries: rawEntries.map((raw) => {
        const e = (raw || {}) as Record<string, unknown>;
        const detailStr = clampStr(e.detail, 300, '');
        return {
          id: clampNonEmptyStr(e.id, 64, `d_${Date.now()}`),
          amount: clampNum(e.amount, 0, MAX_NUM, 0),
          ...(detailStr ? { detail: detailStr } : {}),
          ...(e.paid ? { paid: true } : {}),
          createdAt: clampStr(e.createdAt, 64, nowIso),
        };
      }),
      createdAt: clampStr(data.clientCreatedAt, 64, nowIso),
      updatedAt: clampStr(data.clientUpdatedAt, 64, nowIso),
    };
  },
};

export const notesCodec: CollectionCodec<NoteItem> = {
  name: 'notes',
  serialize: (note) => {
    const nowIso = new Date().toISOString();
    const checklist = (Array.isArray(note.checklist) ? note.checklist : [])
      .slice(0, 200)
      .map((c) =>
        deepClean({
          id: clampNonEmptyStr(c.id, 64, `c_${Date.now()}`),
          text: clampStr(c.text, 500, ''),
          done: Boolean(c.done),
        })
      );
    const color: NoteColor = VALID_COLORS.includes(note.color) ? note.color : 'default';
    return {
      createOnly: {
        clientCreatedAt: clampStr(note.createdAt, 64, nowIso),
      },
      mutable: {
        title: clampStr(note.title, 200, ''),
        type: note.type === 'checklist' ? 'checklist' : 'note',
        content: clampStr(note.content, 10000, ''),
        checklist,
        color,
        pinned: Boolean(note.pinned),
        locked: Boolean(note.locked),
        clientUpdatedAt: clampStr(note.updatedAt, 64, nowIso),
        deletedAt: note.deletedAt ? clampNum(note.deletedAt, 0, Number.MAX_SAFE_INTEGER, 0) : 0,
      },
    };
  },
  deserialize: (id, data) => {
    const nowIso = new Date().toISOString();
    const color = VALID_COLORS.includes(data.color as NoteColor)
      ? (data.color as NoteColor)
      : 'default';
    const deletedAt = clampNum(data.deletedAt, 0, Number.MAX_SAFE_INTEGER, 0);
    return {
      id,
      title: clampStr(data.title, 200, ''),
      type: data.type === 'checklist' ? 'checklist' : 'note',
      content: clampStr(data.content, 10000, ''),
      checklist: Array.isArray(data.checklist)
        ? data.checklist.map((raw) => {
            const c = (raw || {}) as Record<string, unknown>;
            return {
              id: clampNonEmptyStr(c.id, 64, `c_${Date.now()}`),
              text: clampStr(c.text, 500, ''),
              done: Boolean(c.done),
            };
          })
        : [],
      color,
      pinned: Boolean(data.pinned),
      locked: Boolean(data.locked),
      createdAt: clampStr(data.clientCreatedAt, 64, nowIso),
      updatedAt: clampStr(data.clientUpdatedAt, 64, nowIso),
      ...(deletedAt > 0 ? { deletedAt } : {}),
    };
  },
};

export const deadlinesCodec: CollectionCodec<DeadlineItem> = {
  name: 'deadlines',
  serialize: (item) => {
    const nowIso = new Date().toISOString();
    return {
      createOnly: {
        clientCreatedAt: clampStr(item.createdAt, 64, nowIso),
      },
      mutable: {
        title: clampNonEmptyStr(item.title, 200, 'Không tiêu đề'),
        subject: clampStr(item.subject, 120, ''),
        dueDate: clampNonEmptyStr(item.dueDate, 40, sanitizeIsoDate(null)),
        completed: Boolean(item.completed),
        deletedAt: item.deletedAt ? clampNum(item.deletedAt, 0, Number.MAX_SAFE_INTEGER, 0) : 0,
      },
    };
  },
  deserialize: (id, data) => {
    const deletedAt = clampNum(data.deletedAt, 0, Number.MAX_SAFE_INTEGER, 0);
    return {
      id,
      title: clampNonEmptyStr(data.title, 200, 'Không tiêu đề'),
      subject: clampStr(data.subject, 120, ''),
      dueDate: clampNonEmptyStr(data.dueDate, 40, sanitizeIsoDate(null)),
      completed: Boolean(data.completed),
      createdAt: clampStr(data.clientCreatedAt, 64, new Date().toISOString()),
      ...(deletedAt > 0 ? { deletedAt } : {}),
    };
  },
};

export const eventsCodec: CollectionCodec<CalendarEventItem> = {
  name: 'events',
  serialize: (item) => {
    const nowIso = new Date().toISOString();
    return {
      createOnly: {
        clientCreatedAt: clampStr(item.createdAt, 64, nowIso),
      },
      mutable: {
        title: clampNonEmptyStr(item.title, 200, 'Sự kiện'),
        date: sanitizeIsoDate(item.date),
        mode: item.mode === 'countup' ? 'countup' : 'countdown',
        repeatYearly: Boolean(item.repeatYearly),
        note: clampStr(item.note, 500, ''),
        icon: clampStr(item.icon, 16, ''),
        deletedAt: item.deletedAt ? clampNum(item.deletedAt, 0, Number.MAX_SAFE_INTEGER, 0) : 0,
      },
    };
  },
  deserialize: (id, data) => {
    const deletedAt = clampNum(data.deletedAt, 0, Number.MAX_SAFE_INTEGER, 0);
    const note = clampStr(data.note, 500, '');
    const icon = clampStr(data.icon, 16, '');
    return {
      id,
      title: clampNonEmptyStr(data.title, 200, 'Sự kiện'),
      date: sanitizeIsoDate(data.date),
      mode: data.mode === 'countup' ? 'countup' : 'countdown',
      repeatYearly: Boolean(data.repeatYearly),
      ...(note ? { note } : {}),
      ...(icon ? { icon } : {}),
      createdAt: clampStr(data.clientCreatedAt, 64, new Date().toISOString()),
      ...(deletedAt > 0 ? { deletedAt } : {}),
    };
  },
};

export const remindersCodec: CollectionCodec<ReminderItem> = {
  name: 'reminders',
  serialize: (item) => {
    const nowIso = new Date().toISOString();
    const repeat: ReminderRepeat = VALID_REPEATS.includes(item.repeat) ? item.repeat : 'weekly';
    const isMonthly = repeat === 'monthly';
    const rawRemindAt = clampNonEmptyStr(item.remindAt, 40, '09:00');
    const parsedMonthly = parseMonthlyRemindAt(rawRemindAt);
    const calendarType = isMonthly
      ? item.calendarType === 'lunar' || parsedMonthly?.calendarType === 'lunar'
        ? 'lunar'
        : 'solar'
      : 'solar';
    const resolvedTime = parsedMonthly ? parsedMonthly.timeStr : normalizeTimeHHMM(rawRemindAt, '09:00');
    const monthDay = clampMonthDay(item.monthDay ?? parsedMonthly?.monthDay ?? 1, 1, calendarType);
    const remindAt = isMonthly
      ? encodeMonthlyRemindAt(monthDay, resolvedTime, calendarType)
      : rawRemindAt;
    const weekdays = isMonthly
      ? [0]
      : normalizeWeekdays(item.weekdays, rawRemindAt).slice(0, 7);
    const leadMinutes = Math.floor(clampNum(item.leadMinutes, 0, 10080, 0));
    const repeatAfterMinutes = isMonthly
      ? 0
      : Math.floor(clampNum(item.repeatAfterMinutes, 0, MAX_REPEAT_AFTER_MINUTES, 0));
    return {
      createOnly: {
        clientCreatedAt: clampStr(item.createdAt, 64, nowIso),
      },
      mutable: {
        title: clampNonEmptyStr(item.title, 200, 'Nhắc nhở'),
        note: clampStr(item.note, 500, ''),
        remindAt,
        leadMinutes,
        repeatAfterMinutes,
        weekdays,
        timezone: clampStr(item.timezone, 64, ''),
        repeat,
        enabled: Boolean(item.enabled),
        lastNotifiedFor: clampStr(item.lastNotifiedFor, 40, ''),
        deletedAt: item.deletedAt ? clampNum(item.deletedAt, 0, Number.MAX_SAFE_INTEGER, 0) : 0,
      },
    };
  },
  deserialize: (id, data) => {
    const deletedAt = clampNum(data.deletedAt, 0, Number.MAX_SAFE_INTEGER, 0);
    const rawRepeat = VALID_REPEATS.includes(data.repeat as ReminderRepeat)
      ? (data.repeat as ReminderRepeat)
      : 'weekly';
    const rawRemindAt = clampNonEmptyStr(data.remindAt, 40, '09:00');
    const parsedMonthly = parseMonthlyRemindAt(rawRemindAt);
    const isMonthly = rawRepeat === 'monthly' || Boolean(parsedMonthly);
    const repeat: ReminderRepeat = isMonthly ? 'monthly' : rawRepeat;
    const calendarType = isMonthly ? (parsedMonthly?.calendarType ?? 'solar') : undefined;
    const remindAt = parsedMonthly ? parsedMonthly.timeStr : rawRemindAt;
    const monthDay = isMonthly
      ? clampMonthDay(parsedMonthly?.monthDay ?? 1, 1, calendarType ?? 'solar')
      : undefined;
    const note = clampStr(data.note, 500, '');
    const lastNotifiedFor = clampStr(data.lastNotifiedFor, 40, '');
    const timezone = clampStr(data.timezone, 64, '');
    const weekdays = isMonthly ? [] : normalizeWeekdays(data.weekdays, rawRemindAt).slice(0, 7);
    const repeatAfterMinutes = isMonthly
      ? 0
      : Math.floor(clampNum(data.repeatAfterMinutes, 0, MAX_REPEAT_AFTER_MINUTES, 0));
    return {
      id,
      title: clampNonEmptyStr(data.title, 200, 'Nhắc nhở'),
      ...(note ? { note } : {}),
      remindAt,
      leadMinutes: Math.floor(clampNum(data.leadMinutes, 0, 10080, 0)),
      repeatAfterMinutes,
      weekdays,
      ...(monthDay ? { monthDay } : {}),
      ...(calendarType ? { calendarType } : {}),
      ...(timezone ? { timezone } : {}),
      repeat,
      enabled: Boolean(data.enabled),
      ...(lastNotifiedFor ? { lastNotifiedFor } : {}),
      createdAt: clampStr(data.clientCreatedAt, 64, new Date().toISOString()),
      ...(deletedAt > 0 ? { deletedAt } : {}),
    };
  },
};

export const docsCodec: CollectionCodec<DocItem> = {
  name: 'docs',
  serialize: (item) => {
    const nowIso = new Date().toISOString();
    return {
      createOnly: {
        clientCreatedAt: clampStr(item.createdAt, 64, nowIso),
      },
      mutable: {
        title: clampNonEmptyStr(item.title, 200, 'Tài liệu'),
        url: clampNonEmptyStr(item.url, 2048, '#'),
        category: clampStr(item.category, 80, ''),
        sourceName: clampStr(item.sourceName, 120, ''),
        deletedAt: item.deletedAt ? clampNum(item.deletedAt, 0, Number.MAX_SAFE_INTEGER, 0) : 0,
      },
    };
  },
  deserialize: (id, data) => {
    const deletedAt = clampNum(data.deletedAt, 0, Number.MAX_SAFE_INTEGER, 0);
    return {
      id,
      title: clampNonEmptyStr(data.title, 200, 'Tài liệu'),
      url: clampNonEmptyStr(data.url, 2048, '#'),
      category: clampStr(data.category, 80, ''),
      sourceName: clampStr(data.sourceName, 120, ''),
      createdAt: clampStr(data.clientCreatedAt, 64, new Date().toISOString()),
      ...(deletedAt > 0 ? { deletedAt } : {}),
    };
  },
};

export async function ensureAndLoadUserProfile(
  uid: string,
  initialProfile: CloudUserProfile
): Promise<{ profile: CloudUserProfile; serialized: string; isNewUser: boolean }> {
  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}`;
  const ref = doc(db, 'users', safeUid);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const remote = deserializeUserProfile(snap.data() as Record<string, unknown>);
      const serialized = JSON.stringify(serializeUserProfile(remote));
      return { profile: remote, serialized, isNewUser: false };
    }
  } catch (error) {
    if (isQuotaExceededError(error)) throw error;
    handleFirestoreError(error, OperationType.GET, path);
  }

  const mutable = serializeUserProfile(initialProfile);
  try {
    await setDoc(ref, {
      ownerId: safeUid,
      ...mutable,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      profile: deserializeUserProfile(mutable as unknown as Record<string, unknown>),
      serialized: JSON.stringify(mutable),
      isNewUser: true,
    };
  } catch (error) {
    if (isQuotaExceededError(error)) throw error;
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserProfileDoc(
  uid: string,
  profile: CloudUserProfile
): Promise<string> {
  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}`;
  const ref = doc(db, 'users', safeUid);
  const mutable = serializeUserProfile(profile);

  try {
    await updateDoc(ref, {
      ...mutable,
      updatedAt: serverTimestamp(),
    });
    return JSON.stringify(mutable);
  } catch (error) {
    if (isQuotaExceededError(error)) throw error;
    const code = (error as { code?: string } | null)?.code;
    if (code === 'not-found') {
      try {
        await setDoc(ref, {
          ownerId: safeUid,
          ...mutable,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return JSON.stringify(mutable);
      } catch (createErr) {
        if (isQuotaExceededError(createErr)) throw createErr;
        handleFirestoreError(createErr, OperationType.CREATE, path);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserCollection<T extends { id: string }>(
  uid: string,
  codec: CollectionCodec<T>
): Promise<{ items: T[]; syncedMap: Map<string, string> }> {
  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}/${codec.name}`;
  const q = query(
    collection(db, 'users', safeUid, codec.name),
    where('ownerId', '==', safeUid),
    limit(200)
  );
  try {
    const snap = await getDocs(q);
    const items: T[] = [];
    const syncedMap = new Map<string, string>();
    snap.forEach((docSnap) => {
      const item = codec.deserialize(docSnap.id, docSnap.data() as Record<string, unknown>);
      items.push(item);
      syncedMap.set(docSnap.id, JSON.stringify(codec.serialize(item).mutable));
    });
    return { items, syncedMap };
  } catch (error) {
    if (isQuotaExceededError(error)) throw error;
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function uploadMissingCollectionItems<T extends { id: string }>(
  uid: string,
  codec: CollectionCodec<T>,
  localItems: T[],
  syncedMap: Map<string, string>,
  onQuotaError: () => void
): Promise<void> {
  const safeUid = sanitizeId(uid);
  for (const item of localItems.slice(0, 200)) {
    const docId = sanitizeId(item.id);
    if (syncedMap.has(docId)) continue;
    const { createOnly, mutable } = codec.serialize(item);
    const serialized = JSON.stringify(mutable);
    const ref = doc(db, 'users', safeUid, codec.name, docId);
    const path = `users/${safeUid}/${codec.name}/${docId}`;
    try {
      await setDoc(ref, {
        ownerId: safeUid,
        ...(createOnly || {}),
        ...mutable,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      syncedMap.set(docId, serialized);
    } catch (error) {
      if (isQuotaExceededError(error)) {
        onQuotaError();
        return;
      }
      console.error(`Failed uploading initial ${path}`, error);
    }
  }
}

export async function syncCollectionDiff<T extends { id: string }>(
  uid: string,
  codec: CollectionCodec<T>,
  items: T[],
  syncedMap: Map<string, string>,
  onQuotaError: () => void
): Promise<boolean> {
  const safeUid = sanitizeId(uid);
  const currentIds = new Set<string>();
  let didWrite = false;

  for (const item of items.slice(0, 200)) {
    const docId = sanitizeId(item.id);
    if (currentIds.has(docId)) continue;
    currentIds.add(docId);

    const { createOnly, mutable } = codec.serialize(item);
    const serialized = JSON.stringify(mutable);
    const prevSerialized = syncedMap.get(docId);
    if (prevSerialized === serialized) continue;

    const ref = doc(db, 'users', safeUid, codec.name, docId);
    const path = `users/${safeUid}/${codec.name}/${docId}`;

    try {
      if (prevSerialized === undefined) {
        await setDoc(ref, {
          ownerId: safeUid,
          ...(createOnly || {}),
          ...mutable,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          ...mutable,
          updatedAt: serverTimestamp(),
        });
      }
      syncedMap.set(docId, serialized);
      didWrite = true;
    } catch (error) {
      if (isQuotaExceededError(error)) {
        onQuotaError();
        return didWrite;
      }
      const code = (error as { code?: string } | null)?.code;
      if (code === 'not-found') {
        try {
          await setDoc(ref, {
            ownerId: safeUid,
            ...(createOnly || {}),
            ...mutable,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          syncedMap.set(docId, serialized);
          didWrite = true;
          continue;
        } catch (retryErr) {
          if (isQuotaExceededError(retryErr)) {
            onQuotaError();
            return didWrite;
          }
          console.error(`Retry create failed for ${path}`, retryErr);
        }
      } else {
        console.error(`Sync write failed for ${path}`, error);
      }
    }
  }

  for (const existingId of Array.from(syncedMap.keys())) {
    if (currentIds.has(existingId)) continue;
    const ref = doc(db, 'users', safeUid, codec.name, existingId);
    const path = `users/${safeUid}/${codec.name}/${existingId}`;
    try {
      await deleteDoc(ref);
      syncedMap.delete(existingId);
      didWrite = true;
    } catch (error) {
      if (isQuotaExceededError(error)) {
        onQuotaError();
        return didWrite;
      }
      console.error(`Sync delete failed for ${path}`, error);
    }
  }

  return didWrite;
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: CloudUserProfile, serialized: string) => void,
  onError: (error: unknown) => void
): Unsubscribe {
  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}`;
  const ref = doc(db, 'users', safeUid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const profile = deserializeUserProfile(snap.data() as Record<string, unknown>);
      const serialized = JSON.stringify(serializeUserProfile(profile));
      onData(profile, serialized);
    },
    (error) => {
      if (isQuotaExceededError(error)) {
        onError(error);
        return;
      }
      console.error(`Snapshot error on ${path}`, error);
      onError(error);
    }
  );
}

export function subscribeUserCollection<T extends { id: string }>(
  uid: string,
  codec: CollectionCodec<T>,
  onData: (items: T[], syncedMap: Map<string, string>) => void,
  onError: (error: unknown) => void
): Unsubscribe {
  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}/${codec.name}`;
  const q = query(
    collection(db, 'users', safeUid, codec.name),
    where('ownerId', '==', safeUid),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: T[] = [];
      const syncedMap = new Map<string, string>();
      snap.forEach((docSnap) => {
        const item = codec.deserialize(docSnap.id, docSnap.data() as Record<string, unknown>);
        items.push(item);
        syncedMap.set(docSnap.id, JSON.stringify(codec.serialize(item).mutable));
      });
      onData(items, syncedMap);
    },
    (error) => {
      if (isQuotaExceededError(error)) {
        onError(error);
        return;
      }
      console.error(`Snapshot error on ${path}`, error);
      onError(error);
    }
  );
}
