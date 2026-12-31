import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Plus,
  Trash2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  Edit3,
  AlertTriangle,
  Camera,
  ImagePlus,
  Calendar,
  RefreshCw,
  FileSpreadsheet,
  Info,
  ExternalLink,
} from 'lucide-react';
import { BudgetEntry, BudgetSession } from '../types';
import {
  formatExactCurrencyVND,
  formatInputNumber,
  parseFormattedNumber,
} from '../utils/formatters';
import { compressImageFile } from '../utils/imageUtils';
import {
  loadInitialBudgetTickets,
  persistBudgetTickets,
} from '../utils/budgetStorage';
import {
  type LarkExpensePayload,
  deleteLarkExpenses,
  fetchLarkConfig,
  syncAllExpensesToLark,
  testLarkConnection,
  upsertLarkExpense,
} from '../utils/larkClient';
import { DateTimePickerField } from './DateTimePickerField';
import { useVoiceMoneyInput } from '../hooks/useVoiceMoneyInput';
import { AmountSuggestionBar, VoiceMoneyButton } from './MoneyAssistBar';

interface BudgetTabProps {
  externalTickets?: BudgetSession[];
  onTicketsChange?: (next: BudgetSession[]) => void;
}

function getTodayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateVN(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatShortDateVN(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const currentYear = String(new Date().getFullYear());
  if (parts[0] === currentYear) return `${parts[2]}/${parts[1]}`;
  return `${parts[2]}/${parts[1]}/${parts[0].slice(-2)}`;
}

function getTicketDateISO(ticket: BudgetSession): string {
  const src = ticket.sessionDate;
  if (src && /^\d{4}-\d{2}-\d{2}$/.test(src)) return src;
  const d = new Date(ticket.createdAt);
  if (isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getTicketDisplayName(ticket: BudgetSession): string {
  return ticket.title?.trim() || `Phiếu ${formatDateVN(ticket.sessionDate)}`;
}

function formatSignedExactVND(amount: number): string {
  if (amount < 0) return `-${formatExactCurrencyVND(Math.abs(amount))}`;
  return formatExactCurrencyVND(amount);
}

export const BudgetTab: React.FC<BudgetTabProps> = ({
  externalTickets,
  onTicketsChange,
}) => {
  const [tickets, setTickets] = useState<BudgetSession[]>(
    () => externalTickets ?? loadInitialBudgetTickets()
  );
  // Default view: saved tickets list (null = list, string = ticket detail)
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);

  // Create / Edit ticket popup state
  const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);
  const [editingTicketId, setEditingTicketId] = useState<string | null>(null);
  const [budgetInput, setBudgetInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [dateInput, setDateInput] = useState(() => getTodayDateInput());
  const [modalError, setModalError] = useState<string | null>(null);

  // Edit expense entry popup state
  const [editingEntry, setEditingEntry] = useState<BudgetEntry | null>(null);
  const [editEntryAmount, setEditEntryAmount] = useState('');
  const [editEntryDetail, setEditEntryDetail] = useState('');
  const [editEntryError, setEditEntryError] = useState<string | null>(null);

  // Delete ticket confirmation popup
  const [ticketToDelete, setTicketToDelete] = useState<BudgetSession | null>(null);

  // Photo picker action sheet & lightbox preview state
  const [photoSheetTicketId, setPhotoSheetTicketId] = useState<string | null>(null);
  const photoTargetTicketIdRef = useRef<string | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ ticketId: string; index: number } | null>(null);

  // Month / Date-range filter popup state
  const [filterMonth, setFilterMonth] = useState<number | 'all'>('all');
  const [filterFromDate, setFilterFromDate] = useState('');
  const [filterToDate, setFilterToDate] = useState('');
  const [draftFromDate, setDraftFromDate] = useState('');
  const [draftToDate, setDraftToDate] = useState('');
  const [dateRangeError, setDateRangeError] = useState<string | null>(null);
  const [activeFilterPopup, setActiveFilterPopup] = useState<'month' | 'range' | null>(null);

  // Expense entry form state (inside ticket detail)
  const [entryAmountInput, setEntryAmountInput] = useState('');
  const [entryDetailInput, setEntryDetailInput] = useState('');
  const [entryDraftImage, setEntryDraftImage] = useState<string | null>(null);
  const [entryError, setEntryError] = useState<string | null>(null);
  const entryAmountRef = useRef<HTMLInputElement | null>(null);
  const budgetVoice = useVoiceMoneyInput({
    exampleHint: '5 triệu',
    onAmount: (amt) => {
      setBudgetInput(formatInputNumber(amt));
      if (modalError) setModalError(null);
    },
  });
  const entryVoice = useVoiceMoneyInput({
    exampleHint: '150 nghìn',
    onAmount: (amt) => {
      setEntryAmountInput(formatInputNumber(amt));
      if (entryError) setEntryError(null);
    },
  });
  const editEntryVoice = useVoiceMoneyInput({
    exampleHint: '150 nghìn',
    onAmount: (amt) => {
      setEditEntryAmount(formatInputNumber(amt));
      if (editEntryError) setEditEntryError(null);
    },
  });

  // Per-entry photo capture / upload / preview lightbox state
  const entryCameraInputRef = useRef<HTMLInputElement | null>(null);
  const entryUploadInputRef = useRef<HTMLInputElement | null>(null);
  const entryPhotoTargetRef = useRef<
    { mode: 'draft' } | { mode: 'saved'; ticketId: string; entryId: string } | null
  >(null);
  const [isProcessingEntryPhoto, setIsProcessingEntryPhoto] = useState(false);
  const [entryPreview, setEntryPreview] = useState<
    { mode: 'draft' } | { mode: 'saved'; ticketId: string; entryId: string } | null
  >(null);

  // Lark Sheet sync state
  const [larkConfigured, setLarkConfigured] = useState<boolean | null>(null);
  const [larkSheetUrl, setLarkSheetUrl] = useState<string | null>(null);
  const [larkBusy, setLarkBusy] = useState(false);
  const [larkFeedback, setLarkFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [isLarkInfoOpen, setIsLarkInfoOpen] = useState(false);
  const larkFeedbackTimerRef = useRef<number | null>(null);

  const ticketsRef = useRef(tickets);
  ticketsRef.current = tickets;

  const showLarkFeedback = (ok: boolean, text: string, durationMs = 4000) => {
    setLarkFeedback({ ok, text });
    if (larkFeedbackTimerRef.current) {
      window.clearTimeout(larkFeedbackTimerRef.current);
    }
    larkFeedbackTimerRef.current = window.setTimeout(() => {
      setLarkFeedback(null);
      larkFeedbackTimerRef.current = null;
    }, durationMs);
  };

  useEffect(() => {
    let active = true;
    fetchLarkConfig().then((status) => {
      if (active) {
        setLarkConfigured(status.configured);
        setLarkSheetUrl(status.sheetUrl);
      }
    });
    return () => {
      active = false;
      if (larkFeedbackTimerRef.current) {
        window.clearTimeout(larkFeedbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (externalTickets && externalTickets !== ticketsRef.current) {
      ticketsRef.current = externalTickets;
      setTickets(externalTickets);
      setSelectedTicketId((prev) =>
        prev && !externalTickets.some((t) => t.id === prev) ? null : prev
      );
    }
  }, [externalTickets]);

  const showStorageError = (msg: string) => {
    setStorageError(msg);
    window.setTimeout(() => {
      setStorageError((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  const commitTickets = (updater: (prev: BudgetSession[]) => BudgetSession[]): boolean => {
    const next = updater(ticketsRef.current);
    if (!persistBudgetTickets(next)) {
      showStorageError('Bộ nhớ đầy, hãy xóa bớt ảnh cũ.');
      return false;
    }
    ticketsRef.current = next;
    setTickets(next);
    onTicketsChange?.(next);
    return true;
  };

  // Close active popup on Escape & navigate lightbox with arrow keys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (entryPreview) setEntryPreview(null);
        else if (isLarkInfoOpen) setIsLarkInfoOpen(false);
        else if (previewImage) setPreviewImage(null);
        else if (photoSheetTicketId) setPhotoSheetTicketId(null);
        else if (editingEntry) setEditingEntry(null);
        else if (ticketToDelete) setTicketToDelete(null);
        else if (activeFilterPopup) setActiveFilterPopup(null);
        else if (isTicketModalOpen) setIsTicketModalOpen(false);
      } else if (previewImage && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        const target = tickets.find((t) => t.id === previewImage.ticketId);
        const imgs = target?.images || [];
        if (imgs.length <= 1) return;
        const delta = e.key === 'ArrowRight' ? 1 : -1;
        setPreviewImage({
          ticketId: previewImage.ticketId,
          index: (previewImage.index + delta + imgs.length) % imgs.length,
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    entryPreview,
    isLarkInfoOpen,
    previewImage,
    photoSheetTicketId,
    editingEntry,
    ticketToDelete,
    activeFilterPopup,
    isTicketModalOpen,
    tickets,
  ]);

  const selectedTicket = useMemo(
    () => (selectedTicketId ? tickets.find((t) => t.id === selectedTicketId) || null : null),
    [tickets, selectedTicketId]
  );

  // Open create ticket popup
  const openCreateModal = () => {
    setEditingTicketId(null);
    setBudgetInput('');
    setTitleInput('');
    setDateInput(getTodayDateInput());
    setModalError(null);
    setIsTicketModalOpen(true);
  };

  // Open edit ticket popup for an existing ticket
  const openEditModal = (ticket: BudgetSession) => {
    setEditingTicketId(ticket.id);
    setBudgetInput(ticket.budgetAmount > 0 ? formatInputNumber(ticket.budgetAmount) : '');
    setTitleInput(ticket.title || '');
    setDateInput(ticket.sessionDate || getTodayDateInput());
    setModalError(null);
    setIsTicketModalOpen(true);
  };

  const handleSaveTicket = (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const parsedAmount = parseFormattedNumber(budgetInput);
    if (parsedAmount <= 0) {
      setModalError('Nhập số tiền lớn hơn 0 ₫');
      return;
    }

    const nowIso = new Date().toISOString();

    if (editingTicketId) {
      commitTickets((prev) =>
        prev.map((t) =>
          t.id === editingTicketId
            ? {
                ...t,
                title: titleInput.trim(),
                sessionDate: dateInput || getTodayDateInput(),
                budgetAmount: parsedAmount,
                updatedAt: nowIso,
              }
            : t
        )
      );
      setIsTicketModalOpen(false);
    } else {
      const newTicket: BudgetSession = {
        id: `bs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: titleInput.trim(),
        sessionDate: dateInput || getTodayDateInput(),
        budgetAmount: parsedAmount,
        entries: [],
        images: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      commitTickets((prev) => [newTicket, ...prev]);
      setIsTicketModalOpen(false);
      // Immediately enter the newly created ticket to start adding expenses
      setSelectedTicketId(newTicket.id);
      setEntryAmountInput('');
      setEntryDetailInput('');
      setEntryError(null);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  const buildLarkPayload = (
    ticket: BudgetSession,
    entry: BudgetEntry,
    updatedAt: string
  ): LarkExpensePayload => ({
    entryId: entry.id,
    sessionDate: getTicketDateISO(ticket),
    ticketTitle: getTicketDisplayName(ticket),
    amount: entry.amount,
    detail: entry.detail || '',
    hasImage: Boolean(entry.image),
    updatedAt,
  });

  const handleTestLark = async () => {
    setLarkBusy(true);
    try {
      const result = await testLarkConnection();
      showLarkFeedback(result.ok, result.message, result.ok ? 4000 : 6000);
    } finally {
      setLarkBusy(false);
    }
  };

  const handleSyncAllToLark = async () => {
    const allPayloads: LarkExpensePayload[] = [];
    for (const ticket of ticketsRef.current) {
      for (const entry of ticket.entries) {
        allPayloads.push(buildLarkPayload(ticket, entry, ticket.updatedAt || entry.createdAt));
      }
    }
    if (allPayloads.length === 0) {
      showLarkFeedback(true, 'Chưa có khoản chi nào để đồng bộ.');
      return;
    }
    setLarkBusy(true);
    try {
      const result = await syncAllExpensesToLark(allPayloads);
      showLarkFeedback(result.ok, result.message, result.ok ? 5000 : 6500);
    } finally {
      setLarkBusy(false);
    }
  };

  const syncSingleEntryToLark = (ticket: BudgetSession, entry: BudgetEntry, updatedAt: string) => {
    if (!larkConfigured) return;
    void upsertLarkExpense(buildLarkPayload(ticket, entry, updatedAt)).then((res) => {
      if (!res.ok) {
        showLarkFeedback(false, res.message, 5500);
      } else {
        showLarkFeedback(true, res.message, 2200);
      }
    });
  };

  const triggerEntryCamera = (
    target: { mode: 'draft' } | { mode: 'saved'; ticketId: string; entryId: string }
  ) => {
    entryPhotoTargetRef.current = target;
    entryCameraInputRef.current?.click();
  };

  const triggerEntryUpload = (
    target: { mode: 'draft' } | { mode: 'saved'; ticketId: string; entryId: string }
  ) => {
    entryPhotoTargetRef.current = target;
    entryUploadInputRef.current?.click();
  };

  const handleEntryPhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const target = entryPhotoTargetRef.current;
    if (!file || !target || !file.type.startsWith('image/')) return;

    setIsProcessingEntryPhoto(true);
    try {
      const compressed = await compressImageFile(file, 900, 0.68);
      if (target.mode === 'draft') {
        setEntryDraftImage(compressed);
      } else {
        const nowIso = new Date().toISOString();
        const ok = commitTickets((prev) =>
          prev.map((t) =>
            t.id === target.ticketId
              ? {
                  ...t,
                  entries: t.entries.map((item) =>
                    item.id === target.entryId ? { ...item, image: compressed } : item
                  ),
                  updatedAt: nowIso,
                }
              : t
          )
        );
        if (ok) {
          setEditingEntry((curr) =>
            curr && curr.id === target.entryId ? { ...curr, image: compressed } : curr
          );
          const updatedTicket = ticketsRef.current.find((t) => t.id === target.ticketId);
          const updatedEntry = updatedTicket?.entries.find((item) => item.id === target.entryId);
          if (updatedTicket && updatedEntry) {
            syncSingleEntryToLark(updatedTicket, updatedEntry, nowIso);
          }
        }
      }
    } finally {
      setIsProcessingEntryPhoto(false);
    }
  };

  const handleRemoveEntryPhoto = (
    target: { mode: 'draft' } | { mode: 'saved'; ticketId: string; entryId: string }
  ) => {
    if (target.mode === 'draft') {
      setEntryDraftImage(null);
      setEntryPreview(null);
      return;
    }
    const nowIso = new Date().toISOString();
    const ok = commitTickets((prev) =>
      prev.map((t) =>
        t.id === target.ticketId
          ? {
              ...t,
              entries: t.entries.map((item) => {
                if (item.id !== target.entryId) return item;
                const { image: _removed, ...rest } = item;
                return rest;
              }),
              updatedAt: nowIso,
            }
          : t
      )
    );
    if (ok) {
      setEditingEntry((curr) => {
        if (!curr || curr.id !== target.entryId) return curr;
        const { image: _removed, ...rest } = curr;
        return rest;
      });
      setEntryPreview(null);
      const updatedTicket = ticketsRef.current.find((t) => t.id === target.ticketId);
      const updatedEntry = updatedTicket?.entries.find((item) => item.id === target.entryId);
      if (updatedTicket && updatedEntry) {
        syncSingleEntryToLark(updatedTicket, updatedEntry, nowIso);
      }
    }
  };

  const handleOpenTicket = (ticketId: string) => {
    setSelectedTicketId(ticketId);
    setEntryAmountInput('');
    setEntryDetailInput('');
    setEntryDraftImage(null);
    setEntryError(null);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleBackToList = () => {
    setSelectedTicketId(null);
    setEntryAmountInput('');
    setEntryDetailInput('');
    setEntryDraftImage(null);
    setEntryError(null);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleConfirmDeleteTicket = () => {
    if (!ticketToDelete) return;
    const id = ticketToDelete.id;
    const deletedEntryIds = ticketToDelete.entries.map((item) => item.id);
    commitTickets((prev) => prev.filter((t) => t.id !== id));
    if (selectedTicketId === id) {
      setSelectedTicketId(null);
    }
    if (previewImage?.ticketId === id) {
      setPreviewImage(null);
    }
    if (entryPreview?.mode === 'saved' && entryPreview.ticketId === id) {
      setEntryPreview(null);
    }
    setTicketToDelete(null);
    if (larkConfigured && deletedEntryIds.length > 0) {
      void deleteLarkExpenses(deletedEntryIds).then((res) => {
        if (!res.ok) showLarkFeedback(false, res.message, 5000);
      });
    }
  };

  // Add expense row (exact integer, zero rounding)
  const handleAddEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;
    setEntryError(null);

    const parsedAmount = parseFormattedNumber(entryAmountInput);
    if (parsedAmount <= 0) {
      setEntryError('Nhập số tiền lớn hơn 0 ₫');
      entryAmountRef.current?.focus();
      return;
    }

    const nowIso = new Date().toISOString();
    const newEntry: BudgetEntry = {
      id: `be_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      amount: parsedAmount,
      detail: entryDetailInput.trim() || undefined,
      createdAt: nowIso,
      ...(entryDraftImage ? { image: entryDraftImage } : {}),
    };

    const ok = commitTickets((prev) =>
      prev.map((t) =>
        t.id === selectedTicket.id
          ? {
              ...t,
              entries: [...t.entries, newEntry],
              updatedAt: nowIso,
            }
          : t
      )
    );
    if (!ok) return;

    setEntryAmountInput('');
    setEntryDetailInput('');
    setEntryDraftImage(null);
    syncSingleEntryToLark(selectedTicket, newEntry, nowIso);
  };

  // Open edit expense entry popup
  const openEditEntryModal = (entry: BudgetEntry) => {
    setEditingEntry(entry);
    setEditEntryAmount(formatInputNumber(entry.amount));
    setEditEntryDetail(entry.detail || '');
    setEditEntryError(null);
  };

  // Save edited expense entry (exact integer, zero rounding)
  const handleSaveEditedEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !editingEntry) return;
    setEditEntryError(null);

    const parsedAmount = parseFormattedNumber(editEntryAmount);
    if (parsedAmount <= 0) {
      setEditEntryError('Nhập số tiền lớn hơn 0 ₫');
      return;
    }

    const nowIso = new Date().toISOString();
    const updatedEntry: BudgetEntry = {
      ...editingEntry,
      amount: parsedAmount,
      detail: editEntryDetail.trim() || undefined,
    };

    commitTickets((prev) =>
      prev.map((t) =>
        t.id === selectedTicket.id
          ? {
              ...t,
              entries: t.entries.map((item) =>
                item.id === editingEntry.id ? updatedEntry : item
              ),
              updatedAt: nowIso,
            }
          : t
      )
    );

    setEditingEntry(null);
    syncSingleEntryToLark(selectedTicket, updatedEntry, nowIso);
  };

  // Instant 1-tap delete for individual expense line (adds exact amount back)
  const handleDeleteEntry = (entryId: string) => {
    if (!selectedTicket) return;
    const nowIso = new Date().toISOString();
    commitTickets((prev) =>
      prev.map((t) =>
        t.id === selectedTicket.id
          ? {
              ...t,
              entries: t.entries.filter((item) => item.id !== entryId),
              updatedAt: nowIso,
            }
          : t
      )
    );
    if (entryPreview?.mode === 'saved' && entryPreview.entryId === entryId) {
      setEntryPreview(null);
    }
    if (larkConfigured) {
      void deleteLarkExpenses([entryId]).then((res) => {
        if (!res.ok) showLarkFeedback(false, res.message, 5000);
      });
    }
  };

  // Photo actions
  const openPhotoSheet = (ticketId: string) => {
    photoTargetTicketIdRef.current = ticketId;
    setPhotoSheetTicketId(ticketId);
  };

  const triggerCameraCapture = () => {
    setPhotoSheetTicketId(null);
    cameraInputRef.current?.click();
  };

  const triggerImageUpload = () => {
    setPhotoSheetTicketId(null);
    uploadInputRef.current?.click();
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = e.target.files ? Array.from<File>(e.target.files) : [];
    e.target.value = '';
    const targetId = photoTargetTicketIdRef.current;
    if (!targetId || files.length === 0) return;

    const imageFiles = files.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) return;

    setIsProcessingPhoto(true);
    try {
      const compressedList = await Promise.all(imageFiles.map((f) => compressImageFile(f)));
      const nowIso = new Date().toISOString();
      commitTickets((prev) =>
        prev.map((t) =>
          t.id === targetId
            ? {
                ...t,
                images: [...(t.images || []), ...compressedList],
                updatedAt: nowIso,
              }
            : t
        )
      );
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const handleDeleteImage = (ticketId: string, index: number) => {
    const nowIso = new Date().toISOString();
    const ok = commitTickets((prev) =>
      prev.map((t) => {
        if (t.id !== ticketId) return t;
        const nextImages = (t.images || []).filter((_, i) => i !== index);
        return {
          ...t,
          images: nextImages,
          updatedAt: nowIso,
        };
      })
    );
    if (!ok) return;

    const updatedTicket = ticketsRef.current.find((t) => t.id === ticketId);
    const remainingCount = updatedTicket?.images?.length || 0;
    setPreviewImage((curr) => {
      if (!curr || curr.ticketId !== ticketId) return curr;
      if (remainingCount === 0) return null;
      return {
        ticketId,
        index: Math.min(curr.index, remainingCount - 1),
      };
    });
  };

  const openDateRangePopup = () => {
    setDraftFromDate(filterFromDate);
    setDraftToDate(filterToDate);
    setDateRangeError(null);
    setActiveFilterPopup('range');
  };

  const handleApplyDateRange = (e: React.FormEvent) => {
    e.preventDefault();
    if (draftFromDate && draftToDate && draftFromDate > draftToDate) {
      setDateRangeError('Từ ngày không được lớn hơn đến ngày');
      return;
    }
    setDateRangeError(null);
    setFilterFromDate(draftFromDate);
    setFilterToDate(draftToDate);
    if (draftFromDate || draftToDate) {
      setFilterMonth('all');
    }
    setActiveFilterPopup(null);
  };

  const handleClearDateRange = () => {
    setDraftFromDate('');
    setDraftToDate('');
    setFilterFromDate('');
    setFilterToDate('');
    setDateRangeError(null);
    setActiveFilterPopup(null);
  };

  const hasDateRangeFilter = Boolean(filterFromDate || filterToDate);
  const hasAnyFilter = filterMonth !== 'all' || hasDateRangeFilter;

  const dateRangeLabel = useMemo(() => {
    if (filterFromDate && filterToDate) {
      if (filterFromDate === filterToDate) return formatDateVN(filterFromDate);
      return `${formatShortDateVN(filterFromDate)} - ${formatShortDateVN(filterToDate)}`;
    }
    if (filterFromDate) return `Từ ${formatShortDateVN(filterFromDate)}`;
    if (filterToDate) return `Đến ${formatShortDateVN(filterToDate)}`;
    return 'Từ - đến ngày';
  }, [filterFromDate, filterToDate]);

  const filteredTickets = useMemo(() => {
    return tickets
      .filter((t) => {
        const ticketDate = getTicketDateISO(t);
        if (filterMonth !== 'all') {
          const month = ticketDate ? Number(ticketDate.split('-')[1]) : 0;
          if (month !== filterMonth) return false;
        }
        if (filterFromDate && (!ticketDate || ticketDate < filterFromDate)) return false;
        if (filterToDate && (!ticketDate || ticketDate > filterToDate)) return false;
        return true;
      })
      .sort((a, b) => {
        const dateCmp = (b.sessionDate || '').localeCompare(a.sessionDate || '');
        if (dateCmp !== 0) return dateCmp;
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [tickets, filterMonth, filterFromDate, filterToDate]);

  // Selected ticket exact totals (no rounding)
  const spentAmount = selectedTicket
    ? selectedTicket.entries.reduce((sum, item) => sum + item.amount, 0)
    : 0;
  const remainingAmount = selectedTicket ? selectedTicket.budgetAmount - spentAmount : 0;
  const isOverBudget = selectedTicket
    ? selectedTicket.budgetAmount > 0
      ? remainingAmount < 0
      : spentAmount > 0
    : false;
  const progressRatio =
    selectedTicket && selectedTicket.budgetAmount > 0
      ? Math.min(100, Math.max(0, (spentAmount / selectedTicket.budgetAmount) * 100))
      : 0;

  const previewTicket = previewImage
    ? tickets.find((t) => t.id === previewImage.ticketId) || null
    : null;
  const previewImages = previewTicket?.images || [];
  const activePreviewSrc =
    previewImage && previewImages[previewImage.index] ? previewImages[previewImage.index] : null;

  const activeEntryPreviewSrc = useMemo(() => {
    if (!entryPreview) return null;
    if (entryPreview.mode === 'draft') return entryDraftImage;
    const ticket = tickets.find((t) => t.id === entryPreview.ticketId);
    const entry = ticket?.entries.find((item) => item.id === entryPreview.entryId);
    return entry?.image || null;
  }, [entryPreview, entryDraftImage, tickets]);

  const activeEntryPreviewLabel = useMemo(() => {
    if (!entryPreview) return '';
    if (entryPreview.mode === 'draft') {
      const amt = parseFormattedNumber(entryAmountInput);
      const parts = [amt > 0 ? formatExactCurrencyVND(amt) : 'Ảnh khoản chi', entryDetailInput.trim()].filter(Boolean);
      return parts.join(' · ');
    }
    const ticket = tickets.find((t) => t.id === entryPreview.ticketId);
    const entry = ticket?.entries.find((item) => item.id === entryPreview.entryId);
    if (!entry) return '';
    return [formatExactCurrencyVND(entry.amount), entry.detail].filter(Boolean).join(' · ');
  }, [entryPreview, entryAmountInput, entryDetailInput, tickets]);

  return (
    <div className="max-w-6xl mx-auto">
      {/* Hidden native inputs for ticket camera capture & device upload */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFilesSelected}
        className="hidden"
      />
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFilesSelected}
        className="hidden"
      />
      {/* Hidden native inputs for per-expense-entry camera capture & upload */}
      <input
        ref={entryCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleEntryPhotoSelected}
        className="hidden"
      />
      <input
        ref={entryUploadInputRef}
        type="file"
        accept="image/*"
        onChange={handleEntryPhotoSelected}
        className="hidden"
      />

      {storageError && (
        <div className="mb-3 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
          <span>{storageError}</span>
        </div>
      )}

      {larkFeedback && (
        <div
          className={`mb-3 text-xs font-semibold rounded-xl px-3 py-2 flex items-center gap-2 border ${
            larkFeedback.ok
              ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
              : 'text-amber-900 bg-amber-50 border-amber-200'
          }`}
        >
          {larkFeedback.ok ? (
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          )}
          <span className="truncate">{larkFeedback.text}</span>
        </div>
      )}

      {!selectedTicket ? (
        /* ==================== DEFAULT VIEW: SAVED TICKETS LIST ==================== */
        <div className="space-y-3">
          {/* Top Action Bar */}
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight truncate">
              Ngân sách
              <span className="ml-1.5 text-xs font-semibold text-slate-500 font-mono-num">
                ({filteredTickets.length})
              </span>
            </h1>

            <button
              type="button"
              onClick={openCreateModal}
              className="h-11 px-4 bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover active:scale-[0.98] text-white rounded-xl text-sm font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Tạo phiếu</span>
            </button>
          </div>

          {/* Mobile Popup Filter Row */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setActiveFilterPopup('month')}
              className={`h-10 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                filterMonth !== 'all'
                  ? 'bg-brand-soft border-brand-border text-brand-deep'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>{filterMonth === 'all' ? 'Tháng' : `Tháng ${filterMonth}`}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" />
            </button>

            <button
              type="button"
              onClick={openDateRangePopup}
              className={`h-10 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                hasDateRangeFilter
                  ? 'bg-brand-soft border-brand-border text-brand-deep'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 opacity-80 shrink-0" />
              <span className={hasDateRangeFilter ? 'font-mono-num' : ''}>{dateRangeLabel}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" />
            </button>

            {hasAnyFilter && (
              <button
                type="button"
                onClick={() => {
                  setFilterMonth('all');
                  setFilterFromDate('');
                  setFilterToDate('');
                }}
                className="h-10 px-3 text-xs font-semibold text-brand-primary bg-brand-soft hover:bg-brand-soft-hover rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Bỏ lọc
              </button>
            )}
          </div>

          {/* Lark Sheet Sync Strip */}
          {larkConfigured !== null && (
            <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <FileSpreadsheet
                  className={`w-4 h-4 shrink-0 ${
                    larkConfigured ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                />
                <span className="text-xs font-semibold text-slate-800 truncate">
                  Lark Sheet
                </span>
                <span
                  className={`text-[11px] font-medium ${
                    larkConfigured ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  {larkConfigured ? '· Tự động đồng bộ' : '· Chưa kết nối'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                {larkConfigured ? (
                  <>
                    {larkSheetUrl && (
                      <a
                        href={larkSheetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-8 px-2.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-700 flex items-center gap-1 whitespace-nowrap"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Mở Sheet</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={handleTestLark}
                      disabled={larkBusy}
                      className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      Kiểm tra
                    </button>
                    <button
                      type="button"
                      onClick={handleSyncAllToLark}
                      disabled={larkBusy}
                      className="h-8 px-2.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <RefreshCw className={`w-3 h-3 ${larkBusy ? 'animate-spin' : ''}`} />
                      <span>Đồng bộ</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsLarkInfoOpen(true)}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 flex items-center gap-1 cursor-pointer"
                  >
                    <Info className="w-3.5 h-3.5 text-slate-500" />
                    <span>Hướng dẫn</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Ticket List */}
          {tickets.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 py-12 px-4 text-center space-y-3">
              <p className="text-sm font-medium text-slate-500">Chưa có phiếu nào</p>
              <button
                type="button"
                onClick={openCreateModal}
                className="h-10 px-4 bg-brand-soft hover:bg-brand-soft-hover text-brand-deep border border-brand-border rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tạo phiếu</span>
              </button>
            </div>
          ) : filteredTickets.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 py-10 px-4 text-center text-sm text-slate-500">
              Không có phiếu nào
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3">
              {filteredTickets.map((ticket) => {
                const tSpent = ticket.entries.reduce((sum, e) => sum + e.amount, 0);
                const tRemaining = ticket.budgetAmount - tSpent;
                const tOver = ticket.budgetAmount > 0 ? tRemaining < 0 : tSpent > 0;
                const tProgress =
                  ticket.budgetAmount > 0
                    ? Math.min(100, Math.max(0, (tSpent / ticket.budgetAmount) * 100))
                    : 0;
                const tImages = ticket.images || [];

                return (
                  <div
                    key={ticket.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleOpenTicket(ticket.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOpenTicket(ticket.id);
                      }
                    }}
                    className="bg-white rounded-2xl border border-slate-200 hover:border-brand-border active:scale-[0.995] transition-all p-3.5 sm:p-4 cursor-pointer select-none shadow-2xs flex flex-col justify-between"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm sm:text-base font-bold text-slate-900 truncate">
                          {getTicketDisplayName(ticket)}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                          <span className="font-mono-num">{formatDateVN(ticket.sessionDate)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ticket.entries.length} khoản</span>
                        </div>
                      </div>

                      <div className="flex items-center -mr-1.5 -mt-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openPhotoSheet(ticket.id);
                          }}
                          aria-label={`Thêm ảnh cho ${getTicketDisplayName(ticket)}`}
                          title="Chụp hoặc tải ảnh"
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-brand-primary hover:bg-brand-soft transition-colors cursor-pointer"
                        >
                          <Camera className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setTicketToDelete(ticket);
                          }}
                          aria-label={`Xóa ${getTicketDisplayName(ticket)}`}
                          title="Xóa phiếu"
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <ChevronRight className="w-4 h-4 text-slate-300 shrink-0 mr-1" />
                      </div>
                    </div>

                    {/* Figures + Progress Bar (left) & Photo Preview (right, when present) */}
                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <div
                          className={
                            tImages.length > 0
                              ? 'space-y-1 sm:space-y-0 sm:grid sm:grid-cols-3 sm:gap-2'
                              : 'grid grid-cols-3 gap-2'
                          }
                        >
                          <div
                            className={
                              tImages.length > 0
                                ? 'min-w-0 flex items-baseline justify-between gap-2 sm:block'
                                : 'min-w-0'
                            }
                          >
                            <div className="text-[11px] text-slate-500 shrink-0">Ngân sách</div>
                            <div className="text-xs sm:text-sm font-bold text-slate-900 font-mono-num tabular-nums truncate sm:mt-0.5">
                              {formatExactCurrencyVND(ticket.budgetAmount)}
                            </div>
                          </div>
                          <div
                            className={
                              tImages.length > 0
                                ? 'min-w-0 flex items-baseline justify-between gap-2 sm:block'
                                : 'min-w-0'
                            }
                          >
                            <div className="text-[11px] text-slate-500 shrink-0">Đã chi</div>
                            <div className="text-xs sm:text-sm font-bold text-brand-primary font-mono-num tabular-nums truncate sm:mt-0.5">
                              {formatExactCurrencyVND(tSpent)}
                            </div>
                          </div>
                          <div
                            className={
                              tImages.length > 0
                                ? 'min-w-0 flex items-baseline justify-between gap-2 sm:block sm:text-right'
                                : 'min-w-0 text-right'
                            }
                          >
                            <div
                              className={`text-[11px] shrink-0 ${
                                tOver ? 'text-rose-600 font-semibold' : 'text-slate-500'
                              }`}
                            >
                              {tOver ? 'Vượt' : 'Còn lại'}
                            </div>
                            <div
                              className={`text-xs sm:text-sm font-bold font-mono-num tabular-nums truncate sm:mt-0.5 ${
                                tOver ? 'text-rose-600' : 'text-emerald-700'
                              }`}
                            >
                              {formatSignedExactVND(tRemaining)}
                            </div>
                          </div>
                        </div>

                        {ticket.budgetAmount > 0 && (
                          <div className="mt-2.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                              style={{ width: `${tProgress}%` }}
                              className={`h-full rounded-full ${
                                tOver ? 'bg-rose-500' : 'bg-gradient-to-r from-brand-primary to-brand-secondary'
                              }`}
                            />
                          </div>
                        )}
                      </div>

                      {tImages.length > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewImage({ ticketId: ticket.id, index: 0 });
                          }}
                          aria-label={`Xem ảnh (${tImages.length})`}
                          className="relative w-[72px] h-[72px] sm:w-14 sm:h-14 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0 cursor-pointer hover:opacity-90 active:scale-95 transition-all shadow-2xs"
                        >
                          <img
                            src={tImages[0]}
                            alt={`Ảnh - ${getTicketDisplayName(ticket)}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          {tImages.length > 1 && (
                            <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-slate-950/75 text-white text-[10px] font-bold font-mono-num leading-none">
                              +{tImages.length - 1}
                            </span>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ==================== TICKET DETAIL VIEW ==================== */
        <div className="space-y-3">
          {/* Detail Top Bar */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={handleBackToList}
                aria-label="Quay lại danh sách"
                className="w-10 h-10 -ml-1.5 rounded-xl flex items-center justify-center text-slate-700 hover:bg-white hover:border hover:border-slate-200 transition-colors cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <div className="min-w-0 flex-1">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate leading-tight">
                  {getTicketDisplayName(selectedTicket)}
                </h1>
                <div className="text-xs text-slate-500 font-mono-num">
                  {formatDateVN(selectedTicket.sessionDate)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => openPhotoSheet(selectedTicket.id)}
                disabled={isProcessingPhoto}
                aria-label="Chụp hoặc tải ảnh"
                title="Chụp hoặc tải ảnh"
                className="w-10 h-10 bg-white border border-slate-200 hover:bg-brand-soft hover:border-brand-border text-brand-primary rounded-xl flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
              >
                <Camera className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => openEditModal(selectedTicket)}
                aria-label="Sửa phiếu"
                title="Sửa phiếu"
                className="w-10 h-10 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl flex items-center justify-center transition-colors cursor-pointer"
              >
                <Edit3 className="w-4 h-4 text-brand-primary" />
              </button>
              <button
                type="button"
                onClick={() => setTicketToDelete(selectedTicket)}
                aria-label="Xóa phiếu"
                title="Xóa phiếu"
                className="w-10 h-10 bg-white border border-slate-200 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 text-slate-500 rounded-xl flex items-center justify-center transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Remaining Balance & Formula Card */}
          <div
            className={`rounded-2xl border p-4 transition-colors ${
              isOverBudget
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-slate-900 border-slate-800 text-white'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className={isOverBudget ? 'text-rose-700 font-semibold' : 'text-slate-400'}>
                {isOverBudget ? 'Còn lại (Vượt)' : 'Còn lại'}
              </span>
              <span className={`font-mono-num ${isOverBudget ? 'text-rose-700' : 'text-slate-400'}`}>
                {selectedTicket.entries.length} khoản
              </span>
            </div>

            <div
              className={`text-2xl sm:text-3xl font-extrabold font-mono-num tabular-nums tracking-tight mt-1 ${
                isOverBudget ? 'text-rose-700' : 'text-brand-secondary'
              }`}
            >
              {formatSignedExactVND(remainingAmount)}
            </div>

            {/* Exact Formula: Số tiền chi tiêu − Đã chi = Còn lại */}
            <div
              className={`mt-2.5 pt-2.5 border-t flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-mono-num tabular-nums ${
                isOverBudget ? 'border-rose-200 text-rose-800' : 'border-white/10 text-slate-300'
              }`}
            >
              <strong className={isOverBudget ? 'text-rose-950' : 'text-white'}>
                {formatExactCurrencyVND(selectedTicket.budgetAmount)}
              </strong>
              <span aria-hidden="true">−</span>
              <strong className={isOverBudget ? 'text-rose-950' : 'text-white'}>
                {formatExactCurrencyVND(spentAmount)}
              </strong>
              <span aria-hidden="true">=</span>
              <strong className={isOverBudget ? 'text-rose-700' : 'text-[#FF8A65]'}>
                {formatSignedExactVND(remainingAmount)}
              </strong>
            </div>

            {selectedTicket.budgetAmount > 0 && (
              <div
                className={`mt-2.5 h-1.5 w-full rounded-full overflow-hidden ${
                  isOverBudget ? 'bg-rose-200/80' : 'bg-white/10'
                }`}
              >
                <div
                  style={{ width: `${progressRatio}%` }}
                  className={`h-full rounded-full transition-all duration-200 ${
                    isOverBudget ? 'bg-rose-600' : 'bg-gradient-to-r from-brand-primary to-brand-secondary'
                  }`}
                />
              </div>
            )}
          </div>

          {/* Ticket Attached Photos Strip (if any) */}
          {selectedTicket.images && selectedTicket.images.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              {selectedTicket.images.map((src, imgIdx) => (
                <button
                  key={imgIdx}
                  type="button"
                  onClick={() => setPreviewImage({ ticketId: selectedTicket.id, index: imgIdx })}
                  aria-label={`Xem ảnh ${imgIdx + 1}`}
                  className="w-14 h-14 rounded-xl overflow-hidden border border-slate-200 bg-white shrink-0 cursor-pointer hover:opacity-90 transition-opacity shadow-2xs"
                >
                  <img
                    src={src}
                    alt={`Ảnh ${imgIdx + 1} - ${getTicketDisplayName(selectedTicket)}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
              <button
                type="button"
                onClick={() => openPhotoSheet(selectedTicket.id)}
                disabled={isProcessingPhoto}
                aria-label="Thêm ảnh"
                className="w-14 h-14 rounded-xl border border-dashed border-slate-300 bg-white hover:border-brand-primary hover:text-brand-primary text-slate-400 flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-50"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>
          )}

          {/* Main Workspace Card: Entries List ABOVE Input Form */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            {/* Entries List Header */}
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
              <h2 className="text-xs sm:text-sm font-bold text-slate-800">
                Khoản chi ({selectedTicket.entries.length})
              </h2>
              {selectedTicket.entries.length > 0 && (
                <span className="text-xs font-bold font-mono-num tabular-nums text-slate-700">
                  {formatExactCurrencyVND(spentAmount)}
                </span>
              )}
            </div>

            {/* Entries List (No per-entry timestamp; supports edit & delete) */}
            {selectedTicket.entries.length === 0 ? (
              <div className="px-4 py-7 text-center text-xs text-slate-400">
                Chưa có khoản chi
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                <AnimatePresence initial={false}>
                  {selectedTicket.entries.map((entry, idx) => (
                    <motion.div
                      key={entry.id}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.14 }}
                      className="flex items-center justify-between gap-2 pl-4 pr-2 py-2"
                    >
                      <div className="min-w-0 flex-1 flex items-center gap-2.5">
                        {entry.image && (
                          <button
                            type="button"
                            onClick={() =>
                              setEntryPreview({
                                mode: 'saved',
                                ticketId: selectedTicket.id,
                                entryId: entry.id,
                              })
                            }
                            aria-label={`Xem ảnh khoản chi ${formatExactCurrencyVND(entry.amount)}`}
                            className="w-10 h-10 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0 cursor-pointer hover:opacity-90 active:scale-95 transition-all"
                          >
                            <img
                              src={entry.image}
                              alt={`Ảnh - ${entry.detail || formatExactCurrencyVND(entry.amount)}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </button>
                        )}
                        <div className="min-w-0 flex-1 flex items-baseline gap-1.5 flex-wrap">
                          <span className="text-[11px] text-slate-400 font-mono-num">
                            {idx + 1}.
                          </span>
                          <span className="text-sm font-bold text-slate-900 font-mono-num tabular-nums">
                            {formatExactCurrencyVND(entry.amount)}
                          </span>
                          {entry.detail && (
                            <span className="text-xs text-slate-600 break-words">
                              · {entry.detail}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center shrink-0">
                        {!entry.image && (
                          <button
                            type="button"
                            onClick={() =>
                              triggerEntryCamera({
                                mode: 'saved',
                                ticketId: selectedTicket.id,
                                entryId: entry.id,
                              })
                            }
                            disabled={isProcessingEntryPhoto}
                            aria-label={`Chụp ảnh cho ${formatExactCurrencyVND(entry.amount)}`}
                            title="Chụp ảnh khoản chi"
                            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-brand-primary hover:bg-brand-soft transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Camera className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditEntryModal(entry)}
                          aria-label={`Sửa ${formatExactCurrencyVND(entry.amount)}`}
                          title="Sửa khoản chi"
                          className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-brand-primary hover:bg-brand-soft active:bg-brand-soft-hover transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEntry(entry.id)}
                          aria-label={`Xóa ${formatExactCurrencyVND(entry.amount)}`}
                          title="Xóa khoản chi"
                          className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 active:bg-rose-100 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}

            {/* Add Expense Entry Form (BELOW list) */}
            <form
              onSubmit={handleAddEntry}
              noValidate
              className="p-3.5 sm:p-4 border-t border-slate-200 bg-slate-50/70 space-y-2.5"
            >
              <div className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-5 sm:col-span-4">
                  <label
                    htmlFor="entry-amount-input"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Số tiền <span className="text-brand-primary">*</span>
                  </label>
                  <div className="relative">
                    <input
                      ref={entryAmountRef}
                      id="entry-amount-input"
                      type="text"
                      inputMode="numeric"
                      required
                      value={entryAmountInput}
                      onChange={(e) => {
                        setEntryAmountInput(formatInputNumber(e.target.value));
                        if (entryError) setEntryError(null);
                        entryVoice.clearFeedback();
                      }}
                      placeholder="0"
                      className="w-full h-11 pl-3 pr-10 text-sm font-bold text-slate-900 bg-white border border-slate-300 rounded-xl focus:border-brand-primary focus:outline-none font-mono-num tabular-nums placeholder:font-normal placeholder:text-slate-400"
                    />
                    <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
                      <VoiceMoneyButton voice={entryVoice} size="xs" />
                    </div>
                  </div>
                </div>

                <div className="col-span-5 sm:col-span-4">
                  <label
                    htmlFor="entry-detail-input"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Chi tiết
                  </label>
                  <input
                    id="entry-detail-input"
                    type="text"
                    value={entryDetailInput}
                    onChange={(e) => setEntryDetailInput(e.target.value)}
                    placeholder="Chi tiết..."
                    className="w-full h-11 px-3 text-sm bg-white border border-slate-300 rounded-xl focus:border-brand-primary focus:outline-none placeholder:text-slate-400"
                  />
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <span className="block text-xs font-semibold text-slate-700 mb-1 text-center">
                    Ảnh
                  </span>
                  {entryDraftImage ? (
                    <button
                      type="button"
                      onClick={() => setEntryPreview({ mode: 'draft' })}
                      aria-label="Xem ảnh khoản chi hoặc chụp lại"
                      title="Xem ảnh / chụp lại"
                      className="w-full h-11 rounded-xl overflow-hidden border-2 border-brand-primary bg-slate-100 cursor-pointer hover:opacity-90 active:scale-95 transition-all block"
                    >
                      <img
                        src={entryDraftImage}
                        alt="Ảnh khoản chi"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => triggerEntryCamera({ mode: 'draft' })}
                      disabled={isProcessingEntryPhoto}
                      aria-label="Chụp ảnh khoản chi"
                      title="Chụp ảnh"
                      className="w-full h-11 rounded-xl border border-dashed border-slate-300 bg-white hover:border-brand-primary hover:bg-brand-soft hover:text-brand-primary text-slate-500 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Camera className="w-4 h-4 shrink-0" />
                    </button>
                  )}
                </div>

                <div className="col-span-12 -mt-1 empty:hidden">
                  <AmountSuggestionBar
                    value={entryAmountInput}
                    voice={entryVoice}
                    exampleHint="150 nghìn"
                    className="mt-0"
                    onSelect={(amt) => {
                      setEntryAmountInput(formatInputNumber(amt));
                      if (entryError) setEntryError(null);
                    }}
                  />
                </div>

                <div className="col-span-12 sm:col-span-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => triggerEntryUpload({ mode: 'draft' })}
                    disabled={isProcessingEntryPhoto}
                    title="Tải ảnh từ thiết bị"
                    className="h-11 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50 sm:px-2.5"
                  >
                    <ImagePlus className="w-4 h-4 text-slate-500 shrink-0" />
                    <span className="sm:hidden">{entryDraftImage ? 'Đổi ảnh' : 'Tải ảnh'}</span>
                  </button>
                  <button
                    type="submit"
                    className="flex-1 h-11 px-4 bg-brand-primary hover:bg-brand-primary-hover active:scale-[0.99] text-white rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    <span>Thêm</span>
                  </button>
                </div>
              </div>

              {entryError && (
                <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span>{entryError}</span>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* ==================== POPUP: CREATE / EDIT TICKET ==================== */}
      <AnimatePresence>
        {isTicketModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
            onClick={() => setIsTicketModalOpen(false)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-4 pb-[max(20px,env(safe-area-inset-bottom))] max-h-[90vh] overflow-y-auto"
            >
              <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mb-3 sm:hidden" />

              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h2 className="text-base font-bold text-slate-900">
                  {editingTicketId ? 'Sửa phiếu' : 'Tạo phiếu'}
                </h2>
                <button
                  type="button"
                  onClick={() => setIsTicketModalOpen(false)}
                  aria-label="Đóng"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveTicket} noValidate className="space-y-3.5 pt-3.5">
                <div>
                  <label
                    htmlFor="modal-budget-amount"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Số tiền <span className="text-brand-primary">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="modal-budget-amount"
                      type="text"
                      inputMode="numeric"
                      required
                      value={budgetInput}
                      onChange={(e) => {
                        setBudgetInput(formatInputNumber(e.target.value));
                        if (modalError) setModalError(null);
                        budgetVoice.clearFeedback();
                      }}
                      placeholder="Nhập số tiền..."
                      className="w-full h-12 pl-3.5 pr-20 text-lg font-bold text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-brand-primary focus:outline-none font-mono-num tabular-nums placeholder:font-normal placeholder:text-sm placeholder:text-slate-400"
                    />
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                      <span className="text-[11px] font-bold text-slate-400 select-none">
                        VNĐ
                      </span>
                      <VoiceMoneyButton voice={budgetVoice} size="sm" />
                    </div>
                  </div>
                  <AmountSuggestionBar
                    value={budgetInput}
                    voice={budgetVoice}
                    exampleHint="5 triệu"
                    onSelect={(amt) => {
                      setBudgetInput(formatInputNumber(amt));
                      if (modalError) setModalError(null);
                    }}
                  />
                </div>

                <div>
                  <label
                    htmlFor="modal-ticket-title"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Tên phiếu
                  </label>
                  <input
                    id="modal-ticket-title"
                    type="text"
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    placeholder="Nhập tên phiếu..."
                    className="w-full h-11 px-3.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-brand-primary focus:outline-none placeholder:text-slate-400"
                  />
                </div>

                <DateTimePickerField
                  id="modal-ticket-date"
                  label="Ngày"
                  mode="date"
                  value={dateInput}
                  onChange={(val) => setDateInput(val || getTodayDateInput())}
                  placeholder="Chọn ngày..."
                />

                {modalError && (
                  <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex items-center gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    <span>{modalError}</span>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsTicketModalOpen(false)}
                    className="flex-1 h-11 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="flex-1 h-11 bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover text-white rounded-xl text-sm font-bold shadow-xs transition-all cursor-pointer"
                  >
                    {editingTicketId ? 'Lưu' : 'Tạo phiếu'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ==================== POPUP: EDIT EXPENSE ENTRY ==================== */}
      <AnimatePresence>
        {editingEntry && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
            onClick={() => setEditingEntry(null)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-4 pb-[max(20px,env(safe-area-inset-bottom))]"
            >
              <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mb-3 sm:hidden" />

              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h2 className="text-base font-bold text-slate-900">Sửa khoản chi</h2>
                <button
                  type="button"
                  onClick={() => setEditingEntry(null)}
                  aria-label="Đóng"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEditedEntry} noValidate className="space-y-3 pt-3.5">
                <div>
                  <label
                    htmlFor="edit-entry-amount"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Số tiền <span className="text-brand-primary">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="edit-entry-amount"
                      type="text"
                      inputMode="numeric"
                      required
                      value={editEntryAmount}
                      onChange={(e) => {
                        setEditEntryAmount(formatInputNumber(e.target.value));
                        if (editEntryError) setEditEntryError(null);
                        editEntryVoice.clearFeedback();
                      }}
                      placeholder="0"
                      className="w-full h-11 pl-3.5 pr-16 text-base font-bold text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-brand-primary focus:outline-none font-mono-num tabular-nums"
                    />
                    <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-400 select-none">
                        ₫
                      </span>
                      <VoiceMoneyButton voice={editEntryVoice} size="sm" />
                    </div>
                  </div>
                  <AmountSuggestionBar
                    value={editEntryAmount}
                    voice={editEntryVoice}
                    exampleHint="150 nghìn"
                    onSelect={(amt) => {
                      setEditEntryAmount(formatInputNumber(amt));
                      if (editEntryError) setEditEntryError(null);
                    }}
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-entry-detail"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Chi tiết
                  </label>
                  <input
                    id="edit-entry-detail"
                    type="text"
                    value={editEntryDetail}
                    onChange={(e) => setEditEntryDetail(e.target.value)}
                    placeholder="Chi tiết..."
                    className="w-full h-11 px-3.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-brand-primary focus:outline-none placeholder:text-slate-400"
                  />
                </div>

                {selectedTicket && (
                  <div>
                    <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Ảnh hóa đơn
                    </span>
                    <div className="flex items-center gap-2.5">
                      {editingEntry.image ? (
                        <button
                          type="button"
                          onClick={() =>
                            setEntryPreview({
                              mode: 'saved',
                              ticketId: selectedTicket.id,
                              entryId: editingEntry.id,
                            })
                          }
                          className="w-14 h-14 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0 cursor-pointer hover:opacity-90"
                        >
                          <img
                            src={editingEntry.image}
                            alt="Ảnh khoản chi"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ) : null}
                      <div className="flex-1 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            triggerEntryCamera({
                              mode: 'saved',
                              ticketId: selectedTicket.id,
                              entryId: editingEntry.id,
                            })
                          }
                          disabled={isProcessingEntryPhoto}
                          className="flex-1 h-10 px-3 rounded-xl bg-brand-soft border border-brand-border text-brand-deep text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>{editingEntry.image ? 'Chụp lại' : 'Chụp ảnh'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            triggerEntryUpload({
                              mode: 'saved',
                              ticketId: selectedTicket.id,
                              entryId: editingEntry.id,
                            })
                          }
                          disabled={isProcessingEntryPhoto}
                          className="h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span>Tải ảnh</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {editEntryError && (
                  <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex items-center gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    <span>{editEntryError}</span>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingEntry(null)}
                    className="flex-1 h-11 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="flex-1 h-11 bg-brand-primary hover:bg-brand-primary-hover text-white rounded-xl text-sm font-bold cursor-pointer"
                  >
                    Lưu
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ==================== POPUP: PHOTO SOURCE (CAMERA / UPLOAD) ==================== */}
      <AnimatePresence>
        {photoSheetTicketId && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
            onClick={() => setPhotoSheetTicketId(null)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-xs bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-4 pb-[max(20px,env(safe-area-inset-bottom))] space-y-2.5"
            >
              <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />

              <div className="flex items-center justify-between pb-1">
                <h3 className="text-sm font-bold text-slate-900">Thêm ảnh</h3>
                <button
                  type="button"
                  onClick={() => setPhotoSheetTicketId(null)}
                  aria-label="Đóng"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={triggerCameraCapture}
                className="w-full h-12 px-4 bg-brand-soft hover:bg-brand-soft-hover border border-brand-border text-brand-deep rounded-xl text-sm font-bold flex items-center gap-3 transition-colors cursor-pointer"
              >
                <Camera className="w-5 h-5 text-brand-primary shrink-0" />
                <span>Chụp ảnh</span>
              </button>

              <button
                type="button"
                onClick={triggerImageUpload}
                className="w-full h-12 px-4 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 rounded-xl text-sm font-bold flex items-center gap-3 transition-colors cursor-pointer"
              >
                <ImagePlus className="w-5 h-5 text-slate-600 shrink-0" />
                <span>Tải ảnh từ thiết bị</span>
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ==================== POPUP: IMAGE LIGHTBOX PREVIEW ==================== */}
      <AnimatePresence>
        {previewImage && activePreviewSrc && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 bg-slate-950/92 backdrop-blur-sm flex flex-col items-center justify-center p-4"
            onClick={() => setPreviewImage(null)}
          >
            {/* Top Controls */}
            <div
              className="fixed top-[max(12px,env(safe-area-inset-top))] left-4 right-4 flex items-center justify-between gap-2"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="text-xs font-bold text-white/80 font-mono-num">
                {previewImages.length > 1
                  ? `${previewImage.index + 1} / ${previewImages.length}`
                  : ''}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDeleteImage(previewImage.ticketId, previewImage.index)}
                  aria-label="Xóa ảnh"
                  className="w-10 h-10 rounded-full bg-white/15 hover:bg-rose-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewImage(null)}
                  aria-label="Đóng ảnh"
                  className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Image + Prev/Next */}
            <div
              className="relative max-w-full max-h-[82vh] flex items-center justify-center"
              onClick={(e) => e.stopPropagation()}
            >
              {previewImages.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setPreviewImage({
                      ticketId: previewImage.ticketId,
                      index: (previewImage.index - 1 + previewImages.length) % previewImages.length,
                    })
                  }
                  aria-label="Ảnh trước"
                  className="fixed left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}

              <img
                src={activePreviewSrc}
                alt={`Ảnh phiếu ${previewImage.index + 1}`}
                referrerPolicy="no-referrer"
                className="max-w-[92vw] max-h-[80vh] rounded-xl object-contain shadow-2xl"
              />

              {previewImages.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setPreviewImage({
                      ticketId: previewImage.ticketId,
                      index: (previewImage.index + 1) % previewImages.length,
                    })
                  }
                  aria-label="Ảnh tiếp theo"
                  className="fixed right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================== POPUP: DELETE TICKET CONFIRM ==================== */}
      <AnimatePresence>
        {ticketToDelete && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
            onClick={() => setTicketToDelete(null)}
          >
            <motion.div
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 30, opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-4 pb-[max(20px,env(safe-area-inset-bottom))] space-y-4"
            >
              <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">Xóa phiếu?</h3>
                <p className="text-xs text-slate-600 break-words">
                  {getTicketDisplayName(ticketToDelete)} · {ticketToDelete.entries.length} khoản
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTicketToDelete(null)}
                  className="flex-1 h-11 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteTicket}
                  className="flex-1 h-11 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-sm font-bold cursor-pointer"
                >
                  Xóa
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ==================== POPUP: MONTH / DATE RANGE FILTER ==================== */}
      <AnimatePresence>
        {activeFilterPopup && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
            onClick={() => setActiveFilterPopup(null)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-4 pb-[max(20px,env(safe-area-inset-bottom))] space-y-3"
            >
              <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />

              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900">
                  {activeFilterPopup === 'month' ? 'Chọn tháng' : 'Từ ngày - Đến ngày'}
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveFilterPopup(null)}
                  aria-label="Đóng"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {activeFilterPopup === 'month' ? (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setFilterMonth('all');
                      setActiveFilterPopup(null);
                    }}
                    className={`w-full h-11 px-3.5 rounded-xl border text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${
                      filterMonth === 'all'
                        ? 'bg-brand-soft border-brand-primary text-brand-deep'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>Tất cả tháng</span>
                    {filterMonth === 'all' && <Check className="w-4 h-4 text-brand-primary" />}
                  </button>

                  <div className="grid grid-cols-3 gap-2">
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
                      const selected = filterMonth === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            setFilterMonth(m);
                            setFilterFromDate('');
                            setFilterToDate('');
                            setActiveFilterPopup(null);
                          }}
                          className={`h-11 rounded-xl border text-xs font-bold flex items-center justify-center transition-colors cursor-pointer ${
                            selected
                              ? 'bg-gradient-to-r from-brand-primary to-brand-secondary border-brand-primary text-white shadow-xs'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 active:bg-slate-100'
                          }`}
                        >
                          Tháng {m}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <form onSubmit={handleApplyDateRange} noValidate className="space-y-3">
                  <DateTimePickerField
                    id="filter-from-date"
                    label="Từ ngày"
                    mode="date"
                    value={draftFromDate}
                    max={draftToDate || undefined}
                    clearable
                    onChange={(val) => {
                      setDraftFromDate(val);
                      if (dateRangeError) setDateRangeError(null);
                    }}
                    placeholder="Chọn ngày..."
                  />

                  <DateTimePickerField
                    id="filter-to-date"
                    label="Đến ngày"
                    mode="date"
                    value={draftToDate}
                    min={draftFromDate || undefined}
                    clearable
                    onChange={(val) => {
                      setDraftToDate(val);
                      if (dateRangeError) setDateRangeError(null);
                    }}
                    placeholder="Chọn ngày..."
                  />

                  {dateRangeError && (
                    <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex items-center gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      <span>{dateRangeError}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleClearDateRange}
                      className="flex-1 h-11 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold transition-colors cursor-pointer"
                    >
                      Xóa
                    </button>
                    <button
                      type="submit"
                      className="flex-1 h-11 bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover text-white rounded-xl text-sm font-bold shadow-xs transition-all cursor-pointer"
                    >
                      Áp dụng
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* ==================== POPUP: ENTRY PHOTO LIGHTBOX & RETAKE ==================== */}
      <AnimatePresence>
        {entryPreview && activeEntryPreviewSrc && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-[60] bg-slate-950/92 backdrop-blur-sm flex flex-col items-center justify-center p-4"
            onClick={() => setEntryPreview(null)}
          >
            <div
              className="fixed top-[max(12px,env(safe-area-inset-top))] left-4 right-4 flex items-center justify-between gap-2"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="text-xs font-semibold text-white/90 truncate pr-2">
                {activeEntryPreviewLabel}
              </span>
              <button
                type="button"
                onClick={() => setEntryPreview(null)}
                aria-label="Đóng ảnh"
                className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div
              className="max-w-full max-h-[72vh] flex items-center justify-center"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={activeEntryPreviewSrc}
                alt={activeEntryPreviewLabel || 'Ảnh khoản chi'}
                referrerPolicy="no-referrer"
                className="max-w-[92vw] max-h-[70vh] rounded-xl object-contain shadow-2xl"
              />
            </div>

            <div
              className="fixed bottom-[max(18px,env(safe-area-inset-bottom))] left-4 right-4 max-w-sm mx-auto flex items-center gap-2"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => triggerEntryCamera(entryPreview)}
                disabled={isProcessingEntryPhoto}
                className="flex-1 h-11 px-3 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span>Chụp lại</span>
              </button>
              <button
                type="button"
                onClick={() => triggerEntryUpload(entryPreview)}
                disabled={isProcessingEntryPhoto}
                className="flex-1 h-11 px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <ImagePlus className="w-4 h-4 shrink-0" />
                <span>Tải ảnh khác</span>
              </button>
              <button
                type="button"
                onClick={() => handleRemoveEntryPhoto(entryPreview)}
                aria-label="Xóa ảnh"
                className="w-11 h-11 rounded-xl bg-white/15 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================== POPUP: LARK SHEET SETUP GUIDE ==================== */}
      <AnimatePresence>
        {isLarkInfoOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
            onClick={() => setIsLarkInfoOpen(false)}
          >
            <motion.div
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 30, opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-4 pb-[max(20px,env(safe-area-inset-bottom))] space-y-3"
            >
              <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900">Kết nối Lark Sheet</h3>
                <button
                  type="button"
                  onClick={() => setIsLarkInfoOpen(false)}
                  aria-label="Đóng"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
                <p>
                  Thêm các biến môi trường sau vào <strong>Vercel Environment Variables</strong> rồi deploy lại:
                </p>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-mono-num text-[11px] text-slate-800 space-y-1">
                  <div>LARK_APP_ID</div>
                  <div>LARK_APP_SECRET</div>
                  <div>LARK_SPREADSHEET_TOKEN</div>
                  <div>LARK_SHEET_ID (tuỳ chọn)</div>
                  <div>LARK_BASE_URL (tuỳ chọn)</div>
                </div>
                <p>
                  Cấp quyền <strong className="font-mono-num">sheets:spreadsheet</strong> cho Custom App trên Lark Developer và mời app vào file Lark Sheet với quyền chỉnh sửa.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsLarkInfoOpen(false)}
                className="w-full h-10 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Đã hiểu
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
