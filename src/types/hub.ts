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

export interface ReminderItem {
  id: string;
  title: string;
  note?: string;
  remindAt: string; // YYYY-MM-DDTHH:mm
  leadMinutes: number;
  repeat: ReminderRepeat;
  enabled: boolean;
  lastNotifiedFor?: string;
  createdAt: string;
  deletedAt?: number;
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
