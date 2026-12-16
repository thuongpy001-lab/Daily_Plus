import React, { useState, useRef, useEffect } from 'react';
import {
  StickyNote,
  Clock,
  CalendarDays,
  Plus,
  Pin,
  Lock,
  Unlock,
  Trash2,
  CheckSquare,
  Square,
  ChevronLeft,
  ChevronRight,
  CalendarPlus,
  Edit3,
  Check,
  X,
} from 'lucide-react';
import {
  NoteItem,
  NoteColor,
  DeadlineItem,
  CalendarEventItem,
} from '../../types/hub';
import {
  getHolidaysForDate,
  getDayDiffFromToday,
  getUpcomingFestivals,
  toIsoDate,
  downloadIcsEvent,
} from '../../utils/lunarHolidays';
import { PinModal } from './PinModal';

interface NotesCalendarModuleProps {
  notes: NoteItem[];
  deadlines: DeadlineItem[];
  events: CalendarEventItem[];
  pinHash: string | null;
  onSetPin: (pin: string) => void;
  onUpdateNotes: (notes: NoteItem[]) => void;
  onUpdateDeadlines: (deadlines: DeadlineItem[]) => void;
  onUpdateEvents: (events: CalendarEventItem[]) => void;
}

const COLOR_STYLES: Record<NoteColor, string> = {
  default: 'bg-white border-slate-200',
  red: 'bg-rose-50/80 border-rose-200',
  amber: 'bg-amber-50/80 border-amber-200',
  sky: 'bg-sky-50/80 border-sky-200',
};

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export const NotesCalendarModule: React.FC<NotesCalendarModuleProps> = ({
  notes,
  deadlines,
  events,
  pinHash,
  onSetPin,
  onUpdateNotes,
  onUpdateDeadlines,
  onUpdateEvents,
}) => {
  const [subTab, setSubTab] = useState<'notes' | 'deadlines' | 'calendar'>('notes');

  // --- Notes State ---
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteType, setNoteType] = useState<'note' | 'checklist'>('note');
  const [noteContent, setNoteContent] = useState('');
  const [noteChecklist, setNoteChecklist] = useState<{ id: string; text: string; done: boolean }[]>([
    { id: 'c1', text: '', done: false },
  ]);
  const [noteColor, setNoteColor] = useState<NoteColor>('default');
  const [notePinned, setNotePinned] = useState(false);
  const [noteLocked, setNoteLocked] = useState(false);
  const [unlockedNoteIds, setUnlockedNoteIds] = useState<Record<string, boolean>>({});
  const [pinPrompt, setPinPrompt] = useState<{
    mode: 'unlock' | 'create-pin' | 'disable-lock';
    noteId?: string;
  } | null>(null);
  const checklistRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const pendingFocusRowIdRef = useRef<string | null>(null);

  useEffect(() => {
    const focusId = pendingFocusRowIdRef.current;
    if (!focusId) return;
    const el = checklistRefs.current[focusId];
    if (el) {
      el.focus();
      pendingFocusRowIdRef.current = null;
    }
  }, [noteChecklist]);

  const insertChecklistRowAfter = (afterIndex: number) => {
    const newId = 'c_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    pendingFocusRowIdRef.current = newId;
    setNoteChecklist((prev) => {
      const next = [...prev];
      next.splice(afterIndex + 1, 0, { id: newId, text: '', done: false });
      return next;
    });
  };

  // --- Deadlines State ---
  const [showDeadlineForm, setShowDeadlineForm] = useState(false);
  const [dlTitle, setDlTitle] = useState('');
  const [dlSubject, setDlSubject] = useState('');
  const [dlDueDate, setDlDueDate] = useState('');

  // --- Calendar State ---
  const [viewMonth, setViewMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedIso, setSelectedIso] = useState(() => toIsoDate(new Date()));
  const [showEventForm, setShowEventForm] = useState(false);
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(() => toIsoDate(new Date()));
  const [evMode, setEvMode] = useState<'countdown' | 'countup'>('countdown');
  const [evRepeat, setEvRepeat] = useState(false);
  const [evNote, setEvNote] = useState('');
  const [evIcon, setEvIcon] = useState('🎉');

  const activeNotes = notes
    .filter((n) => !n.deletedAt)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));

  const activeDeadlines = deadlines
    .filter((d) => !d.deletedAt)
    .sort((a, b) => Number(a.completed) - Number(b.completed) || a.dueDate.localeCompare(b.dueDate));

  const activeEvents = events.filter((e) => !e.deletedAt);

  // --- Note Handlers ---
  const resetNoteForm = () => {
    setShowNoteForm(false);
    setEditingNoteId(null);
    setNoteTitle('');
    setNoteType('note');
    setNoteContent('');
    setNoteChecklist([{ id: 'c_' + Date.now(), text: '', done: false }]);
    setNoteColor('default');
    setNotePinned(false);
    setNoteLocked(false);
  };

  const openEditNote = (note: NoteItem) => {
    if (note.locked && !unlockedNoteIds[note.id]) {
      setPinPrompt({ mode: 'unlock', noteId: note.id });
      return;
    }
    setEditingNoteId(note.id);
    setNoteTitle(note.title);
    setNoteType(note.type);
    setNoteContent(note.content);
    setNoteChecklist(
      note.checklist.length > 0
        ? note.checklist
        : [{ id: 'c_' + Date.now(), text: '', done: false }]
    );
    setNoteColor(note.color);
    setNotePinned(note.pinned);
    setNoteLocked(note.locked);
    setShowNoteForm(true);
  };

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (noteLocked && !pinHash) {
      setPinPrompt({ mode: 'create-pin' });
      return;
    }
    const now = new Date().toISOString();
    const cleanedChecklist = noteChecklist.filter((c) => c.text.trim() !== '');
    if (editingNoteId) {
      onUpdateNotes(
        notes.map((n) =>
          n.id === editingNoteId
            ? {
                ...n,
                title: noteTitle.trim(),
                type: noteType,
                content: noteContent,
                checklist: cleanedChecklist,
                color: noteColor,
                pinned: notePinned,
                locked: noteLocked,
                updatedAt: now,
              }
            : n
        )
      );
    } else {
      const item: NoteItem = {
        id: 'note_' + Date.now(),
        title: noteTitle.trim(),
        type: noteType,
        content: noteContent,
        checklist: cleanedChecklist,
        color: noteColor,
        pinned: notePinned,
        locked: noteLocked,
        createdAt: now,
        updatedAt: now,
      };
      onUpdateNotes([item, ...notes]);
    }
    resetNoteForm();
  };

  const toggleChecklistRowOnCard = (noteId: string, itemId: string) => {
    onUpdateNotes(
      notes.map((n) =>
        n.id === noteId
          ? {
              ...n,
              checklist: n.checklist.map((c) => (c.id === itemId ? { ...c, done: !c.done } : c)),
              updatedAt: new Date().toISOString(),
            }
          : n
      )
    );
  };

  const softDeleteNote = (id: string) => {
    onUpdateNotes(notes.map((n) => (n.id === id ? { ...n, deletedAt: Date.now() } : n)));
  };

  // --- Deadline Handlers ---
  const handleAddDeadline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dlTitle.trim() || !dlDueDate) return;
    const item: DeadlineItem = {
      id: 'dl_' + Date.now(),
      title: dlTitle.trim(),
      subject: dlSubject.trim(),
      dueDate: dlDueDate,
      completed: false,
      createdAt: new Date().toISOString(),
    };
    onUpdateDeadlines([item, ...deadlines]);
    setDlTitle('');
    setDlSubject('');
    setDlDueDate('');
    setShowDeadlineForm(false);
  };

  // --- Calendar Helpers ---
  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const firstDayOfMonth = new Date(year, month, 1);
  const startOffset = (firstDayOfMonth.getDay() + 6) % 7; // Monday=0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayIso = toIsoDate(new Date());
  const upcomingFestivals = getUpcomingFestivals(4);

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim() || !evDate) return;
    const item: CalendarEventItem = {
      id: 'ev_' + Date.now(),
      title: evTitle.trim(),
      date: evDate,
      mode: evMode,
      repeatYearly: evRepeat,
      note: evNote.trim() || undefined,
      icon: evIcon || '🎉',
      createdAt: new Date().toISOString(),
    };
    onUpdateEvents([item, ...events]);
    setEvTitle('');
    setEvNote('');
    setShowEventForm(false);
  };

  const selectedHolidays = getHolidaysForDate(selectedIso);
  const selectedEvents = activeEvents.filter((ev) => {
    if (ev.repeatYearly) return ev.date.slice(5) === selectedIso.slice(5);
    return ev.date === selectedIso;
  });

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
        <button
          type="button"
          onClick={() => setSubTab('notes')}
          className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
            subTab === 'notes'
              ? 'bg-white text-[#E85627] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <StickyNote className="w-3.5 h-3.5 shrink-0" />
          <span>Ghi chú ({activeNotes.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('deadlines')}
          className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
            subTab === 'deadlines'
              ? 'bg-white text-[#E85627] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>Deadline ({activeDeadlines.filter((d) => !d.completed).length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('calendar')}
          className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
            subTab === 'calendar'
              ? 'bg-white text-[#E85627] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5 shrink-0" />
          <span>Lịch & Lễ Tết</span>
        </button>
      </div>

      {/* TAB 1: NOTES & CHECKLIST */}
      {subTab === 'notes' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800">Ghi chú & Checklist</h2>
            <button
              type="button"
              onClick={() => {
                resetNoteForm();
                setShowNoteForm(true);
              }}
              className="px-3 py-1.5 bg-gradient-to-r from-[#E85627] to-[#F79A2E] text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm ghi chú</span>
            </button>
          </div>

          {showNoteForm && (
            <form
              onSubmit={handleSaveNote}
              className="bg-white rounded-xl border border-[#FAD4C5] p-3.5 space-y-3 shadow-xs"
            >
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNoteType('note')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer ${
                    noteType === 'note' ? 'bg-[#FFF3EE] text-[#E85627]' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  Ghi chú
                </button>
                <button
                  type="button"
                  onClick={() => setNoteType('checklist')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer ${
                    noteType === 'checklist' ? 'bg-[#FFF3EE] text-[#E85627]' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  Checklist
                </button>
              </div>

              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    noteType === 'checklist' &&
                    (e.key === 'Enter' || e.keyCode === 13) &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    if (noteChecklist.length > 0) {
                      checklistRefs.current[noteChecklist[0].id]?.focus();
                    } else {
                      insertChecklistRowAfter(-1);
                    }
                  }
                }}
                enterKeyHint={noteType === 'checklist' ? 'next' : 'done'}
                placeholder={noteType === 'checklist' ? 'Tiêu đề checklist...' : 'Tiêu đề ghi chú...'}
                className="w-full px-3 py-2 text-sm font-bold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#E85627]"
              />

              {noteType === 'note' ? (
                <textarea
                  rows={3}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Nội dung..."
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#E85627]"
                />
              ) : (
                <div className="space-y-1.5">
                  {noteChecklist.map((row, idx) => (
                    <div key={row.id} className="flex items-center gap-2">
                      <input
                        ref={(el) => {
                          checklistRefs.current[row.id] = el;
                        }}
                        type="text"
                        enterKeyHint="next"
                        value={row.text}
                        onChange={(e) =>
                          setNoteChecklist((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, text: e.target.value } : r))
                          )
                        }
                        onKeyDown={(e) => {
                          if ((e.key === 'Enter' || e.keyCode === 13) && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            insertChecklistRowAfter(idx);
                          }
                        }}
                        placeholder={`Mục ${idx + 1}... (Enter để thêm dòng)`}
                        className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#E85627]"
                      />
                      {noteChecklist.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setNoteChecklist((prev) => prev.filter((r) => r.id !== row.id))
                          }
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => insertChecklistRowAfter(noteChecklist.length - 1)}
                    className="text-xs font-semibold text-[#E85627] flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Thêm dòng
                  </button>
                </div>
              )}

              {/* Color, Pin & Lock Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      ['default', 'bg-slate-200'],
                      ['red', 'bg-rose-400'],
                      ['amber', 'bg-amber-400'],
                      ['sky', 'bg-sky-400'],
                    ] as [NoteColor, string][]
                  ).map(([c, bg]) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNoteColor(c)}
                      className={`w-5 h-5 rounded-full ${bg} cursor-pointer ${
                        noteColor === c ? 'ring-2 ring-offset-1 ring-[#E85627]' : ''
                      }`}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNotePinned((p) => !p)}
                    className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                      notePinned ? 'bg-[#FFF3EE] text-[#E85627]' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Pin className="w-3 h-3" /> Ghim
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!noteLocked && !pinHash) {
                        setPinPrompt({ mode: 'create-pin' });
                      } else {
                        setNoteLocked((l) => !l);
                      }
                    }}
                    className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                      noteLocked ? 'bg-slate-900 text-[#F79A2E]' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Lock className="w-3 h-3" /> {noteLocked ? 'Đang khóa' : 'Khóa PIN'}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={resetNoteForm}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-bold text-white bg-[#E85627] rounded-lg cursor-pointer"
                >
                  {editingNoteId ? 'Lưu thay đổi' : 'Lưu'}
                </button>
              </div>
            </form>
          )}

          {activeNotes.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              Chưa có ghi chú nào. Bấm "Thêm ghi chú" để bắt đầu.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {activeNotes.map((note) => {
                const isLockedHidden = note.locked && !unlockedNoteIds[note.id];
                return (
                  <div
                    key={note.id}
                    className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 shadow-2xs ${COLOR_STYLES[note.color]}`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-bold text-sm text-slate-900 flex items-center gap-1.5 min-w-0">
                          {note.pinned && <Pin className="w-3.5 h-3.5 text-[#E85627] shrink-0" />}
                          {note.locked && <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
                          <span className="truncate">
                            {note.title || (note.type === 'checklist' ? 'Checklist' : 'Ghi chú')}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditNote(note)}
                            className="p-1 text-slate-400 hover:text-slate-800 cursor-pointer"
                            title="Sửa"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => softDeleteNote(note.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Xóa vào Thùng rác"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {isLockedHidden ? (
                        <button
                          type="button"
                          onClick={() => setPinPrompt({ mode: 'unlock', noteId: note.id })}
                          className="mt-3 w-full py-3 rounded-lg bg-slate-900/5 hover:bg-slate-900/10 text-slate-600 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          <span>🔒 Ghi chú riêng tư · Bấm nhập PIN</span>
                        </button>
                      ) : note.type === 'checklist' ? (
                        <div className="mt-2 space-y-1.5">
                          {note.checklist.length === 0 ? (
                            <span className="text-[11px] text-slate-400">(Checklist trống)</span>
                          ) : (
                            note.checklist.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => toggleChecklistRowOnCard(note.id, item.id)}
                                className="w-full flex items-start gap-2 text-left text-xs cursor-pointer"
                              >
                                {item.done ? (
                                  <CheckSquare className="w-3.5 h-3.5 text-[#E85627] shrink-0 mt-0.5" />
                                ) : (
                                  <Square className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                                )}
                                <span className={item.done ? 'line-through text-slate-400' : 'text-slate-700'}>
                                  {item.text}
                                </span>
                              </button>
                            ))
                          )}
                        </div>
                      ) : (
                        <p className="mt-2 text-xs text-slate-700 whitespace-pre-wrap break-words leading-relaxed">
                          {note.content}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DEADLINES */}
      {subTab === 'deadlines' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800">Đếm ngược Deadline</h2>
            <button
              type="button"
              onClick={() => setShowDeadlineForm((v) => !v)}
              className="px-3 py-1.5 bg-gradient-to-r from-[#E85627] to-[#F79A2E] text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm hạn chót</span>
            </button>
          </div>

          {showDeadlineForm && (
            <form
              onSubmit={handleAddDeadline}
              className="bg-white rounded-xl border border-[#FAD4C5] p-3.5 space-y-2.5 shadow-xs"
            >
              <input
                type="text"
                required
                value={dlTitle}
                onChange={(e) => setDlTitle(e.target.value)}
                placeholder="Tên việc / Kỳ thi (VD: Thi cuối kỳ Giải tích)"
                className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#E85627]"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={dlSubject}
                  onChange={(e) => setDlSubject(e.target.value)}
                  placeholder="Môn học / Nhãn (tùy chọn)"
                  className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#E85627]"
                />
                <input
                  type="datetime-local"
                  required
                  value={dlDueDate}
                  onChange={(e) => setDlDueDate(e.target.value)}
                  className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#E85627]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowDeadlineForm(false)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-bold text-white bg-[#E85627] rounded-lg cursor-pointer"
                >
                  Lưu Deadline
                </button>
              </div>
            </form>
          )}

          {activeDeadlines.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              Chưa có deadline nào. Thêm ngày thi hoặc bài tập để đếm ngược tự động.
            </div>
          ) : (
            <div className="space-y-2">
              {activeDeadlines.map((dl) => {
                const diffDays = getDayDiffFromToday(dl.dueDate.slice(0, 10));
                const badgeText = dl.completed
                  ? 'Đã xong'
                  : diffDays === 0
                  ? 'Hôm nay'
                  : diffDays > 0
                  ? `Còn ${diffDays} ngày`
                  : `Quá hạn ${Math.abs(diffDays)} ngày`;
                const badgeStyle = dl.completed
                  ? 'bg-emerald-50 text-emerald-700'
                  : diffDays <= 1
                  ? 'bg-rose-50 text-rose-700'
                  : 'bg-[#FFF3EE] text-[#C94218]';

                return (
                  <div
                    key={dl.id}
                    className="bg-white rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2.5"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateDeadlines(
                          deadlines.map((d) =>
                            d.id === dl.id ? { ...d, completed: !d.completed } : d
                          )
                        )
                      }
                      className="flex items-start gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      {dl.completed ? (
                        <CheckSquare className="w-4 h-4 text-[#E85627] shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div
                          className={`text-sm font-bold truncate ${
                            dl.completed ? 'line-through text-slate-400' : 'text-slate-900'
                          }`}
                        >
                          {dl.title}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {dl.subject ? `${dl.subject} · ` : ''}
                          {dl.dueDate.replace('T', ' ')}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${badgeStyle}`}>
                        {badgeText}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateDeadlines(
                            deadlines.map((d) =>
                              d.id === dl.id ? { ...d, deletedAt: Date.now() } : d
                            )
                          )
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Xóa"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CALENDAR & LUNAR HOLIDAYS */}
      {subTab === 'calendar' && (
        <div className="space-y-3">
          {/* Upcoming Vietnamese Festivals Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {upcomingFestivals.map((fest) => (
              <div
                key={`${fest.date}-${fest.name}`}
                className="bg-white rounded-xl border border-slate-200 p-2.5"
              >
                <div className="text-xs font-bold text-slate-900 truncate">
                  {fest.icon} {fest.name}
                </div>
                <div className="text-[11px] text-[#E85627] font-semibold mt-0.5 font-mono-num">
                  {fest.daysLeft === 0 ? 'Hôm nay 🎉' : `Còn ${fest.daysLeft} ngày`} · {fest.date.slice(5).split('-').reverse().join('/')}
                </div>
              </div>
            ))}
          </div>

          {/* Month Calendar */}
          <div className="bg-white rounded-xl border border-slate-200 p-3.5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setViewMonth(new Date(year, month - 1, 1))}
                  className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
                  aria-label="Tháng trước"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-sm font-bold text-slate-900 min-w-[110px] text-center">
                  Tháng {month + 1}/{year}
                </span>
                <button
                  type="button"
                  onClick={() => setViewMonth(new Date(year, month + 1, 1))}
                  className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
                  aria-label="Tháng sau"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    setViewMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                    setSelectedIso(toIsoDate(now));
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Hôm nay
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEvDate(selectedIso);
                    setShowEventForm((v) => !v);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#E85627] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Sự kiện</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400 mb-1">
              {WEEKDAYS.map((w) => (
                <div key={w}>{w}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: startOffset }).map((_, i) => (
                <div key={`empty-${i}`} className="h-10" />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const day = idx + 1;
                const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const hols = getHolidaysForDate(iso);
                const dayEvents = activeEvents.filter((ev) =>
                  ev.repeatYearly ? ev.date.slice(5) === iso.slice(5) : ev.date === iso
                );
                const isToday = iso === todayIso;
                const isSelected = iso === selectedIso;

                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => setSelectedIso(iso)}
                    className={`h-10 rounded-lg flex flex-col items-center justify-center relative text-xs font-semibold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#E85627] text-white shadow-xs'
                        : isToday
                        ? 'bg-[#FFF3EE] text-[#E85627] border border-[#FAD4C5]'
                        : 'hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <span className="font-mono-num leading-none">{day}</span>
                    {(hols.length > 0 || dayEvents.length > 0) && (
                      <span className="text-[9px] leading-none mt-0.5">
                        {hols[0]?.icon || dayEvents[0]?.icon || '•'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Date Details */}
          <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2.5">
            <div className="text-xs font-bold text-slate-700">
              Ngày {selectedIso.split('-').reverse().join('/')}
            </div>
            {selectedHolidays.length === 0 && selectedEvents.length === 0 ? (
              <div className="text-xs text-slate-400">Không có sự kiện hoặc ngày lễ.</div>
            ) : (
              <div className="space-y-2">
                {selectedHolidays.map((h) => (
                  <div
                    key={h.name}
                    className="p-2.5 rounded-lg bg-[#FFF8EB] border border-[#FDE2B8] text-xs font-bold text-[#C94218] flex items-center gap-2"
                  >
                    <span>{h.icon}</span>
                    <span>{h.name}</span>
                  </div>
                ))}
                {selectedEvents.map((ev) => {
                  const diff = getDayDiffFromToday(ev.date, ev.repeatYearly);
                  const diffLabel =
                    diff === 0
                      ? 'Hôm nay 🎉'
                      : ev.mode === 'countup' || diff < 0
                      ? `Đã ${Math.abs(diff)} ngày`
                      : `Còn ${diff} ngày nữa`;
                  return (
                    <div
                      key={ev.id}
                      className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {ev.icon || '🎉'} {ev.title}
                        </div>
                        <div className="text-[11px] text-[#E85627] font-semibold">
                          {diffLabel} {ev.repeatYearly ? '· Hằng năm' : ''}
                        </div>
                        {ev.note && <div className="text-[11px] text-slate-500">{ev.note}</div>}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => downloadIcsEvent(ev.title, ev.date, ev.note)}
                          className="p-1.5 text-slate-500 hover:text-[#E85627] rounded cursor-pointer"
                          title="Lưu vào Lịch iPhone (.ics)"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateEvents(
                              events.map((item) =>
                                item.id === ev.id ? { ...item, deletedAt: Date.now() } : item
                              )
                            )
                          }
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                          title="Xóa sự kiện"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {showEventForm && (
            <form
              onSubmit={handleAddEvent}
              className="bg-white rounded-xl border border-[#FAD4C5] p-3.5 space-y-2.5 shadow-xs"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={evIcon}
                  onChange={(e) => setEvIcon(e.target.value)}
                  className="w-11 text-center py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                  maxLength={2}
                />
                <input
                  type="text"
                  required
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="Tên sự kiện (VD: Sinh nhật, Đi chơi...)"
                  className="flex-1 px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#E85627]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="date"
                  required
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
                <select
                  value={evMode}
                  onChange={(e) => setEvMode(e.target.value as 'countdown' | 'countup')}
                  className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <option value="countdown">Đếm ngược tới ngày</option>
                  <option value="countup">Đếm xuôi đã qua</option>
                </select>
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={evRepeat}
                    onChange={(e) => setEvRepeat(e.target.checked)}
                    className="accent-[#E85627]"
                  />
                  <span>Lặp hằng năm</span>
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowEventForm(false)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-bold text-white bg-[#E85627] rounded-lg cursor-pointer"
                  >
                    Lưu sự kiện
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}

      {/* PIN Modal */}
      {pinPrompt && (
        <PinModal
          title={
            pinPrompt.mode === 'create-pin'
              ? 'Đặt mã PIN 4 số'
              : 'Nhập mã PIN 4 số'
          }
          subtitle={
            pinPrompt.mode === 'create-pin'
              ? 'Bảo vệ các ghi chú riêng tư trên máy'
              : 'Mở khóa ghi chú riêng tư'
          }
          onConfirm={(entered) => {
            if (pinPrompt.mode === 'create-pin') {
              onSetPin(entered);
              setNoteLocked(true);
              setPinPrompt(null);
              return true;
            }
            if (entered === pinHash && pinPrompt.noteId) {
              setUnlockedNoteIds((prev) => ({ ...prev, [pinPrompt.noteId!]: true }));
              setPinPrompt(null);
              return true;
            }
            return false;
          }}
          onClose={() => setPinPrompt(null)}
        />
      )}
    </div>
  );
};
