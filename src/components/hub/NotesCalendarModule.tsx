import React, { useState, useRef, useEffect } from 'react';
import { flushSync } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  StickyNote,
  Clock,
  CalendarDays,
  Plus,
  Pin,
  Lock,
  Unlock,
  Trash2,
  Check,
  CheckSquare,
  Square,
  ChevronLeft,
  ChevronRight,
  CalendarPlus,
  Edit3,
  AlertTriangle,
  CheckCircle2,
  Save,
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
import {
  DateTimePickerField,
  formatDateDisplayVN,
  formatDateTimeDisplayVN,
} from '../DateTimePickerField';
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
const MAX_CHECKLIST_ITEMS = 200;
const MAX_CHECKLIST_TEXT = 500;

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
  const [expandedListType, setExpandedListType] = useState<'note' | 'checklist' | null>(null);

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

  // --- Inline Checklist State (direct add/edit on card) ---
  const [addingNoteId, setAddingNoteId] = useState<string | null>(null);
  const [addingText, setAddingText] = useState('');
  const [editingRow, setEditingRow] = useState<{ noteId: string; itemId: string } | null>(null);
  const [editingRowText, setEditingRowText] = useState('');
  const [recentInlineIds, setRecentInlineIds] = useState<Record<string, boolean>>({});
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const onUpdateNotesRef = useRef(onUpdateNotes);
  onUpdateNotesRef.current = onUpdateNotes;
  const addingNoteIdRef = useRef<string | null>(null);
  const addingTextRef = useRef('');
  const editingRowRef = useRef<{ noteId: string; itemId: string } | null>(null);
  const editingRowTextRef = useRef('');
  const skipAddBlurRef = useRef(false);
  const skipEditBlurRef = useRef(false);
  const addingInputRef = useRef<HTMLInputElement | null>(null);
  const editingInputRef = useRef<HTMLInputElement | null>(null);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const saveToastTimerRef = useRef<number | null>(null);

  const showSaveToast = (message: string) => {
    setSaveToast(message);
    if (saveToastTimerRef.current) {
      window.clearTimeout(saveToastTimerRef.current);
    }
    saveToastTimerRef.current = window.setTimeout(() => {
      setSaveToast(null);
      saveToastTimerRef.current = null;
    }, 2400);
  };

  useEffect(() => {
    return () => {
      if (saveToastTimerRef.current) {
        window.clearTimeout(saveToastTimerRef.current);
      }
    };
  }, []);

  const applyNotesUpdate = (updater: (current: NoteItem[]) => NoteItem[] | null) => {
    const next = updater(notesRef.current);
    if (!next) return;
    notesRef.current = next;
    onUpdateNotesRef.current(next);
  };

  const commitAddingRow = (noteId: string, keepOpen: boolean) => {
    if (addingNoteIdRef.current !== noteId) return;
    const trimmed = addingTextRef.current.trim().slice(0, MAX_CHECKLIST_TEXT);
    const targetNote = notesRef.current.find((n) => n.id === noteId);
    if (!trimmed || !targetNote || targetNote.checklist.length >= MAX_CHECKLIST_ITEMS) {
      addingNoteIdRef.current = null;
      addingTextRef.current = '';
      setAddingNoteId(null);
      setAddingText('');
      return;
    }

    const newId = 'c_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const now = new Date().toISOString();
    const canStayOpen = keepOpen && targetNote.checklist.length + 1 < MAX_CHECKLIST_ITEMS;
    const appendRow = () => {
      applyNotesUpdate((curr) =>
        curr.map((n) =>
          n.id === noteId && n.checklist.length < MAX_CHECKLIST_ITEMS
            ? {
                ...n,
                checklist: [...n.checklist, { id: newId, text: trimmed, done: false }],
                updatedAt: now,
              }
            : n
        )
      );
      setRecentInlineIds((prev) => ({ ...prev, [newId]: true }));
    };

    if (canStayOpen) {
      skipAddBlurRef.current = true;
      addingTextRef.current = '';
      flushSync(() => {
        appendRow();
        setAddingText('');
      });
      const el = addingInputRef.current;
      if (el) {
        if (document.activeElement !== el) {
          el.focus({ preventScroll: true });
        }
        const rect = el.getBoundingClientRect();
        const viewBottom = window.visualViewport?.height ?? window.innerHeight;
        if (rect.bottom > viewBottom - 16 || rect.top < 16) {
          el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
      }
      skipAddBlurRef.current = false;
    } else {
      addingNoteIdRef.current = null;
      addingTextRef.current = '';
      appendRow();
      setAddingNoteId(null);
      setAddingText('');
    }
  };

  const cancelAddingRow = () => {
    skipAddBlurRef.current = true;
    addingNoteIdRef.current = null;
    addingTextRef.current = '';
    setAddingNoteId(null);
    setAddingText('');
  };

  const commitEditingRow = (noteId: string, itemId: string) => {
    const active = editingRowRef.current;
    if (!active || active.noteId !== noteId || active.itemId !== itemId) return;
    const trimmed = editingRowTextRef.current.trim().slice(0, MAX_CHECKLIST_TEXT);
    editingRowRef.current = null;
    editingRowTextRef.current = '';
    setEditingRow(null);
    setEditingRowText('');

    applyNotesUpdate((curr) => {
      const targetNote = curr.find((n) => n.id === noteId);
      const targetItem = targetNote?.checklist.find((c) => c.id === itemId);
      if (!targetNote || !targetItem || trimmed === targetItem.text) return null;
      const now = new Date().toISOString();
      return curr.map((n) =>
        n.id === noteId
          ? {
              ...n,
              checklist:
                trimmed === ''
                  ? n.checklist.filter((c) => c.id !== itemId)
                  : n.checklist.map((c) => (c.id === itemId ? { ...c, text: trimmed } : c)),
              updatedAt: now,
            }
          : n
      );
    });
  };

  const cancelEditingRow = () => {
    skipEditBlurRef.current = true;
    editingRowRef.current = null;
    editingRowTextRef.current = '';
    setEditingRow(null);
    setEditingRowText('');
  };

  const flushInlineChecklistDrafts = () => {
    if (addingNoteIdRef.current) {
      commitAddingRow(addingNoteIdRef.current, false);
    }
    if (editingRowRef.current) {
      commitEditingRow(editingRowRef.current.noteId, editingRowRef.current.itemId);
    }
  };

  const startAddingRow = (noteId: string) => {
    if (addingNoteIdRef.current === noteId) return;
    const targetNote = notesRef.current.find((n) => n.id === noteId);
    if (!targetNote || targetNote.checklist.length >= MAX_CHECKLIST_ITEMS) return;

    skipAddBlurRef.current = true;
    skipEditBlurRef.current = true;
    flushSync(() => {
      if (addingNoteIdRef.current) {
        commitAddingRow(addingNoteIdRef.current, false);
      }
      if (editingRowRef.current) {
        commitEditingRow(editingRowRef.current.noteId, editingRowRef.current.itemId);
      }
      addingNoteIdRef.current = noteId;
      addingTextRef.current = '';
      setAddingNoteId(noteId);
      setAddingText('');
    });
    const el = addingInputRef.current;
    el?.focus({ preventScroll: true });
    skipAddBlurRef.current = false;
    skipEditBlurRef.current = false;
  };

  const startEditingRow = (noteId: string, itemId: string, currentText: string) => {
    if (
      editingRowRef.current?.noteId === noteId &&
      editingRowRef.current?.itemId === itemId
    ) {
      return;
    }
    skipAddBlurRef.current = true;
    skipEditBlurRef.current = true;
    flushSync(() => {
      if (addingNoteIdRef.current) {
        commitAddingRow(addingNoteIdRef.current, false);
      }
      if (editingRowRef.current) {
        commitEditingRow(editingRowRef.current.noteId, editingRowRef.current.itemId);
      }
      const latestText =
        notesRef.current.find((n) => n.id === noteId)?.checklist.find((c) => c.id === itemId)
          ?.text ?? currentText;
      editingRowRef.current = { noteId, itemId };
      editingRowTextRef.current = latestText;
      setEditingRow({ noteId, itemId });
      setEditingRowText(latestText);
    });
    const el = editingInputRef.current;
    if (el) {
      el.focus({ preventScroll: true });
      const len = el.value.length;
      el.setSelectionRange(len, len);
    }
    skipAddBlurRef.current = false;
    skipEditBlurRef.current = false;
  };

  const flushInlineDraftsRef = useRef(flushInlineChecklistDrafts);
  flushInlineDraftsRef.current = flushInlineChecklistDrafts;
  const saveModalDraftRef = useRef<(opts: { close: boolean; notify?: boolean }) => void>(() => {});
  const showNoteFormRef = useRef(showNoteForm);
  showNoteFormRef.current = showNoteForm;
  const pinPromptRef = useRef(pinPrompt);
  pinPromptRef.current = pinPrompt;

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushInlineDraftsRef.current();
        if (showNoteFormRef.current && !pinPromptRef.current) {
          saveModalDraftRef.current({ close: false, notify: false });
        }
      }
    };
    const handlePageHide = () => {
      flushInlineDraftsRef.current();
      if (showNoteFormRef.current && !pinPromptRef.current) {
        saveModalDraftRef.current({ close: false, notify: false });
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, []);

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

  useEffect(() => {
    if (!showNoteForm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !pinPrompt) {
        saveModalDraftRef.current({ close: true, notify: true });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showNoteForm, pinPrompt]);

  // --- Deadlines State ---
  const [showDeadlineForm, setShowDeadlineForm] = useState(false);
  const [dlTitle, setDlTitle] = useState('');
  const [dlSubject, setDlSubject] = useState('');
  const [dlDueDate, setDlDueDate] = useState('');
  const [dlError, setDlError] = useState<string | null>(null);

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
  const [evError, setEvError] = useState<string | null>(null);

  const activeNotes = notes
    .filter((n) => !n.deletedAt)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));

  const textNotes = activeNotes.filter((n) => n.type === 'note');
  const checklistNotes = activeNotes.filter((n) => n.type === 'checklist');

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

  const openCreateNote = (type: 'note' | 'checklist') => {
    setEditingNoteId(null);
    setNoteTitle('');
    setNoteType(type);
    setNoteContent('');
    setNoteChecklist([{ id: 'c_' + Date.now(), text: '', done: false }]);
    setNoteColor('default');
    setNotePinned(false);
    setNoteLocked(false);
    setShowNoteForm(true);
  };

  const openEditNote = (note: NoteItem) => {
    flushInlineChecklistDrafts();
    const latest = notesRef.current.find((n) => n.id === note.id) ?? note;
    if (latest.locked && !unlockedNoteIds[latest.id]) {
      setPinPrompt({ mode: 'unlock', noteId: latest.id });
      return;
    }
    setEditingNoteId(latest.id);
    setNoteTitle(latest.title);
    setNoteType(latest.type);
    setNoteContent(latest.content);
    setNoteChecklist(
      latest.checklist.length > 0
        ? latest.checklist
        : [{ id: 'c_' + Date.now(), text: '', done: false }]
    );
    setNoteColor(latest.color);
    setNotePinned(latest.pinned);
    setNoteLocked(latest.locked);
    setShowNoteForm(true);
  };

  const persistNoteDraft = (opts: { close: boolean; notify?: boolean; requireContent?: boolean }) => {
    const trimmedTitle = noteTitle.trim();
    const cleanedChecklist = noteChecklist
      .map((c) => ({ ...c, text: c.text.trim() }))
      .filter((c) => c.text !== '');
    const hasContent =
      Boolean(trimmedTitle) ||
      Boolean(noteContent.trim()) ||
      cleanedChecklist.length > 0;

    if (noteLocked && !pinHash) {
      if (opts.close) {
        setPinPrompt({ mode: 'create-pin' });
      }
      return;
    }

    if (!editingNoteId && !hasContent) {
      if (opts.close) {
        resetNoteForm();
      }
      return;
    }

    const now = new Date().toISOString();
    let didMutate = false;

    if (editingNoteId) {
      const existing = notesRef.current.find((n) => n.id === editingNoteId);
      const changed =
        !existing ||
        existing.title !== trimmedTitle ||
        existing.type !== noteType ||
        existing.content !== noteContent ||
        existing.color !== noteColor ||
        existing.pinned !== notePinned ||
        existing.locked !== noteLocked ||
        JSON.stringify(existing.checklist) !== JSON.stringify(cleanedChecklist);

      if (changed) {
        didMutate = true;
        applyNotesUpdate((curr) =>
          curr.map((n) =>
            n.id === editingNoteId
              ? {
                  ...n,
                  title: trimmedTitle,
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
      }
    } else {
      const newId = 'note_' + Date.now();
      const item: NoteItem = {
        id: newId,
        title: trimmedTitle,
        type: noteType,
        content: noteContent,
        checklist: cleanedChecklist,
        color: noteColor,
        pinned: notePinned,
        locked: noteLocked,
        createdAt: now,
        updatedAt: now,
      };
      didMutate = true;
      applyNotesUpdate((curr) => [item, ...curr]);
      if (!opts.close) {
        setEditingNoteId(newId);
      }
    }

    if (opts.close) {
      resetNoteForm();
    }
    if (opts.notify && didMutate) {
      showSaveToast(noteType === 'checklist' ? 'Đã lưu checklist' : 'Đã lưu ghi chú');
    }
  };

  saveModalDraftRef.current = persistNoteDraft;

  const handleDismissNoteForm = () => {
    persistNoteDraft({ close: true, notify: true });
  };

  const handleSaveNote = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    persistNoteDraft({ close: true, notify: true });
  };

  const toggleChecklistRowOnCard = (noteId: string, itemId: string) => {
    applyNotesUpdate((curr) =>
      curr.map((n) =>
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

  const deleteChecklistRowOnCard = (noteId: string, itemId: string) => {
    if (
      editingRowRef.current &&
      editingRowRef.current.noteId === noteId &&
      editingRowRef.current.itemId === itemId
    ) {
      skipEditBlurRef.current = true;
      editingRowRef.current = null;
      editingRowTextRef.current = '';
      setEditingRow(null);
      setEditingRowText('');
    }
    applyNotesUpdate((curr) => {
      const targetNote = curr.find((n) => n.id === noteId);
      if (!targetNote || !targetNote.checklist.some((c) => c.id === itemId)) return null;
      return curr.map((n) =>
        n.id === noteId
          ? {
              ...n,
              checklist: n.checklist.filter((c) => c.id !== itemId),
              updatedAt: new Date().toISOString(),
            }
          : n
      );
    });
  };

  const softDeleteNote = (id: string) => {
    applyNotesUpdate((curr) => curr.map((n) => (n.id === id ? { ...n, deletedAt: Date.now() } : n)));
  };

  // --- Deadline Handlers ---
  const handleAddDeadline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dlTitle.trim()) {
      setDlError('Vui lòng nhập tên việc.');
      return;
    }
    if (!dlDueDate) {
      setDlError('Vui lòng chọn hạn chót.');
      return;
    }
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
    setDlError(null);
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
    if (!evTitle.trim()) {
      setEvError('Vui lòng nhập tên sự kiện.');
      return;
    }
    if (!evDate) {
      setEvError('Vui lòng chọn ngày sự kiện.');
      return;
    }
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
    setEvError(null);
    setShowEventForm(false);
  };

  const selectedHolidays = getHolidaysForDate(selectedIso);
  const selectedEvents = activeEvents.filter((ev) => {
    if (ev.repeatYearly) return ev.date.slice(5) === selectedIso.slice(5);
    return ev.date === selectedIso;
  });

  const isNotesExpanded = subTab === 'notes' && expandedListType !== null;
  const expandedItems = expandedListType === 'checklist' ? checklistNotes : textNotes;

  const renderNoteCard = (note: NoteItem, variant: 'slide' | 'full', totalCount: number) => {
    const isLockedHidden = note.locked && !unlockedNoteIds[note.id];
    const isSlide = variant === 'slide';
    const baseChecklist = isSlide ? note.checklist.slice(0, 4) : note.checklist;
    const extraRecentChecklist = isSlide
      ? note.checklist.slice(4).filter((c) => recentInlineIds[c.id])
      : [];
    const remainingChecklist = isSlide
      ? Math.max(0, note.checklist.length - baseChecklist.length - extraRecentChecklist.length)
      : 0;
    const isAddingHere = addingNoteId === note.id;
    const isInteractiveChecklistCard = note.type === 'checklist' && !isLockedHidden;
    const doneCount = note.checklist.filter((c) => c.done).length;
    const widthClass = isSlide
      ? totalCount === 1
        ? 'w-full sm:w-[340px] shrink-0 snap-start'
        : 'w-[82%] sm:w-[310px] shrink-0 snap-start'
      : 'w-full';

    const renderChecklistRow = (item: NoteItem['checklist'][number]) => {
      const isEditingThis = editingRow?.noteId === note.id && editingRow.itemId === item.id;
      return (
        <div key={item.id} className="w-full flex items-start gap-1 text-left">
          <button
            type="button"
            role="checkbox"
            aria-checked={item.done}
            onClick={() => toggleChecklistRowOnCard(note.id, item.id)}
            aria-label={item.done ? 'Bỏ đánh dấu hoàn thành' : 'Đánh dấu hoàn thành'}
            className="shrink-0 w-9 h-9 -ml-2 -mr-1.5 -my-[5px] flex items-center justify-center cursor-pointer [-webkit-tap-highlight-color:transparent]"
          >
            <span
              className={`w-5 h-5 rounded-[6px] border-2 flex items-center justify-center transition-colors ${
                item.done
                  ? 'bg-brand-primary border-brand-primary text-white shadow-2xs'
                  : 'bg-white border-slate-400 hover:border-brand-primary'
              }`}
            >
              {item.done && <Check className="w-3.5 h-3.5 stroke-[3]" />}
            </span>
          </button>
          {isEditingThis ? (
            <input
              key={`edit-${item.id}`}
              ref={editingInputRef}
              type="text"
              enterKeyHint="done"
              maxLength={MAX_CHECKLIST_TEXT}
              value={editingRowText}
              onChange={(e) => {
                editingRowTextRef.current = e.target.value;
                setEditingRowText(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  cancelEditingRow();
                  return;
                }
                if (
                  (e.key === 'Enter' || e.keyCode === 13) &&
                  !e.nativeEvent.isComposing &&
                  e.keyCode !== 229
                ) {
                  e.preventDefault();
                  skipEditBlurRef.current = true;
                  commitEditingRow(note.id, item.id);
                }
              }}
              onBlur={() => {
                if (skipEditBlurRef.current) {
                  skipEditBlurRef.current = false;
                  return;
                }
                commitEditingRow(note.id, item.id);
              }}
              placeholder="Nhập nội dung..."
              className="flex-1 min-w-0 h-[26px] text-[13px] leading-5 py-0.5 px-1.5 rounded-md border border-brand-primary/70 bg-white text-slate-800 focus:outline-none select-text appearance-none placeholder:text-slate-400"
            />
          ) : (
            <button
              type="button"
              onMouseDown={(e) => {
                if (editingRowRef.current || addingNoteIdRef.current) e.preventDefault();
              }}
              onClick={() => startEditingRow(note.id, item.id, item.text)}
              className={`flex-1 min-w-0 min-h-[26px] text-left break-words text-[13px] leading-5 py-0.5 px-1.5 rounded-md border border-transparent cursor-text sm:hover:bg-slate-900/5 [-webkit-tap-highlight-color:transparent] ${
                item.done ? 'line-through text-slate-400' : 'text-slate-700'
              }`}
            >
              {item.text}
            </button>
          )}
          {isEditingThis && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                skipEditBlurRef.current = true;
                commitEditingRow(note.id, item.id);
              }}
              aria-label="Lưu dòng"
              title="Lưu dòng"
              className="shrink-0 w-7 h-7 -my-px rounded-lg flex items-center justify-center text-emerald-600 hover:bg-emerald-50 cursor-pointer transition-colors [-webkit-tap-highlight-color:transparent]"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
            </button>
          )}
          <button
            type="button"
            onMouseDown={(e) => {
              if (editingRowRef.current || addingNoteIdRef.current) e.preventDefault();
            }}
            onClick={() => deleteChecklistRowOnCard(note.id, item.id)}
            aria-label="Xóa dòng"
            title="Xóa dòng"
            className={`shrink-0 w-7 h-7 -mr-1.5 -my-px rounded-lg flex items-center justify-center cursor-pointer transition-colors [-webkit-tap-highlight-color:transparent] ${
              isEditingThis
                ? 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                : 'text-slate-400/75 hover:text-rose-500 hover:bg-rose-50 active:text-rose-600 active:bg-rose-50'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      );
    };

    return (
      <div
        key={note.id}
        role="button"
        tabIndex={0}
        onClick={() => openEditNote(note)}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openEditNote(note);
          }
        }}
        className={`${widthClass} rounded-2xl border p-3.5 flex flex-col justify-between gap-2.5 shadow-xs hover:border-brand-border transition-colors cursor-pointer text-left [-webkit-tap-highlight-color:transparent] ${
          isSlide
            ? `min-h-[148px] select-none ${isInteractiveChecklistCard ? '' : 'active:scale-[0.99]'}`
            : ''
        } ${COLOR_STYLES[note.color]}`}
      >
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="font-bold text-sm text-slate-900 flex items-center gap-1.5 min-w-0">
              {note.pinned && <Pin className="w-3.5 h-3.5 text-brand-primary shrink-0" />}
              {note.locked && <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
              <span className="truncate">
                {note.title || (note.type === 'checklist' ? 'Checklist' : 'Ghi chú')}
              </span>
            </div>
            <div
              className="flex items-center -mr-1.5 -mt-1 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => openEditNote(note)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-900/5 transition-colors cursor-pointer"
                title="Sửa"
                aria-label="Sửa"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => softDeleteNote(note.id)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                title="Xóa vào Thùng rác"
                aria-label="Xóa"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {isLockedHidden ? (
            <div className="mt-2.5 w-full py-3 rounded-xl bg-slate-900/5 text-slate-600 text-xs font-semibold flex items-center justify-center gap-1.5">
              <Unlock className="w-3.5 h-3.5 text-slate-500" />
              <span>Bấm nhập PIN để mở</span>
            </div>
          ) : note.type === 'checklist' ? (
            <div
              className="mt-2.5 space-y-2.5"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              {note.checklist.length === 0 ? (
                !isAddingHere && <span className="block text-xs text-slate-400">Chưa có mục nào</span>
              ) : (
                <>
                  {baseChecklist.map(renderChecklistRow)}
                  {remainingChecklist > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setExpandedListType('checklist');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="block w-fit text-left text-xs font-semibold text-slate-500 hover:text-brand-primary pl-8 pt-0.5 pb-0.5 cursor-pointer transition-colors [-webkit-tap-highlight-color:transparent]"
                    >
                      +{remainingChecklist} mục khác
                    </button>
                  )}
                  {extraRecentChecklist.map(renderChecklistRow)}
                </>
              )}
              <div className={remainingChecklist > 0 && extraRecentChecklist.length === 0 ? 'pt-2' : 'pt-1'}>
                {isAddingHere ? (
                  <div className="w-full flex items-start gap-1">
                    <span className="shrink-0 w-9 h-9 -ml-2 -mr-1.5 -my-[5px] flex items-center justify-center">
                      <span className="w-5 h-5 rounded-[6px] border-2 border-dashed border-slate-300 bg-white/70" />
                    </span>
                    <input
                      key={`add-${note.id}`}
                      ref={addingInputRef}
                      type="text"
                      enterKeyHint="next"
                      maxLength={MAX_CHECKLIST_TEXT}
                      value={addingText}
                      onChange={(e) => {
                        addingTextRef.current = e.target.value;
                        setAddingText(e.target.value);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.preventDefault();
                          cancelAddingRow();
                          return;
                        }
                        if (
                          (e.key === 'Enter' || e.keyCode === 13) &&
                          !e.nativeEvent.isComposing &&
                          e.keyCode !== 229
                        ) {
                          e.preventDefault();
                          if (addingTextRef.current.trim()) {
                            commitAddingRow(note.id, true);
                          } else {
                            skipAddBlurRef.current = true;
                            commitAddingRow(note.id, false);
                          }
                        }
                      }}
                      onBlur={() => {
                        if (skipAddBlurRef.current) {
                          skipAddBlurRef.current = false;
                          return;
                        }
                        commitAddingRow(note.id, false);
                      }}
                      placeholder="Nhập mục mới..."
                      className="flex-1 min-w-0 h-[26px] text-[13px] leading-5 py-0.5 px-1.5 rounded-md border border-brand-primary/70 bg-white text-slate-800 focus:outline-none select-text appearance-none placeholder:text-slate-400"
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        skipAddBlurRef.current = true;
                        commitAddingRow(note.id, false);
                      }}
                      aria-label="Lưu dòng"
                      title="Lưu dòng"
                      className="shrink-0 w-7 h-7 -my-px rounded-lg flex items-center justify-center text-emerald-600 hover:bg-emerald-50 cursor-pointer transition-colors [-webkit-tap-highlight-color:transparent]"
                    >
                      <Check className="w-4 h-4 stroke-[2.5]" />
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={cancelAddingRow}
                      aria-label="Hủy thêm dòng"
                      title="Hủy"
                      className="shrink-0 w-7 h-7 -mr-1.5 -my-px rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-900/5 cursor-pointer transition-colors [-webkit-tap-highlight-color:transparent]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : note.checklist.length < MAX_CHECKLIST_ITEMS ? (
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      if (editingRowRef.current || addingNoteIdRef.current) e.preventDefault();
                    }}
                    onClick={() => startAddingRow(note.id)}
                    className="h-8 px-2 -ml-2 text-xs font-bold text-brand-primary hover:bg-brand-soft rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors [-webkit-tap-highlight-color:transparent]"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>Thêm dòng</span>
                  </button>
                ) : (
                  <div className="text-[11px] font-medium text-slate-400">
                    Tối đa {MAX_CHECKLIST_ITEMS} mục
                  </div>
                )}
              </div>
            </div>
          ) : note.content.trim() ? (
            <p
              className={`mt-2 text-xs text-slate-700 whitespace-pre-wrap break-words leading-relaxed ${
                isSlide ? 'line-clamp-4' : ''
              }`}
            >
              {note.content}
            </p>
          ) : (
            <p className="mt-2 text-xs text-slate-400">Chưa có nội dung</p>
          )}
        </div>

        {/* Footer Cue */}
        <div className="pt-2 border-t border-slate-900/5 flex items-center justify-between gap-2 text-[11px]">
          <span className="text-slate-500 font-mono-num tabular-nums truncate">
            {note.type === 'checklist' && !isLockedHidden
              ? `${doneCount}/${note.checklist.length} xong`
              : formatDateDisplayVN(note.updatedAt)}
          </span>
          <span className="text-brand-primary font-semibold inline-flex items-center gap-0.5 shrink-0">
            {isLockedHidden ? 'Mở khóa' : 'Sửa'}
            <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {saveToast && (
        <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{saveToast}</span>
        </div>
      )}
      {/* Sub-navigation (hidden on Level 2 Notes/Checklist view) */}
      {!isNotesExpanded && (
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setSubTab('notes')}
            className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'notes'
                ? 'bg-white text-brand-primary shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <StickyNote className="w-3.5 h-3.5 shrink-0" />
            <span>Ghi chú ({activeNotes.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSubTab('deadlines');
              setExpandedListType(null);
            }}
            className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'deadlines'
                ? 'bg-white text-brand-primary shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>Deadline ({activeDeadlines.filter((d) => !d.completed).length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSubTab('calendar');
              setExpandedListType(null);
            }}
            className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'calendar'
                ? 'bg-white text-brand-primary shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5 shrink-0" />
            <span>Lịch & Lễ Tết</span>
          </button>
        </div>
      )}

      {/* TAB 1: NOTES & CHECKLIST (SPLIT INTO 2 SLIDE BLOCKS + LEVEL 2 LISTVIEW) */}
      {subTab === 'notes' && (
        <>
          {expandedListType === null ? (
            <div className="space-y-5">
              {/* Block 1: Ghi chú */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight flex items-center gap-1.5 min-w-0">
                      <StickyNote className="w-4 h-4 text-brand-primary shrink-0" />
                      <span className="truncate">Ghi chú</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => openCreateNote('note')}
                      aria-label="Thêm ghi chú"
                      title="Thêm ghi chú"
                      className="relative w-6 h-6 rounded-full bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover text-white flex items-center justify-center shadow-2xs transition-colors cursor-pointer shrink-0 after:content-[''] after:absolute after:-inset-2 [-webkit-tap-highlight-color:transparent]"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[2.75]" />
                    </button>
                  </div>

                  {textNotes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setExpandedListType('note');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="text-xs sm:text-sm font-semibold text-slate-500 hover:text-brand-primary inline-flex items-center gap-0.5 py-1 pl-2 pr-0.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 [-webkit-tap-highlight-color:transparent]"
                    >
                      <span>Xem thêm</span>
                      <ChevronRight className="w-4 h-4 shrink-0" />
                    </button>
                  )}
                </div>

                {textNotes.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-2.5">
                    <p className="text-xs font-medium text-slate-500">Chưa có ghi chú nào</p>
                    <button
                      type="button"
                      onClick={() => openCreateNote('note')}
                      className="h-9 px-3.5 bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover text-white rounded-xl text-xs font-bold inline-flex items-center gap-1 shadow-xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm ghi chú</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-pl-3 sm:scroll-pl-0 overscroll-x-contain no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 pb-1">
                    {textNotes.map((note) => renderNoteCard(note, 'slide', textNotes.length))}
                  </div>
                )}
              </div>

              {/* Block 2: Checklist */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight flex items-center gap-1.5 min-w-0">
                      <CheckSquare className="w-4 h-4 text-brand-primary shrink-0" />
                      <span className="truncate">Checklist</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => openCreateNote('checklist')}
                      aria-label="Thêm checklist"
                      title="Thêm checklist"
                      className="relative w-6 h-6 rounded-full bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover text-white flex items-center justify-center shadow-2xs transition-colors cursor-pointer shrink-0 after:content-[''] after:absolute after:-inset-2 [-webkit-tap-highlight-color:transparent]"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[2.75]" />
                    </button>
                  </div>

                  {checklistNotes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setExpandedListType('checklist');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="text-xs sm:text-sm font-semibold text-slate-500 hover:text-brand-primary inline-flex items-center gap-0.5 py-1 pl-2 pr-0.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 [-webkit-tap-highlight-color:transparent]"
                    >
                      <span>Xem thêm</span>
                      <ChevronRight className="w-4 h-4 shrink-0" />
                    </button>
                  )}
                </div>

                {checklistNotes.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-2.5">
                    <p className="text-xs font-medium text-slate-500">Chưa có checklist nào</p>
                    <button
                      type="button"
                      onClick={() => openCreateNote('checklist')}
                      className="h-9 px-3.5 bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover text-white rounded-xl text-xs font-bold inline-flex items-center gap-1 shadow-xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm checklist</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-pl-3 sm:scroll-pl-0 overscroll-x-contain no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 pb-1">
                    {checklistNotes.map((note) =>
                      renderNoteCard(note, 'slide', checklistNotes.length)
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* LEVEL 2: FULL LISTVIEW SCREEN */
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => setExpandedListType(null)}
                    aria-label="Quay lại"
                    className="w-10 h-10 -ml-1.5 rounded-xl flex items-center justify-center text-slate-700 hover:bg-white hover:border hover:border-slate-200 transition-colors cursor-pointer shrink-0"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <h2 className="text-base sm:text-xl font-bold text-slate-900 tracking-tight truncate">
                    {expandedListType === 'note' ? 'Ghi chú' : 'Checklist'}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => openCreateNote(expandedListType)}
                  className="h-10 px-3.5 bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover text-white rounded-xl text-xs font-bold inline-flex items-center gap-1 shadow-xs cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>{expandedListType === 'note' ? 'Thêm ghi chú' : 'Thêm checklist'}</span>
                </button>
              </div>

              {expandedItems.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 py-12 px-4 text-center space-y-3">
                  <p className="text-sm font-medium text-slate-500">
                    {expandedListType === 'note' ? 'Chưa có ghi chú nào' : 'Chưa có checklist nào'}
                  </p>
                  <button
                    type="button"
                    onClick={() => openCreateNote(expandedListType)}
                    className="h-10 px-4 bg-brand-soft hover:bg-brand-soft-hover text-brand-deep border border-brand-border rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{expandedListType === 'note' ? 'Thêm ghi chú' : 'Thêm checklist'}</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {expandedItems.map((note) =>
                    renderNoteCard(note, 'full', expandedItems.length)
                  )}
                </div>
              )}
            </div>
          )}

          {/* Create / Edit Note or Checklist Popup */}
          <AnimatePresence>
            {showNoteForm && (
              <div
                className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
                onClick={handleDismissNoteForm}
              >
                <motion.div
                  initial={{ y: 40, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 40, opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-4 pb-[max(16px,env(safe-area-inset-bottom))] flex flex-col max-h-[90dvh]"
                >
                  <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mb-3 sm:hidden shrink-0" />

                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 shrink-0">
                    <h3 className="text-base font-bold text-slate-900 truncate">
                      {editingNoteId
                        ? noteType === 'checklist'
                          ? 'Sửa checklist'
                          : 'Sửa ghi chú'
                        : noteType === 'checklist'
                        ? 'Thêm checklist'
                        : 'Thêm ghi chú'}
                    </h3>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSaveNote()}
                        className="h-9 px-3 rounded-xl bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shadow-xs transition-all whitespace-nowrap"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Lưu</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDismissNoteForm}
                        aria-label="Lưu và đóng"
                        title="Lưu và đóng"
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-400 pt-2 shrink-0">
                    Tự động lưu khi chạm ra ngoài · Bấm Hủy nếu không muốn lưu
                  </p>

                  <form
                    onSubmit={handleSaveNote}
                    className="flex flex-col min-h-0 flex-1 pt-2 space-y-3"
                  >
                    <div className="overflow-y-auto space-y-3 pr-0.5 flex-1">
                      <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                        <button
                          type="button"
                          onClick={() => setNoteType('note')}
                          className={`h-9 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                            noteType === 'note'
                              ? 'bg-white text-brand-primary shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Ghi chú
                        </button>
                        <button
                          type="button"
                          onClick={() => setNoteType('checklist')}
                          className={`h-9 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                            noteType === 'checklist'
                              ? 'bg-white text-brand-primary shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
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
                        placeholder={
                          noteType === 'checklist' ? 'Tiêu đề checklist...' : 'Tiêu đề ghi chú...'
                        }
                        className="w-full h-11 px-3.5 text-sm font-bold bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary placeholder:font-normal placeholder:text-slate-400"
                      />

                      {noteType === 'note' ? (
                        <textarea
                          rows={5}
                          value={noteContent}
                          onChange={(e) => setNoteContent(e.target.value)}
                          placeholder="Nội dung..."
                          className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary placeholder:text-slate-400"
                        />
                      ) : (
                        <div className="space-y-2">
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
                                    prev.map((r) =>
                                      r.id === row.id ? { ...r, text: e.target.value } : r
                                    )
                                  )
                                }
                                onKeyDown={(e) => {
                                  if (
                                    (e.key === 'Enter' || e.keyCode === 13) &&
                                    !e.nativeEvent.isComposing
                                  ) {
                                    e.preventDefault();
                                    insertChecklistRowAfter(idx);
                                  }
                                }}
                                placeholder={`Mục ${idx + 1}...`}
                                className="flex-1 h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary placeholder:text-slate-400"
                              />
                              {noteChecklist.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setNoteChecklist((prev) => prev.filter((r) => r.id !== row.id))
                                  }
                                  aria-label="Xóa dòng"
                                  className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => insertChecklistRowAfter(noteChecklist.length - 1)}
                            className="h-9 px-2.5 text-xs font-bold text-brand-primary hover:bg-brand-soft rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Plus className="w-4 h-4" /> Thêm dòng
                          </button>
                        </div>
                      )}

                      {/* Color, Pin & Lock Controls */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                        <div className="flex items-center gap-2">
                          {(
                            [
                              ['default', 'bg-slate-200', 'Mặc định'],
                              ['red', 'bg-rose-400', 'Đỏ'],
                              ['amber', 'bg-amber-400', 'Vàng'],
                              ['sky', 'bg-sky-400', 'Xanh'],
                            ] as [NoteColor, string, string][]
                          ).map(([c, bg, ariaLabel]) => (
                            <button
                              key={c}
                              type="button"
                              aria-label={ariaLabel}
                              onClick={() => setNoteColor(c)}
                              className={`w-6 h-6 rounded-full ${bg} cursor-pointer ${
                                noteColor === c ? 'ring-2 ring-offset-2 ring-brand-primary' : ''
                              }`}
                            />
                          ))}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setNotePinned((p) => !p)}
                            className={`h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                              notePinned
                                ? 'bg-brand-soft text-brand-primary border border-brand-border'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            <Pin className="w-3.5 h-3.5" /> Ghim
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
                            className={`h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                              noteLocked
                                ? 'bg-slate-900 text-brand-secondary'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            <Lock className="w-3.5 h-3.5" /> {noteLocked ? 'Đang khóa' : 'Khóa PIN'}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-3 border-t border-slate-100 shrink-0">
                      <button
                        type="button"
                        onClick={resetNoteForm}
                        className="flex-1 h-11 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer transition-colors"
                      >
                        Hủy
                      </button>
                      <button
                        type="submit"
                        className="flex-1 h-11 text-sm font-bold text-white bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover rounded-xl cursor-pointer shadow-xs transition-all"
                      >
                        Lưu
                      </button>
                    </div>
                  </form>
                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </>
      )}

      {/* TAB 2: DEADLINES */}
      {subTab === 'deadlines' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800">Đếm ngược Deadline</h2>
            <button
              type="button"
              onClick={() => {
                setDlError(null);
                setShowDeadlineForm((v) => !v);
              }}
              className="px-3 py-1.5 bg-gradient-to-r from-brand-primary to-brand-secondary text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm hạn chót</span>
            </button>
          </div>

          {showDeadlineForm && (
            <form
              onSubmit={handleAddDeadline}
              noValidate
              className="bg-white rounded-2xl border border-brand-border p-3.5 sm:p-4 space-y-3 shadow-xs"
            >
              <div>
                <label
                  htmlFor="deadline-title"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Tên việc <span className="text-brand-primary">*</span>
                </label>
                <input
                  id="deadline-title"
                  type="text"
                  required
                  value={dlTitle}
                  onChange={(e) => {
                    setDlTitle(e.target.value);
                    if (dlError) setDlError(null);
                  }}
                  placeholder="Nhập tên việc..."
                  className="w-full h-11 px-3.5 text-sm font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary placeholder:font-normal placeholder:text-slate-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="deadline-subject"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Môn học / Nhãn
                  </label>
                  <input
                    id="deadline-subject"
                    type="text"
                    value={dlSubject}
                    onChange={(e) => setDlSubject(e.target.value)}
                    placeholder="Nhập nhãn..."
                    className="w-full h-11 px-3.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary placeholder:text-slate-400"
                  />
                </div>

                <DateTimePickerField
                  id="deadline-due-date"
                  label="Hạn chót"
                  required
                  mode="datetime"
                  value={dlDueDate}
                  onChange={(val) => {
                    setDlDueDate(val);
                    if (dlError) setDlError(null);
                  }}
                  hasError={Boolean(dlError && !dlDueDate)}
                  placeholder="Chọn ngày giờ..."
                />
              </div>

              {dlError && (
                <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span>{dlError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setDlError(null);
                    setShowDeadlineForm(false);
                  }}
                  className="h-11 px-4 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="h-11 px-5 text-sm font-bold text-white bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover rounded-xl cursor-pointer shadow-xs transition-all"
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
                  : 'bg-brand-soft text-brand-deep';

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
                        <CheckSquare className="w-4 h-4 text-brand-primary shrink-0 mt-0.5" />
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
                        <div className="text-[11px] text-slate-500 truncate font-mono-num tabular-nums">
                          {dl.subject ? `${dl.subject} · ` : ''}
                          {formatDateTimeDisplayVN(dl.dueDate) || dl.dueDate.replace('T', ' ')}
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
                <div className="text-[11px] text-brand-primary font-semibold mt-0.5 font-mono-num">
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
                    setEvError(null);
                    setShowEventForm((v) => !v);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-brand-primary text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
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
                        ? 'bg-brand-primary text-white shadow-xs'
                        : isToday
                        ? 'bg-brand-soft text-brand-primary border border-brand-border'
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
                    className="p-2.5 rounded-lg bg-[#FFF8EB] border border-[#FDE2B8] text-xs font-bold text-brand-deep flex items-center gap-2"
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
                        <div className="text-[11px] text-brand-primary font-semibold">
                          {diffLabel} {ev.repeatYearly ? '· Hằng năm' : ''}
                        </div>
                        {ev.note && <div className="text-[11px] text-slate-500">{ev.note}</div>}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => downloadIcsEvent(ev.title, ev.date, ev.note)}
                          className="p-1.5 text-slate-500 hover:text-brand-primary rounded cursor-pointer"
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
              noValidate
              className="bg-white rounded-2xl border border-brand-border p-3.5 sm:p-4 space-y-3 shadow-xs"
            >
              <div>
                <label
                  htmlFor="calendar-event-title"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Tên sự kiện <span className="text-brand-primary">*</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={evIcon}
                    onChange={(e) => setEvIcon(e.target.value)}
                    aria-label="Biểu tượng sự kiện"
                    className="w-11 h-11 text-center text-base bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary shrink-0"
                    maxLength={2}
                  />
                  <input
                    id="calendar-event-title"
                    type="text"
                    required
                    value={evTitle}
                    onChange={(e) => {
                      setEvTitle(e.target.value);
                      if (evError) setEvError(null);
                    }}
                    placeholder="Nhập tên sự kiện..."
                    className="flex-1 min-w-0 h-11 px-3.5 text-sm font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary placeholder:font-normal placeholder:text-slate-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <DateTimePickerField
                  id="calendar-event-date"
                  label="Ngày"
                  required
                  mode="date"
                  value={evDate}
                  onChange={(val) => {
                    setEvDate(val);
                    if (evError) setEvError(null);
                  }}
                  hasError={Boolean(evError && !evDate)}
                  placeholder="Chọn ngày..."
                />

                <div>
                  <label
                    htmlFor="calendar-event-mode"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Kiểu đếm
                  </label>
                  <select
                    id="calendar-event-mode"
                    value={evMode}
                    onChange={(e) => setEvMode(e.target.value as 'countdown' | 'countup')}
                    className="w-full h-11 px-3.5 text-sm font-medium bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary"
                  >
                    <option value="countdown">Đếm ngược tới ngày</option>
                    <option value="countup">Đếm xuôi đã qua</option>
                  </select>
                </div>
              </div>

              {evError && (
                <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span>{evError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer py-1">
                  <input
                    type="checkbox"
                    checked={evRepeat}
                    onChange={(e) => setEvRepeat(e.target.checked)}
                    className="w-4 h-4 accent-brand-primary"
                  />
                  <span>Lặp hằng năm</span>
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEvError(null);
                      setShowEventForm(false);
                    }}
                    className="h-11 px-4 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer transition-colors"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="h-11 px-5 text-sm font-bold text-white bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover rounded-xl cursor-pointer shadow-xs transition-all"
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
