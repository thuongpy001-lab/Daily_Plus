export type NoteColor = 'default' | 'red' | 'amber' | 'sky';

export interface NoteItem {
  id: string;
  title: string;
  type: 'note' | 'checklist';
  content: string;
  checklist: { id: string; text: string; done: boolean }[];
  color: NoteColor;
  pinned: boolean;
  locked: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt?: number;
}

export interface DeadlineItem {
  id: string;
  title: string;
  subject: string;
  dueDate: string; // ISO string or YYYY-MM-DDTHH:mm
  completed: boolean;
  createdAt: string;
  deletedAt?: number;
}

export interface CalendarEventItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  mode: 'countdown' | 'countup';
  repeatYearly: boolean;
  note?: string;
  icon?: string;
  createdAt: string;
  deletedAt?: number;
}

export type ReminderRepeat = 'none' | 'weekly' | 'monthly' | 'yearly';
export type ReminderCalendarType = 'solar' | 'lunar';

export interface ReminderItem {
  id: string;
  title: string;
  note?: string;
  remindAt: string; // "HH:mm" in `timezone` (monthly encodes "M05@09:00" solar or "L15@09:00" lunar in cloud; legacy "YYYY-MM-DDTHH:mm" also supported)
  leadMinutes: number; // 0 = no pre-alert
  repeatAfterMinutes?: number; // 0 = disabled, 1..60 = re-push every N min up to 1h (weekly only)
  weekdays?: number[]; // 0=CN, 1=T2..6=T7
  monthDay?: number; // 1..31 for solar monthly, 1..30 for lunar monthly
  calendarType?: ReminderCalendarType; // 'solar' (default) | 'lunar' for monthly reminders
  timezone?: string; // IANA timezone e.g. "Asia/Ho_Chi_Minh"
  repeat: ReminderRepeat;
  enabled: boolean;
  lastNotifiedFor?: string; // e.g. "done:YYYY-MM-DD@HH:mm" when user dismisses occurrence
  createdAt: string;
  deletedAt?: number;
}

export interface MonthlyPresetItem {
  id: string;
  title: string;
  monthDay: number; // 1..31 (solar) or 1..30 (lunar)
  calendarType?: ReminderCalendarType; // 'solar' (default) | 'lunar'
  remindAt: string; // "HH:mm"
  defaultAmount?: number; // Optional suggested VND amount
  note?: string;
}

export interface MonthlyCompletionRecord {
  monthKey: string; // "YYYY-MM"
  completedAt: string; // ISO string
  amount?: number; // Actual VND amount paid (optional)
  note?: string; // Optional short note
}

export interface QuizQuestion {
  id: string;
  kind: 'mcq' | 'flashcard';
  question: string;
  options?: [string, string, string, string]; // A, B, C, D
  correctIndex?: number; // 0..3
  answer?: string; // for flashcard
  wrongCount: number;
}

export interface QuizDeck {
  id: string;
  title: string;
  subject: string;
  cards: QuizQuestion[];
  createdAt: string;
  updatedAt: string;
  deletedAt?: number;
}

export interface DocItem {
  id: string;
  title: string;
  url: string;
  category: string;
  sourceName: string;
  createdAt: string;
  deletedAt?: number;
}

export interface BrandProfile {
  name: string;
  avatarType: 'logo' | 'emoji' | 'text';
  avatarValue: string;
}

export interface HubData {
  notes: NoteItem[];
  deadlines: DeadlineItem[];
  events: CalendarEventItem[];
  reminders: ReminderItem[];
  quizzes: QuizDeck[];
  docs: DocItem[];
  pinHash: string | null;
  brand: BrandProfile;
}

export type HubSection = 'notes' | 'reminders' | 'docs';
