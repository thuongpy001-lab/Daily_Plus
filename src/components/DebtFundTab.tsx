import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Plus,
  Trash2,
  Edit3,
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  AlertTriangle,
  HandCoins,
  Calendar,
  Search,
} from 'lucide-react';
import { DebtEntry, DebtFund } from '../types';
import {
  formatExactCurrencyVND,
  formatInputNumber,
  parseFormattedNumber,
} from '../utils/formatters';
import {
  getDebtFundTotals,
  loadInitialDebtFunds,
  persistDebtFunds,
} from '../utils/debtStorage';
import { DateTimePickerField } from './DateTimePickerField';
import { useVoiceMoneyInput } from '../hooks/useVoiceMoneyInput';
import { AmountSuggestionBar, VoiceMoneyButton } from './MoneyAssistBar';

interface DebtFundTabProps {
  externalFunds?: DebtFund[];
  onFundsChange?: (next: DebtFund[]) => void;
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

function formatShortDateVN(isoOrDate: string): string {
  if (!isoOrDate) return '';
  const datePart = isoOrDate.slice(0, 10);
  const parts = datePart.split('-');
  if (parts.length !== 3) return isoOrDate;
  const currentYear = String(new Date().getFullYear());
  if (parts[0] === currentYear) return `${parts[2]}/${parts[1]}`;
  return `${parts[2]}/${parts[1]}/${parts[0].slice(-2)}`;
}

export const DebtFundTab: React.FC<DebtFundTabProps> = ({
  externalFunds,
  onFundsChange,
}) => {
  const [funds, setFunds] = useState<DebtFund[]>(
    () => externalFunds ?? loadInitialDebtFunds()
  );
  const [selectedFundId, setSelectedFundId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [storageError, setStorageError] = useState<string | null>(null);

  // Create / Edit debt fund modal
  const [isFundModalOpen, setIsFundModalOpen] = useState(false);
  const [editingFundId, setEditingFundId] = useState<string | null>(null);
  const [fundTitleInput, setFundTitleInput] = useState('');
  const [fundDateInput, setFundDateInput] = useState(() => getTodayDateInput());
  const [fundNoteInput, setFundNoteInput] = useState('');
  const [fundModalError, setFundModalError] = useState<string | null>(null);

  // Delete fund confirm modal
  const [fundToDelete, setFundToDelete] = useState<DebtFund | null>(null);

  // Inline add debt entry state (inside fund detail)
  const [entryDetailInput, setEntryDetailInput] = useState('');
  const [entryAmountInput, setEntryAmountInput] = useState('');
  const [entryError, setEntryError] = useState<string | null>(null);
  const entryAmountRef = useRef<HTMLInputElement | null>(null);

  // Edit debt entry modal state
  const [editingEntry, setEditingEntry] = useState<DebtEntry | null>(null);
  const [editEntryDetail, setEditEntryDetail] = useState('');
  const [editEntryAmount, setEditEntryAmount] = useState('');
  const [editEntryError, setEditEntryError] = useState<string | null>(null);

  const fundsRef = useRef(funds);
  fundsRef.current = funds;

  useEffect(() => {
    if (externalFunds && externalFunds !== fundsRef.current) {
      fundsRef.current = externalFunds;
      setFunds(externalFunds);
      setSelectedFundId((prev) =>
        prev && !externalFunds.some((f) => f.id === prev) ? null : prev
      );
    }
  }, [externalFunds]);

  const entryVoice = useVoiceMoneyInput({
    exampleHint: '2 triệu 500',
    onAmount: (amt) => {
      setEntryAmountInput(formatInputNumber(amt));
      if (entryError) setEntryError(null);
    },
  });

  const editEntryVoice = useVoiceMoneyInput({
    exampleHint: '500 nghìn',
    onAmount: (amt) => {
      setEditEntryAmount(formatInputNumber(amt));
      if (editEntryError) setEditEntryError(null);
    },
  });

  const commitFunds = (updater: (prev: DebtFund[]) => DebtFund[]): boolean => {
    const next = updater(fundsRef.current);
    if (!persistDebtFunds(next)) {
      setStorageError('Bộ nhớ đầy, chưa lưu được dữ liệu quỹ nợ.');
      window.setTimeout(() => setStorageError(null), 3500);
      return false;
    }
    fundsRef.current = next;
    setFunds(next);
    onFundsChange?.(next);
    return true;
  };

  // Escape closes top-most modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (editingEntry) setEditingEntry(null);
      else if (fundToDelete) setFundToDelete(null);
      else if (isFundModalOpen) setIsFundModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingEntry, fundToDelete, isFundModalOpen]);

  const selectedFund = useMemo(
    () => (selectedFundId ? funds.find((f) => f.id === selectedFundId) ?? null : null),
    [funds, selectedFundId]
  );

  // Grand summary across all debt funds
  const grandTotals = useMemo(() => {
    let totalRecorded = 0;
    let totalPaid = 0;
    let totalRemaining = 0;
    let totalEntries = 0;
    let unpaidEntries = 0;
    for (const f of funds) {
      const t = getDebtFundTotals(f);
      totalRecorded += t.totalRecorded;
      totalPaid += t.totalPaid;
      totalRemaining += t.totalRemaining;
      totalEntries += t.paidCount + t.unpaidCount;
      unpaidEntries += t.unpaidCount;
    }
    return {
      totalRecorded,
      totalPaid,
      totalRemaining,
      totalEntries,
      unpaidEntries,
    };
  }, [funds]);

  const filteredFunds = useMemo(() => {
    const sorted = [...funds].sort((a, b) =>
      (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
    );
    const q = searchTerm.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter(
      (f) =>
        f.title.toLowerCase().includes(q) ||
        (f.note && f.note.toLowerCase().includes(q)) ||
        f.entries.some((e) => e.detail && e.detail.toLowerCase().includes(q))
    );
  }, [funds, searchTerm]);

  // --- Fund Modal Handlers ---
  const openCreateFundModal = () => {
    setEditingFundId(null);
    setFundTitleInput('');
    setFundDateInput(getTodayDateInput());
    setFundNoteInput('');
    setFundModalError(null);
    setIsFundModalOpen(true);
  };

  const openEditFundModal = (fund: DebtFund) => {
    setEditingFundId(fund.id);
    setFundTitleInput(fund.title);
    setFundDateInput(fund.fundDate || getTodayDateInput());
    setFundNoteInput(fund.note || '');
    setFundModalError(null);
    setIsFundModalOpen(true);
  };

  const handleSaveFund = (e: React.FormEvent) => {
    e.preventDefault();
    const title = fundTitleInput.trim();
    if (!title) {
      setFundModalError('Vui lòng nhập tên quỹ nợ.');
      return;
    }
    const nowIso = new Date().toISOString();
    const note = fundNoteInput.trim() || undefined;
    const fundDate = fundDateInput || getTodayDateInput();

    if (editingFundId) {
      const ok = commitFunds((prev) =>
        prev.map((f) =>
          f.id === editingFundId
            ? { ...f, title, fundDate, note, updatedAt: nowIso }
            : f
        )
      );
      if (ok) setIsFundModalOpen(false);
    } else {
      const newFund: DebtFund = {
        id: `df_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title,
        fundDate,
        ...(note ? { note } : {}),
        entries: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const ok = commitFunds((prev) => [newFund, ...prev]);
      if (ok) {
        setIsFundModalOpen(false);
        setSelectedFundId(newFund.id);
        setEntryAmountInput('');
        setEntryDetailInput('');
        setEntryError(null);
      }
    }
  };

  const handleConfirmDeleteFund = () => {
    if (!fundToDelete) return;
    const id = fundToDelete.id;
    commitFunds((prev) => prev.filter((f) => f.id !== id));
    if (selectedFundId === id) {
      setSelectedFundId(null);
    }
    setFundToDelete(null);
  };

  // --- Entry Handlers ---
  const handleAddEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFund) return;
    setEntryError(null);

    const parsedAmount = parseFormattedNumber(entryAmountInput);
    if (parsedAmount <= 0) {
      setEntryError('Nhập số tiền nợ lớn hơn 0 ₫');
      entryAmountRef.current?.focus();
      return;
    }

    const nowIso = new Date().toISOString();
    const newEntry: DebtEntry = {
      id: `de_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      amount: parsedAmount,
      ...(entryDetailInput.trim() ? { detail: entryDetailInput.trim() } : {}),
      createdAt: nowIso,
    };

    const ok = commitFunds((prev) =>
      prev.map((f) =>
        f.id === selectedFund.id
          ? {
              ...f,
              entries: [newEntry, ...f.entries],
              updatedAt: nowIso,
            }
          : f
      )
    );
    if (!ok) return;

    setEntryAmountInput('');
    setEntryDetailInput('');
    entryAmountRef.current?.focus();
  };

  const handleToggleEntryPaid = (entryId: string) => {
    if (!selectedFund) return;
    const nowIso = new Date().toISOString();
    commitFunds((prev) =>
      prev.map((f) =>
        f.id === selectedFund.id
          ? {
              ...f,
              entries: f.entries.map((item) =>
                item.id === entryId ? { ...item, paid: !item.paid } : item
              ),
              updatedAt: nowIso,
            }
          : f
      )
    );
  };

  const handleDeleteEntry = (entryId: string) => {
    if (!selectedFund) return;
    const nowIso = new Date().toISOString();
    commitFunds((prev) =>
      prev.map((f) =>
        f.id === selectedFund.id
          ? {
              ...f,
              entries: f.entries.filter((item) => item.id !== entryId),
              updatedAt: nowIso,
            }
          : f
      )
    );
  };

  const openEditEntryModal = (entry: DebtEntry) => {
    setEditingEntry(entry);
    setEditEntryAmount(formatInputNumber(entry.amount));
    setEditEntryDetail(entry.detail || '');
    setEditEntryError(null);
  };

  const handleSaveEditedEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFund || !editingEntry) return;
    setEditEntryError(null);

    const parsedAmount = parseFormattedNumber(editEntryAmount);
    if (parsedAmount <= 0) {
      setEditEntryError('Nhập số tiền nợ lớn hơn 0 ₫');
      return;
    }

    const nowIso = new Date().toISOString();
    commitFunds((prev) =>
      prev.map((f) =>
        f.id === selectedFund.id
          ? {
              ...f,
              entries: f.entries.map((item) =>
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
          : f
      )
    );
    setEditingEntry(null);
  };

  // --- Shared Modals ---
  const renderModals = () => (
    <>
      {/* Create / Edit Debt Fund Modal */}
      <AnimatePresence>
        {isFundModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
            onClick={() => setIsFundModalOpen(false)}
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-4 pb-[max(20px,env(safe-area-inset-bottom))] flex flex-col max-h-[90dvh]"
            >
              <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mb-3 sm:hidden shrink-0" />
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h3 className="text-base font-bold text-slate-900">
                  {editingFundId ? 'Sửa quỹ nợ' : 'Tạo quỹ nợ mới'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsFundModalOpen(false)}
                  aria-label="Đóng"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveFund} className="pt-3 space-y-3 overflow-y-auto">
                <div>
                  <label
                    htmlFor="debt-fund-title"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Tên quỹ nợ <span className="text-brand-primary">*</span>
                  </label>
                  <input
                    id="debt-fund-title"
                    type="text"
                    autoFocus
                    maxLength={160}
                    value={fundTitleInput}
                    onChange={(e) => {
                      setFundTitleInput(e.target.value);
                      if (fundModalError) setFundModalError(null);
                    }}
                    placeholder="Ví dụ: Trả góp điện thoại, Vay bạn Minh..."
                    className="w-full h-11 px-3.5 text-sm font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary placeholder:font-normal placeholder:text-slate-400"
                  />
                </div>

                <DateTimePickerField
                  id="debt-fund-date"
                  label="Ngày tạo quỹ"
                  mode="date"
                  value={fundDateInput}
                  onChange={setFundDateInput}
                  placeholder="Chọn ngày..."
                />

                <div>
                  <label
                    htmlFor="debt-fund-note"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Ghi chú ngắn (tùy chọn)
                  </label>
                  <input
                    id="debt-fund-note"
                    type="text"
                    maxLength={500}
                    value={fundNoteInput}
                    onChange={(e) => setFundNoteInput(e.target.value)}
                    placeholder="Hạn trả, lãi suất hoặc lưu ý..."
                    className="w-full h-11 px-3.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary placeholder:text-slate-400"
                  />
                </div>

                {fundModalError && (
                  <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex items-center gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    <span>{fundModalError}</span>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsFundModalOpen(false)}
                    className="flex-1 h-11 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer transition-colors"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="flex-1 h-11 text-sm font-bold text-white bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover rounded-xl cursor-pointer shadow-xs transition-all"
                  >
                    {editingFundId ? 'Lưu thay đổi' : 'Tạo quỹ nợ'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit Debt Entry Modal */}
      <AnimatePresence>
        {editingEntry && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
            onClick={() => setEditingEntry(null)}
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-4 pb-[max(20px,env(safe-area-inset-bottom))] flex flex-col max-h-[90dvh]"
            >
              <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mb-3 sm:hidden shrink-0" />
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h3 className="text-base font-bold text-slate-900">Sửa khoản nợ</h3>
                <button
                  type="button"
                  onClick={() => setEditingEntry(null)}
                  aria-label="Đóng"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEditedEntry} className="pt-3 space-y-3 overflow-y-auto">
                <div>
                  <label
                    htmlFor="edit-debt-entry-detail"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Nội dung
                  </label>
                  <input
                    id="edit-debt-entry-detail"
                    type="text"
                    maxLength={300}
                    value={editEntryDetail}
                    onChange={(e) => setEditEntryDetail(e.target.value)}
                    placeholder="Nội dung khoản nợ..."
                    className="w-full h-11 px-3.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary placeholder:text-slate-400"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-debt-entry-amount"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Số tiền nợ (VNĐ) <span className="text-brand-primary">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="edit-debt-entry-amount"
                      type="text"
                      inputMode="numeric"
                      value={editEntryAmount}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[^0-9]/g, '');
                        setEditEntryAmount(raw ? formatInputNumber(Number(raw)) : '');
                        if (editEntryError) setEditEntryError(null);
                      }}
                      placeholder="0"
                      className="w-full h-11 pl-3.5 pr-12 text-base font-bold font-mono-num bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary"
                    />
                    <div className="absolute right-1.5">
                      <VoiceMoneyButton
                        isListening={editEntryVoice.isListening}
                        onClick={editEntryVoice.toggle}
                        size="sm"
                      />
                    </div>
                  </div>
                  <AmountSuggestionBar
                    rawInput={editEntryAmount}
                    onSelect={(amt) => {
                      setEditEntryAmount(formatInputNumber(amt));
                      if (editEntryError) setEditEntryError(null);
                    }}
                    className="mt-1.5"
                  />
                  {editEntryVoice.error && (
                    <p className="mt-1 text-[11px] font-medium text-rose-600">
                      {editEntryVoice.error}
                    </p>
                  )}
                </div>

                {editEntryError && (
                  <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex items-center gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    <span>{editEntryError}</span>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingEntry(null)}
                    className="flex-1 h-11 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer transition-colors"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="flex-1 h-11 text-sm font-bold text-white bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover rounded-xl cursor-pointer shadow-xs transition-all"
                  >
                    Lưu khoản nợ
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Fund Confirmation Modal */}
      <AnimatePresence>
        {fundToDelete && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4"
            onClick={() => setFundToDelete(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ duration: 0.14 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900">Xóa quỹ nợ này?</h3>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    <span className="font-semibold text-slate-800">{fundToDelete.title}</span> ·{' '}
                    {fundToDelete.entries.length} khoản nợ sẽ bị xóa vĩnh viễn.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFundToDelete(null)}
                  className="flex-1 h-10 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteFund}
                  className="flex-1 h-10 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer transition-colors"
                >
                  Xóa quỹ
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );

  // --- DETAIL VIEW (INSIDE A DEBT FUND) ---
  if (selectedFund) {
    const totals = getDebtFundTotals(selectedFund);
    const paidPct =
      totals.totalRecorded > 0
        ? Math.min(100, Math.round((totals.totalPaid / totals.totalRecorded) * 100))
        : 0;

    return (
      <div className="space-y-3.5 max-w-6xl mx-auto">
        {storageError && (
          <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
            {storageError}
          </div>
        )}

        {/* Top bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => {
                setSelectedFundId(null);
                setEntryError(null);
              }}
              aria-label="Quay lại danh sách quỹ nợ"
              className="w-10 h-10 -ml-1.5 rounded-xl flex items-center justify-center text-slate-700 hover:bg-white hover:border hover:border-slate-200 transition-colors cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h2 className="text-base sm:text-xl font-bold text-slate-900 tracking-tight truncate">
                {selectedFund.title}
              </h2>
              <div className="text-[11px] text-slate-500 flex items-center gap-1.5 truncate">
                <span>{formatDateVN(selectedFund.fundDate)}</span>
                {selectedFund.note && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{selectedFund.note}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => openEditFundModal(selectedFund)}
              aria-label="Sửa quỹ nợ"
              title="Sửa quỹ nợ"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-white border border-transparent hover:border-slate-200 cursor-pointer transition-colors"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setFundToDelete(selectedFund)}
              aria-label="Xóa quỹ nợ"
              title="Xóa quỹ nợ"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Fund Total Debt Summary Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-slate-500">Tổng số tiền nợ còn lại</div>
              <div
                className={`mt-0.5 text-2xl sm:text-3xl font-bold font-mono-num tracking-tight ${
                  totals.totalRemaining > 0 ? 'text-brand-deep' : 'text-emerald-700'
                }`}
              >
                {formatExactCurrencyVND(totals.totalRemaining)}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-brand-soft text-brand-primary flex items-center justify-center shrink-0">
              <HandCoins className="w-5 h-5" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 font-mono-num">
            <span>
              Tổng ghi nhận: <strong className="text-slate-900">{formatExactCurrencyVND(totals.totalRecorded)}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Đã trả: <strong className="text-emerald-700">{formatExactCurrencyVND(totals.totalPaid)}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>{totals.unpaidCount} chưa trả / {totals.paidCount} đã trả</span>
          </div>

          {totals.totalRecorded > 0 && (
            <div className="space-y-1">
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-200"
                  style={{ width: `${paidPct}%` }}
                />
              </div>
              <div className="text-[11px] font-medium text-slate-500 text-right tabular-nums">
                Đã thanh toán {paidPct}%
              </div>
            </div>
          )}
        </div>

        {/* Inline Add Debt Entry Form */}
        <form
          onSubmit={handleAddEntry}
          className="bg-white rounded-2xl border border-brand-border p-3.5 sm:p-4 shadow-xs space-y-2.5"
        >
          <div className="text-xs font-bold text-slate-800">Thêm khoản nợ mới</div>

          <div className="grid grid-cols-12 gap-2">
            <div className="col-span-12 sm:col-span-5">
              <input
                type="text"
                maxLength={300}
                value={entryDetailInput}
                onChange={(e) => setEntryDetailInput(e.target.value)}
                placeholder="Nội dung (VD: Trả góp kỳ 1, vay tiền ăn...)"
                className="w-full h-11 px-3 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary placeholder:text-slate-400"
              />
            </div>

            <div className="col-span-8 sm:col-span-5 relative flex items-center">
              <input
                ref={entryAmountRef}
                type="text"
                inputMode="numeric"
                value={entryAmountInput}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^0-9]/g, '');
                  setEntryAmountInput(raw ? formatInputNumber(Number(raw)) : '');
                  if (entryError) setEntryError(null);
                }}
                placeholder="Số tiền nợ"
                className="w-full h-11 pl-3 pr-11 text-sm font-bold font-mono-num bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary placeholder:font-normal placeholder:text-slate-400"
              />
              <div className="absolute right-1.5">
                <VoiceMoneyButton
                  isListening={entryVoice.isListening}
                  onClick={entryVoice.toggle}
                  size="sm"
                />
              </div>
            </div>

            <div className="col-span-4 sm:col-span-2">
              <button
                type="submit"
                className="w-full h-11 rounded-xl bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1 cursor-pointer shadow-xs transition-all whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Thêm</span>
              </button>
            </div>

            <div className="col-span-12 -mt-0.5 empty:hidden">
              <AmountSuggestionBar
                rawInput={entryAmountInput}
                onSelect={(amt) => {
                  setEntryAmountInput(formatInputNumber(amt));
                  if (entryError) setEntryError(null);
                }}
              />
            </div>
          </div>

          {entryVoice.error && (
            <p className="text-[11px] font-medium text-rose-600">{entryVoice.error}</p>
          )}
          {entryError && (
            <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
              <span>{entryError}</span>
            </div>
          )}
        </form>

        {/* Entries List */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-800">
              Danh sách khoản nợ ({selectedFund.entries.length})
            </h3>
            {selectedFund.entries.length > 0 && (
              <span className="text-[11px] text-slate-500">Chạm ô vuông để đánh dấu đã trả</span>
            )}
          </div>

          {selectedFund.entries.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-slate-500">
              Chưa có khoản nợ nào trong quỹ này. Nhập nội dung và số tiền nợ ở phía trên nhé.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {selectedFund.entries.map((entry) => (
                <li
                  key={entry.id}
                  className={`px-3.5 sm:px-4 py-3 flex items-center gap-2.5 transition-colors ${
                    entry.paid ? 'bg-slate-50/70' : 'hover:bg-slate-50/60'
                  }`}
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={Boolean(entry.paid)}
                    aria-label={entry.paid ? 'Bỏ đánh dấu đã trả' : 'Đánh dấu đã trả'}
                    onClick={() => handleToggleEntryPaid(entry.id)}
                    className="w-9 h-9 -ml-1.5 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <span
                      className={`w-5 h-5 rounded-[6px] border-2 flex items-center justify-center transition-colors ${
                        entry.paid
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white border-slate-300 hover:border-brand-primary'
                      }`}
                    >
                      {entry.paid && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </span>
                  </button>

                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-sm font-semibold break-words ${
                        entry.paid ? 'line-through text-slate-400' : 'text-slate-900'
                      }`}
                    >
                      {entry.detail || 'Khoản nợ'}
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                      <span className="font-mono-num">{formatShortDateVN(entry.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span className={entry.paid ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                        {entry.paid ? 'Đã trả' : 'Chưa trả'}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div
                      className={`text-sm font-bold font-mono-num whitespace-nowrap ${
                        entry.paid ? 'line-through text-slate-400' : 'text-brand-deep'
                      }`}
                    >
                      {formatExactCurrencyVND(entry.amount)}
                    </div>
                  </div>

                  <div className="flex items-center shrink-0 -mr-1.5">
                    <button
                      type="button"
                      onClick={() => openEditEntryModal(entry)}
                      aria-label="Sửa khoản nợ"
                      title="Sửa"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteEntry(entry.id)}
                      aria-label="Xóa khoản nợ"
                      title="Xóa"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {renderModals()}
      </div>
    );
  }

  // --- LIST VIEW (ALL DEBT FUNDS) ---
  return (
    <div className="space-y-3.5 max-w-6xl mx-auto">
      {storageError && (
        <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
          {storageError}
        </div>
      )}

      {/* Grand Total Debt Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
            <HandCoins className="w-4 h-4 text-brand-primary shrink-0" />
            <span>Tổng số tiền nợ còn lại</span>
          </div>
          <div
            className={`mt-1 text-2xl sm:text-3xl font-bold font-mono-num tracking-tight ${
              grandTotals.totalRemaining > 0 ? 'text-brand-deep' : 'text-emerald-700'
            }`}
          >
            {formatExactCurrencyVND(grandTotals.totalRemaining)}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] sm:text-xs text-slate-500 font-mono-num">
            <span>{funds.length} quỹ nợ</span>
            <span aria-hidden="true">·</span>
            <span>{grandTotals.unpaidEntries} khoản chưa trả</span>
            {grandTotals.totalPaid > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 font-medium">
                  Đã trả {formatExactCurrencyVND(grandTotals.totalPaid)}
                </span>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateFundModal}
          className="h-11 px-4 rounded-xl bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-all whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Tạo quỹ nợ</span>
        </button>
      </div>

      {/* Search bar (when funds exist) */}
      {funds.length > 0 && (
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo tên quỹ hoặc nội dung khoản nợ..."
            className="w-full h-10 pl-9 pr-9 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-brand-primary placeholder:text-slate-400"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              aria-label="Xóa tìm kiếm"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Debt Fund List */}
      {filteredFunds.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-12 px-4 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-brand-soft text-brand-primary flex items-center justify-center mx-auto">
            <HandCoins className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-800">
              {funds.length === 0 ? 'Chưa có quỹ nợ nào' : 'Không tìm thấy quỹ nợ phù hợp'}
            </h3>
            <p className="text-xs text-slate-500 max-w-xs mx-auto">
              {funds.length === 0
                ? 'Tạo quỹ nợ theo từng mục (trả góp, vay người thân, thẻ tín dụng...) để theo dõi tổng tiền nợ dễ dàng.'
                : 'Thử đổi từ khóa tìm kiếm khác.'}
            </p>
          </div>
          {funds.length === 0 && (
            <button
              type="button"
              onClick={openCreateFundModal}
              className="h-10 px-4 bg-brand-soft hover:bg-brand-soft-hover text-brand-deep border border-brand-border rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tạo quỹ nợ đầu tiên</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredFunds.map((fund) => {
            const totals = getDebtFundTotals(fund);
            const isSettled = totals.totalRecorded > 0 && totals.totalRemaining === 0;
            const paidPct =
              totals.totalRecorded > 0
                ? Math.min(100, Math.round((totals.totalPaid / totals.totalRecorded) * 100))
                : 0;

            return (
              <div
                key={fund.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  setSelectedFundId(fund.id);
                  setEntryError(null);
                  setEntryAmountInput('');
                  setEntryDetailInput('');
                }}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedFundId(fund.id);
                  }
                }}
                className="bg-white rounded-2xl border border-slate-200 hover:border-brand-border p-4 shadow-xs flex flex-col gap-3 cursor-pointer text-left transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                      {fund.title}
                    </h3>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                      <Calendar className="w-3 h-3 shrink-0" />
                      <span className="font-mono-num">{formatDateVN(fund.fundDate)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{fund.entries.length} khoản</span>
                    </div>
                  </div>
                  <div
                    className="flex items-center -mr-1.5 -mt-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => openEditFundModal(fund)}
                      aria-label="Sửa quỹ nợ"
                      title="Sửa"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setFundToDelete(fund)}
                      aria-label="Xóa quỹ nợ"
                      title="Xóa"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-medium text-slate-500">
                    {isSettled ? 'Đã thanh toán xong' : 'Tổng nợ còn lại'}
                  </div>
                  <div
                    className={`mt-0.5 text-xl font-bold font-mono-num ${
                      isSettled
                        ? 'text-emerald-700'
                        : totals.totalRemaining > 0
                        ? 'text-brand-deep'
                        : 'text-slate-700'
                    }`}
                  >
                    {formatExactCurrencyVND(totals.totalRemaining)}
                  </div>
                </div>

                {totals.totalRecorded > 0 && (
                  <div className="space-y-1">
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all"
                        style={{ width: `${paidPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono-num">
                      <span>Đã trả {paidPct}%</span>
                      <span>Gốc {formatExactCurrencyVND(totals.totalRecorded)}</span>
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 truncate">
                    {fund.note || (totals.unpaidCount > 0 ? `${totals.unpaidCount} khoản chưa trả` : 'Bấm để thêm khoản nợ')}
                  </span>
                  <span className="text-brand-primary font-semibold inline-flex items-center gap-0.5 shrink-0">
                    Chi tiết
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {renderModals()}
    </div>
  );
};
