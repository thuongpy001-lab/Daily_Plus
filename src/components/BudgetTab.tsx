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
} from 'lucide-react';
import { BudgetEntry, BudgetSession } from '../types';
import { STORAGE_KEYS } from '../constants';
import {
  formatExactCurrencyVND,
  formatInputNumber,
  parseFormattedNumber,
} from '../utils/formatters';
import { DateTimePickerField } from './DateTimePickerField';

const MAX_IMAGE_DIMENSION = 1000;
const IMAGE_JPEG_QUALITY = 0.72;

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

function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh'));
    reader.readAsDataURL(file);
  });
}

async function compressImageFile(file: File): Promise<string> {
  const rawDataUrl = await readFileAsDataURL(file);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
          if (width >= height) {
            height = Math.round((height * MAX_IMAGE_DIMENSION) / width);
            width = MAX_IMAGE_DIMENSION;
          } else {
            width = Math.round((width * MAX_IMAGE_DIMENSION) / height);
            height = MAX_IMAGE_DIMENSION;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', IMAGE_JPEG_QUALITY);
        resolve(compressed || rawDataUrl);
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

function persistTickets(list: BudgetSession[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEYS.BUDGET_SESSIONS, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

function loadInitialTickets(): BudgetSession[] {
  let list: BudgetSession[] = [];
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.BUDGET_SESSIONS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    }
  } catch {
    // Fallback to empty list
  }

  // One-time migration if a previous unsaved draft existed in BUDGET_ACTIVE_SESSION
  try {
    const draftRaw = localStorage.getItem(STORAGE_KEYS.BUDGET_ACTIVE_SESSION);
    if (draftRaw) {
      const draft = JSON.parse(draftRaw) as BudgetSession;
      if (
        draft &&
        typeof draft.id === 'string' &&
        Array.isArray(draft.entries) &&
        (draft.budgetAmount > 0 || draft.entries.length > 0) &&
        !list.some((s) => s.id === draft.id)
      ) {
        list = [draft, ...list];
        persistTickets(list);
      }
      localStorage.removeItem(STORAGE_KEYS.BUDGET_ACTIVE_SESSION);
    }
  } catch {
    // Ignore migration errors
  }

  return list;
}

export const BudgetTab: React.FC = () => {
  const [tickets, setTickets] = useState<BudgetSession[]>(() => loadInitialTickets());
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
  const [entryError, setEntryError] = useState<string | null>(null);
  const entryAmountRef = useRef<HTMLInputElement | null>(null);

  const ticketsRef = useRef(tickets);
  ticketsRef.current = tickets;

  const showStorageError = (msg: string) => {
    setStorageError(msg);
    window.setTimeout(() => {
      setStorageError((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  const commitTickets = (updater: (prev: BudgetSession[]) => BudgetSession[]): boolean => {
    const next = updater(ticketsRef.current);
    if (!persistTickets(next)) {
      showStorageError('Bộ nhớ đầy, hãy xóa bớt ảnh cũ.');
      return false;
    }
    ticketsRef.current = next;
    setTickets(next);
    return true;
  };

  // Close active popup on Escape & navigate lightbox with arrow keys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewImage) setPreviewImage(null);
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

  const handleOpenTicket = (ticketId: string) => {
    setSelectedTicketId(ticketId);
    setEntryAmountInput('');
    setEntryDetailInput('');
    setEntryError(null);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleBackToList = () => {
    setSelectedTicketId(null);
    setEntryAmountInput('');
    setEntryDetailInput('');
    setEntryError(null);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleConfirmDeleteTicket = () => {
    if (!ticketToDelete) return;
    const id = ticketToDelete.id;
    commitTickets((prev) => prev.filter((t) => t.id !== id));
    if (selectedTicketId === id) {
      setSelectedTicketId(null);
    }
    if (previewImage?.ticketId === id) {
      setPreviewImage(null);
    }
    setTicketToDelete(null);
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

    const newEntry: BudgetEntry = {
      id: `be_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      amount: parsedAmount,
      detail: entryDetailInput.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    const nowIso = new Date().toISOString();
    commitTickets((prev) =>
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

    setEntryAmountInput('');
    setEntryDetailInput('');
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
    commitTickets((prev) =>
      prev.map((t) =>
        t.id === selectedTicket.id
          ? {
              ...t,
              entries: t.entries.map((item) =>
                item.id === editingEntry.id
                  ? {
                      ...item,
                      amount: parsedAmount,
                      detail: editEntryDetail.trim() || undefined,
                    }
                  : item
              ),
              updatedAt: nowIso,
            }
          : t
      )
    );

    setEditingEntry(null);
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

  return (
    <div className="max-w-6xl mx-auto">
      {/* Hidden native inputs for camera capture & device upload */}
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

      {storageError && (
        <div className="mb-3 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
          <span>{storageError}</span>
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
              className="h-11 px-4 bg-gradient-to-r from-[#E85627] to-[#F79A2E] hover:from-[#D1481C] hover:to-[#E5881D] active:scale-[0.98] text-white rounded-xl text-sm font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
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
                  ? 'bg-[#FFF3EE] border-[#FAD4C5] text-[#C94218]'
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
                  ? 'bg-[#FFF3EE] border-[#FAD4C5] text-[#C94218]'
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
                className="h-10 px-3 text-xs font-semibold text-[#E85627] bg-[#FFF3EE] hover:bg-[#FFE6DB] rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Bỏ lọc
              </button>
            )}
          </div>

          {/* Ticket List */}
          {tickets.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 py-12 px-4 text-center space-y-3">
              <p className="text-sm font-medium text-slate-500">Chưa có phiếu nào</p>
              <button
                type="button"
                onClick={openCreateModal}
                className="h-10 px-4 bg-[#FFF3EE] hover:bg-[#FFE6DB] text-[#C94218] border border-[#FAD4C5] rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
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
                    className="bg-white rounded-2xl border border-slate-200 hover:border-[#FAD4C5] active:scale-[0.995] transition-all p-3.5 sm:p-4 cursor-pointer select-none shadow-2xs flex flex-col justify-between"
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
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-[#E85627] hover:bg-[#FFF3EE] transition-colors cursor-pointer"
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
                            <div className="text-xs sm:text-sm font-bold text-[#E85627] font-mono-num tabular-nums truncate sm:mt-0.5">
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
                                tOver ? 'bg-rose-500' : 'bg-gradient-to-r from-[#E85627] to-[#F79A2E]'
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
                className="w-10 h-10 bg-white border border-slate-200 hover:bg-[#FFF3EE] hover:border-[#FAD4C5] text-[#E85627] rounded-xl flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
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
                <Edit3 className="w-4 h-4 text-[#E85627]" />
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
                isOverBudget ? 'text-rose-700' : 'text-[#F79A2E]'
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
                    isOverBudget ? 'bg-rose-600' : 'bg-gradient-to-r from-[#E85627] to-[#F79A2E]'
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
                className="w-14 h-14 rounded-xl border border-dashed border-slate-300 bg-white hover:border-[#E85627] hover:text-[#E85627] text-slate-400 flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-50"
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

                      <div className="flex items-center shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditEntryModal(entry)}
                          aria-label={`Sửa ${formatExactCurrencyVND(entry.amount)}`}
                          title="Sửa khoản chi"
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-[#E85627] hover:bg-[#FFF3EE] active:bg-[#FFE6DB] transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEntry(entry.id)}
                          aria-label={`Xóa ${formatExactCurrencyVND(entry.amount)}`}
                          title="Xóa khoản chi"
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 active:bg-rose-100 transition-colors cursor-pointer"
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
              <div className="grid grid-cols-12 gap-2">
                <div className="col-span-5 sm:col-span-4">
                  <label
                    htmlFor="entry-amount-input"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Số tiền <span className="text-[#E85627]">*</span>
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
                      }}
                      placeholder="0"
                      className="w-full h-11 pl-3 pr-7 text-sm font-bold text-slate-900 bg-white border border-slate-300 rounded-xl focus:border-[#E85627] focus:outline-none font-mono-num tabular-nums placeholder:font-normal placeholder:text-slate-400"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 select-none">
                      ₫
                    </span>
                  </div>
                </div>

                <div className="col-span-7 sm:col-span-5">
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
                    className="w-full h-11 px-3 text-sm bg-white border border-slate-300 rounded-xl focus:border-[#E85627] focus:outline-none placeholder:text-slate-400"
                  />
                </div>

                <div className="col-span-12 sm:col-span-3 flex items-end">
                  <button
                    type="submit"
                    className="w-full h-11 px-4 bg-[#E85627] hover:bg-[#D1481C] active:scale-[0.99] text-white rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer whitespace-nowrap"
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
                    Số tiền <span className="text-[#E85627]">*</span>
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
                      }}
                      placeholder="Nhập số tiền..."
                      className="w-full h-12 pl-3.5 pr-12 text-lg font-bold text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-[#E85627] focus:outline-none font-mono-num tabular-nums placeholder:font-normal placeholder:text-sm placeholder:text-slate-400"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 select-none">
                      VNĐ
                    </span>
                  </div>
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
                    className="w-full h-11 px-3.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-[#E85627] focus:outline-none placeholder:text-slate-400"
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
                    className="flex-1 h-11 bg-gradient-to-r from-[#E85627] to-[#F79A2E] hover:from-[#D1481C] hover:to-[#E5881D] text-white rounded-xl text-sm font-bold shadow-xs transition-all cursor-pointer"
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
                    Số tiền <span className="text-[#E85627]">*</span>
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
                      }}
                      placeholder="0"
                      className="w-full h-11 pl-3.5 pr-9 text-base font-bold text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-[#E85627] focus:outline-none font-mono-num tabular-nums"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 select-none">
                      ₫
                    </span>
                  </div>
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
                    className="w-full h-11 px-3.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-[#E85627] focus:outline-none placeholder:text-slate-400"
                  />
                </div>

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
                    className="flex-1 h-11 bg-[#E85627] hover:bg-[#D1481C] text-white rounded-xl text-sm font-bold cursor-pointer"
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
                className="w-full h-12 px-4 bg-[#FFF3EE] hover:bg-[#FFE6DB] border border-[#FAD4C5] text-[#C94218] rounded-xl text-sm font-bold flex items-center gap-3 transition-colors cursor-pointer"
              >
                <Camera className="w-5 h-5 text-[#E85627] shrink-0" />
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
                        ? 'bg-[#FFF3EE] border-[#E85627] text-[#C94218]'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>Tất cả tháng</span>
                    {filterMonth === 'all' && <Check className="w-4 h-4 text-[#E85627]" />}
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
                              ? 'bg-gradient-to-r from-[#E85627] to-[#F79A2E] border-[#E85627] text-white shadow-xs'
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
                      className="flex-1 h-11 bg-gradient-to-r from-[#E85627] to-[#F79A2E] hover:from-[#D1481C] hover:to-[#E5881D] text-white rounded-xl text-sm font-bold shadow-xs transition-all cursor-pointer"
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
    </div>
  );
};
