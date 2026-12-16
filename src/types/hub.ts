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

export interface MusicTrack {
  id: string;
  title: string;
  url: string;
  source: 'youtube' | 'soundcloud' | 'other';
  videoId?: string;
  playlistId?: string;
  thumbnail?: string;
  category: string;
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

export interface QuickDropItem {
  id: string;
  kind: 'text' | 'image';
  content: string; // text/url or compressed base64 dataURL
  createdAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body?: string;
  createdAt: string;
  read: boolean;
}

export interface BrandProfile {
  name: string;
  avatarType: 'emoji' | 'text';
  avatarValue: string;
}

export interface HubData {
  notes: NoteItem[];
  deadlines: DeadlineItem[];
  events: CalendarEventItem[];
  tracks: MusicTrack[];
  quizzes: QuizDeck[];
  docs: DocItem[];
  quickDrops: QuickDropItem[];
  notifications: AppNotification[];
  pinHash: string | null;
  soundEnabled: boolean;
  brand: BrandProfile;
}

export type HubSection = 'notes' | 'music' | 'quiz' | 'docs';
