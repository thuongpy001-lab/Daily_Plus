import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  History,
  Download,
  Trash2,
  Search,
  Calendar,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  AlertTriangle,
  Copy,
  Check,
  Minus,
  X,
  CheckSquare,
  Square,
} from 'lucide-react';
import { AllocationRecord } from '../types';
import { formatCurrencyVND } from '../utils/formatters';
import { exportRecordsToExcel, exportSingleRecordToExcel } from '../utils/excel';
import { renderStorageBadge } from './AllocateTab';

interface HistoryTabProps {
  records: AllocationRecord[];
  onUpdateRecord: (record: AllocationRecord) => void;
  onDeleteRecord: (id: string) => void;
  onClearAll: () => void;
  onNavigateToAllocate: () => void;
  mode?: 'preview' | 'full';
  onOpenAll?: () => void;
  onBack?: () => void;
}

const RENT_TRANSFER_KEY = '__house_rent__';
const SWIPE_TOGGLE_THRESHOLD = 48;

function getTransferStats(rec: AllocationRecord) {
  const total = 1 + rec.allocations.length;
  const done =
    (rec.houseRentTransferred ? 1 : 0) +
    rec.allocations.reduce((count, item) => count + (item.transferred ? 1 : 0), 0);
  return {
    done,
    total,
    allDone: total > 0 && done === total,
    someDone: done > 0 && done < total,
  };
}

function getFundMiniCardStyle(fundId: string): string {
  switch (fundId) {
    case 'laptop':
      return 'bg-slate-50 border-slate-200/70 text-slate-800';
    case 'parents':
      return 'bg-rose-50/70 border-rose-100 text-rose-700';
    case 'essential':
      return 'bg-amber-50/70 border-amber-100 text-amber-800';
    case 'savings':
      return 'bg-indigo-50/70 border-indigo-100 text-indigo-700';
    case 'incidentals':
      return 'bg-sky-50/70 border-sky-100 text-sky-700';
    default:
      return 'bg-purple-50/70 border-purple-100 text-purple-700';
  }
}

export const HistoryTab: React.FC<HistoryTabProps> = ({
  records,
  onUpdateRecord,
  onDeleteRecord,
  onClearAll,
  onNavigateToAllocate,
  mode = 'preview',
  onOpenAll,
  onBack,
}) => {
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [expandedRecordId, setExpandedRecordId] = useState<string | null>(null);
  const [detailRecordId, setDetailRecordId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState<boolean>(false);

  // Drag-to-paint vertical swipe on checkbox column
  const [dragPreview, setDragPreview] = useState<{
    recordId: string;
    targetValue: boolean;
    keys: string[];
  } | null>(null);
  const dragBatchRef = useRef<{
    recordId: string;
    pointerId: number;
    targetValue: boolean;
    keys: Set<string>;
  } | null>(null);

  // Horizontal swipe-to-check/uncheck-all bar
  const [swipeUi, setSwipeUi] = useState<{
    recordId: string;
    offset: number;
    triggered: 'all' | 'none' | null;
  } | null>(null);
  const swipeRef = useRef<{
    recordId: string;
    pointerId: number;
    startX: number;
    startY: number;
    horizontal: boolean;
    lastOffset: number;
  } | null>(null);
  const swipeJustTriggeredRef = useRef(false);

  // Selective Excel export modal state
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [selectedExportIds, setSelectedExportIds] = useState<string[]>([]);
  const [exportError, setExportError] = useState<string | null>(null);

  const detailRecord = useMemo(
    () => (detailRecordId ? records.find((r) => r.id === detailRecordId) ?? null : null),
    [records, detailRecordId]
  );

  // Close open modals on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showExportModal) setShowExportModal(false);
      else if (detailRecordId) setDetailRecordId(null);
      else if (showClearConfirm) setShowClearConfirm(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showExportModal, detailRecordId, showClearConfirm]);

  // Filter records based on search term (used in Level 2 full listview)
  const filteredRecords = useMemo(() => {
    if (!searchTerm.trim()) return records;
    const term = searchTerm.toLowerCase();
    return records.filter(
      (r) =>
        r.formattedDate.toLowerCase().includes(term) ||
        (r.note && r.note.toLowerCase().includes(term)) ||
        r.totalIncome.toString().includes(term) ||
        r.quickTransferTotal.toString().includes(term)
    );
  }, [records, searchTerm]);

  // Close detail modal if record is deleted
  useEffect(() => {
    if (detailRecordId && !records.some((r) => r.id === detailRecordId)) {
      setDetailRecordId(null);
    }
  }, [records, detailRecordId]);

  // Summary metrics
  const totalAllocatedAllTime = records.reduce((sum, r) => sum + r.totalIncome, 0);
  const totalParentsAllTime = records.reduce(
    (sum, r) =>
      sum + (r.allocations.find((f) => f.fundId === 'parents' || f.name.includes('bố mẹ'))?.amount || 0),
    0
  );
  const totalSavingsAllTime = records.reduce(
    (sum, r) =>
      sum + (r.allocations.find((f) => f.fundId === 'savings' || f.name.includes('Tích lũy'))?.amount || 0),
    0
  );
  const averageIncome = records.length > 0 ? Math.round(totalAllocatedAllTime / records.length) : 0;

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 2000);
  };

  const openExportModal = () => {
    setExportError(null);
    // If only 1 record exists, pre-select it for convenience; otherwise let user choose explicitly
    setSelectedExportIds(records.length === 1 ? [records[0].id] : []);
    setShowExportModal(true);
  };

  const toggleExportId = (id: string) => {
    setSelectedExportIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    if (exportError) setExportError(null);
  };

  const allExportSelected = records.length > 0 && selectedExportIds.length === records.length;

  const handleToggleSelectAllExport = () => {
    if (allExportSelected) {
      setSelectedExportIds([]);
    } else {
      setSelectedExportIds(records.map((r) => r.id));
    }
    if (exportError) setExportError(null);
  };

  const handleConfirmExport = () => {
    const chosen = records.filter((r) => selectedExportIds.includes(r.id));
    if (chosen.length === 0) {
      setExportError('Vui lòng chọn ít nhất 1 bản ghi để xuất Excel.');
      return;
    }
    try {
      if (chosen.length === 1) {
        exportSingleRecordToExcel(chosen[0]);
      } else {
        exportRecordsToExcel(chosen);
      }
      setShowExportModal(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể xuất file Excel.';
      setExportError(msg);
    }
  };

  const getRowChecked = (rec: AllocationRecord, key: string): boolean => {
    if (dragPreview && dragPreview.recordId === rec.id && dragPreview.keys.includes(key)) {
      return dragPreview.targetValue;
    }
    if (key === RENT_TRANSFER_KEY) return Boolean(rec.houseRentTransferred);
    return Boolean(rec.allocations.find((a) => a.fundId === key)?.transferred);
  };

  const applyRowTransfers = (rec: AllocationRecord, keys: Iterable<string>, value: boolean) => {
    const keySet = new Set(keys);
    if (keySet.size === 0) return;

    let changed = false;
    const nextRentTransferred = keySet.has(RENT_TRANSFER_KEY)
      ? value
      : Boolean(rec.houseRentTransferred);
    if (nextRentTransferred !== Boolean(rec.houseRentTransferred)) {
      changed = true;
    }

    const nextAllocations = rec.allocations.map((item) => {
      if (!keySet.has(item.fundId)) return item;
      if (Boolean(item.transferred) === value) return item;
      changed = true;
      return { ...item, transferred: value };
    });

    if (!changed) return;
    onUpdateRecord({
      ...rec,
      houseRentTransferred: nextRentTransferred,
      allocations: nextAllocations,
    });
  };

  const toggleSingleTransfer = (rec: AllocationRecord, key: string) => {
    const current =
      key === RENT_TRANSFER_KEY
        ? Boolean(rec.houseRentTransferred)
        : Boolean(rec.allocations.find((a) => a.fundId === key)?.transferred);
    applyRowTransfers(rec, [key], !current);
  };

  const setAllTransferred = (rec: AllocationRecord, value: boolean) => {
    const allKeys = [RENT_TRANSFER_KEY, ...rec.allocations.map((a) => a.fundId)];
    applyRowTransfers(rec, allKeys, value);
  };

  const handleCheckboxPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    rec: AllocationRecord,
    rowKey: string
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    const current =
      rowKey === RENT_TRANSFER_KEY
        ? Boolean(rec.houseRentTransferred)
        : Boolean(rec.allocations.find((a) => a.fundId === rowKey)?.transferred);
    const targetValue = !current;
    dragBatchRef.current = {
      recordId: rec.id,
      pointerId: e.pointerId,
      targetValue,
      keys: new Set([rowKey]),
    };
    setDragPreview({ recordId: rec.id, targetValue, keys: [rowKey] });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }
  };

  const handleCheckboxPointerMove = (
    e: React.PointerEvent<HTMLButtonElement>,
    rec: AllocationRecord
  ) => {
    const batch = dragBatchRef.current;
    if (!batch || batch.recordId !== rec.id || batch.pointerId !== e.pointerId) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const cell = hit?.closest('[data-transfer-row]') as HTMLElement | null;
    if (!cell) return;
    const table = cell.closest('[data-transfer-table]');
    if (!table || table.getAttribute('data-transfer-table') !== rec.id) return;
    const key = cell.getAttribute('data-transfer-row');
    if (!key || batch.keys.has(key)) return;
    batch.keys.add(key);
    setDragPreview({
      recordId: rec.id,
      targetValue: batch.targetValue,
      keys: Array.from(batch.keys),
    });
  };

  const finishCheckboxDrag = (rec: AllocationRecord, pointerId: number, commit: boolean) => {
    const batch = dragBatchRef.current;
    if (!batch || batch.recordId !== rec.id || batch.pointerId !== pointerId) return;
    dragBatchRef.current = null;
    setDragPreview(null);
    if (commit) {
      applyRowTransfers(rec, batch.keys, batch.targetValue);
    }
  };

  const handleSwipeBarPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    rec: AllocationRecord
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    swipeRef.current = {
      recordId: rec.id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      horizontal: false,
      lastOffset: 0,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }
  };

  const handleSwipeBarPointerMove = (
    e: React.PointerEvent<HTMLDivElement>,
    rec: AllocationRecord
  ) => {
    const st = swipeRef.current;
    if (!st || st.recordId !== rec.id || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (!st.horizontal) {
      if (Math.abs(dx) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        swipeRef.current = null;
        return;
      }
      st.horizontal = true;
    }
    const clamped = Math.max(-72, Math.min(72, dx));
    st.lastOffset = dx;
    setSwipeUi({
      recordId: rec.id,
      offset: clamped,
      triggered:
        dx >= SWIPE_TOGGLE_THRESHOLD
          ? 'all'
          : dx <= -SWIPE_TOGGLE_THRESHOLD
          ? 'none'
          : null,
    });
  };

  const finishSwipeBar = (rec: AllocationRecord, pointerId: number, commit: boolean) => {
    const st = swipeRef.current;
    if (!st || st.recordId !== rec.id || st.pointerId !== pointerId) return;
    const dx = st.lastOffset;
    const wasHorizontal = st.horizontal;
    swipeRef.current = null;
    setSwipeUi(null);
    if (commit && wasHorizontal && Math.abs(dx) >= SWIPE_TOGGLE_THRESHOLD) {
      swipeJustTriggeredRef.current = true;
      setAllTransferred(rec, dx > 0);
      window.setTimeout(() => {
        swipeJustTriggeredRef.current = false;
      }, 250);
    }
  };

  const renderBreakdownTable = (rec: AllocationRecord, keyPrefix: string) => {
    const rowKeys = [RENT_TRANSFER_KEY, ...rec.allocations.map((a) => a.fundId)];
    const previewDone = rowKeys.reduce((acc, k) => acc + (getRowChecked(rec, k) ? 1 : 0), 0);
    const totalRows = rowKeys.length;
    const allChecked = totalRows > 0 && previewDone === totalRows;
    const someChecked = previewDone > 0 && previewDone < totalRows;
    const progressPct = totalRows > 0 ? Math.round((previewDone / totalRows) * 100) : 0;

    const activeSwipe = swipeUi?.recordId === rec.id ? swipeUi : null;
    const swipeRightActive = activeSwipe?.triggered === 'all';
    const swipeLeftActive = activeSwipe?.triggered === 'none';

    const renderRowCheckbox = (rowKey: string, label: string) => {
      const checked = getRowChecked(rec, rowKey);
      return (
        <td
          data-transfer-row={rowKey}
          className="py-1.5 pl-1.5 pr-1 text-center align-middle w-9 touch-none select-none"
        >
          <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            aria-label={`Đã chuyển ${label}`}
            onPointerDown={(e) => handleCheckboxPointerDown(e, rec, rowKey)}
            onPointerMove={(e) => handleCheckboxPointerMove(e, rec)}
            onPointerUp={(e) => finishCheckboxDrag(rec, e.pointerId, true)}
            onPointerCancel={(e) => finishCheckboxDrag(rec, e.pointerId, false)}
            onClick={(e) => {
              if (e.detail === 0) toggleSingleTransfer(rec, rowKey);
            }}
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg cursor-pointer touch-none select-none [-webkit-tap-highlight-color:transparent]"
          >
            <span
              className={`w-5 h-5 rounded-[6px] border-2 flex items-center justify-center transition-colors ${
                checked
                  ? 'bg-brand-primary border-brand-primary text-white shadow-2xs'
                  : 'bg-white border-slate-400 hover:border-brand-primary'
              }`}
            >
              {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
            </span>
          </button>
        </td>
      );
    };

    return (
      <div className="space-y-2">
        {/* Swipe-to-toggle-all progress bar */}
        <div
          onPointerDown={(e) => handleSwipeBarPointerDown(e, rec)}
          onPointerMove={(e) => handleSwipeBarPointerMove(e, rec)}
          onPointerUp={(e) => finishSwipeBar(rec, e.pointerId, true)}
          onPointerCancel={(e) => finishSwipeBar(rec, e.pointerId, false)}
          className={`relative overflow-hidden rounded-xl border select-none touch-pan-y transition-colors [-webkit-tap-highlight-color:transparent] ${
            swipeRightActive
              ? 'border-emerald-400 bg-emerald-50'
              : swipeLeftActive
              ? 'border-slate-300 bg-slate-100'
              : allChecked
              ? 'border-emerald-200 bg-emerald-50/60'
              : 'border-slate-200 bg-slate-50/90'
          }`}
        >
          {/* Progress background fill */}
          <div
            className={`absolute inset-y-0 left-0 pointer-events-none transition-all duration-150 ${
              swipeLeftActive
                ? 'bg-slate-200/70'
                : allChecked || swipeRightActive
                ? 'bg-emerald-100/80'
                : 'bg-brand-soft-hover/65'
            }`}
            style={{ width: `${swipeRightActive ? 100 : swipeLeftActive ? 0 : progressPct}%` }}
          />
          <div
            className="relative flex items-center justify-between gap-2 px-2.5 py-2 transition-transform duration-75"
            style={activeSwipe ? { transform: `translateX(${activeSwipe.offset * 0.28}px)` } : undefined}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`text-xs font-bold whitespace-nowrap ${
                  swipeRightActive
                    ? 'text-emerald-700'
                    : swipeLeftActive
                    ? 'text-slate-600'
                    : allChecked
                    ? 'text-emerald-700'
                    : 'text-slate-800'
                }`}
              >
                {swipeRightActive
                  ? 'Thả để tick tất cả'
                  : swipeLeftActive
                  ? 'Thả để bỏ tất cả'
                  : allChecked
                  ? `Đã chuyển đủ (${previewDone}/${totalRows})`
                  : `Đã chuyển ${previewDone}/${totalRows}`}
              </span>
              {!activeSwipe && (
                <span className="text-[10px] text-slate-400 font-medium truncate hidden min-[370px]:inline">
                  · Vuốt ngang hoặc dọc ô tick
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                if (swipeJustTriggeredRef.current) return;
                setAllTransferred(rec, !allChecked);
              }}
              className={`shrink-0 h-7 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap [-webkit-tap-highlight-color:transparent] ${
                allChecked
                  ? 'bg-white/90 text-slate-600 border border-slate-200 hover:bg-white'
                  : 'bg-brand-primary text-white hover:bg-brand-primary-hover shadow-2xs'
              }`}
            >
              {allChecked ? 'Bỏ hết' : 'Đủ hết'}
            </button>
          </div>
        </div>

        {/* Breakdown Table */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table
            data-transfer-table={rec.id}
            className="w-full text-left text-xs border-collapse"
          >
            <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 text-[10px] sm:text-[11px]">
              <tr>
                <th className="py-1.5 pl-1.5 pr-1 text-center w-9">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={allChecked ? true : someChecked ? 'mixed' : false}
                    aria-label={allChecked ? 'Bỏ chọn tất cả' : 'Đánh dấu đã chuyển tất cả'}
                    onClick={() => setAllTransferred(rec, !allChecked)}
                    className="w-8 h-8 inline-flex items-center justify-center rounded-lg cursor-pointer [-webkit-tap-highlight-color:transparent]"
                  >
                    <span
                      className={`w-5 h-5 rounded-[6px] border-2 flex items-center justify-center transition-colors ${
                        allChecked
                          ? 'bg-brand-primary border-brand-primary text-white'
                          : someChecked
                          ? 'bg-brand-soft border-brand-primary text-brand-primary'
                          : 'bg-white border-slate-400 hover:border-brand-primary'
                      }`}
                    >
                      {allChecked ? (
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      ) : someChecked ? (
                        <Minus className="w-3.5 h-3.5 stroke-[3]" />
                      ) : null}
                    </span>
                  </button>
                </th>
                <th className="py-2 px-1.5 sm:px-2.5">Quỹ</th>
                <th className="py-2 px-1.5 sm:px-2">Nơi lưu</th>
                <th className="py-2 px-1 text-center">%</th>
                <th className="py-2 px-1.5 sm:px-2.5 text-right">Số tiền</th>
                <th className="py-2 px-1.5 text-center w-8">Chép</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {(() => {
                const rentDone = getRowChecked(rec, RENT_TRANSFER_KEY);
                return (
                  <tr className={`transition-colors ${rentDone ? 'bg-emerald-50/45' : ''}`}>
                    {renderRowCheckbox(RENT_TRANSFER_KEY, 'Tiền nhà')}
                    <td
                      className={`py-2 px-1.5 sm:px-2.5 font-semibold leading-snug ${
                        rentDone ? 'line-through text-slate-400' : 'text-slate-800'
                      }`}
                    >
                      Tiền nhà
                    </td>
                    <td className="py-2 px-1.5 sm:px-2">
                      {renderStorageBadge(rec.houseRentStorage || 'SHB', 'whitespace-nowrap')}
                    </td>
                    <td className="py-2 px-1 text-center text-slate-500 text-[11px]">—</td>
                    <td
                      className={`py-2 px-1.5 sm:px-2.5 text-right font-bold font-mono-num whitespace-nowrap ${
                        rentDone ? 'text-slate-500' : 'text-slate-800'
                      }`}
                    >
                      {formatCurrencyVND(rec.houseRent)}
                    </td>
                    <td className="py-2 px-1.5 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(rec.houseRent.toString(), `${keyPrefix}_rent_${rec.id}`)
                        }
                        aria-label="Sao chép tiền nhà"
                        className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {copiedKey === `${keyPrefix}_rent_${rec.id}` ? (
                          <Check className="w-3.5 h-3.5 text-brand-primary inline" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 inline" />
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })()}
              {rec.allocations.map((item) => {
                const rowDone = getRowChecked(rec, item.fundId);
                return (
                  <tr
                    key={item.fundId}
                    className={`transition-colors ${rowDone ? 'bg-emerald-50/45' : ''}`}
                  >
                    {renderRowCheckbox(item.fundId, item.name)}
                    <td
                      className={`py-2 px-1.5 sm:px-2.5 font-semibold leading-snug ${
                        rowDone ? 'line-through text-slate-400' : 'text-slate-800'
                      }`}
                    >
                      {item.name}
                    </td>
                    <td className="py-2 px-1.5 sm:px-2">
                      {renderStorageBadge(item.storageLocation, 'whitespace-nowrap')}
                    </td>
                    <td className="py-2 px-1 text-center font-mono-num text-slate-600 text-[11px]">
                      {item.percentage}%
                    </td>
                    <td
                      className={`py-2 px-1.5 sm:px-2.5 text-right font-bold font-mono-num whitespace-nowrap ${
                        rowDone ? 'text-slate-500' : 'text-slate-800'
                      }`}
                    >
                      {formatCurrencyVND(item.amount)}
                    </td>
                    <td className="py-2 px-1.5 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(item.amount.toString(), `${keyPrefix}_${item.fundId}_${rec.id}`)
                        }
                        aria-label={`Sao chép ${item.name}`}
                        className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {copiedKey === `${keyPrefix}_${item.fundId}_${rec.id}` ? (
                          <Check className="w-3.5 h-3.5 text-brand-primary inline" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 inline" />
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto">
      {mode === 'preview' ? (
        /* ==================== LEVEL 1: STATS + HORIZONTAL SLIDE BLOCK ==================== */
        <>
          {/* Header & Stats Card */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-3.5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-3 mb-3.5">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-brand-soft text-brand-primary border border-brand-border flex items-center justify-center font-bold shrink-0">
                  <History className="w-4 h-4" />
                </div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                  Lịch Sử Phân Bổ
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={records.length === 0}
                  onClick={openExportModal}
                  className={`h-9 px-3 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs whitespace-nowrap ${
                    records.length > 0
                      ? 'bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover text-white cursor-pointer'
                      : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                  <span>Xuất Excel</span>
                </button>

                {records.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowClearConfirm(true)}
                    className="h-9 px-2.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer"
                    title="Xóa toàn bộ lịch sử"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Xóa tất cả</span>
                  </button>
                )}
              </div>
            </div>

            {/* Quick Stats Overview */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 sm:p-3">
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">
                  Tổng Đã Chia ({records.length})
                </div>
                <div className="text-sm sm:text-lg font-bold text-slate-900 font-mono-num truncate">
                  {formatCurrencyVND(totalAllocatedAllTime)}
                </div>
              </div>

              <div className="bg-brand-soft border border-brand-border rounded-lg p-2.5 sm:p-3">
                <div className="text-[10px] font-bold text-brand-deep uppercase tracking-wider mb-0.5">
                  Hỗ Trợ Bố Mẹ (15%)
                </div>
                <div className="text-sm sm:text-lg font-bold text-brand-primary font-mono-num truncate">
                  {formatCurrencyVND(totalParentsAllTime)}
                </div>
              </div>

              <div className="bg-[#FFF8EB] border border-[#FDE2B8] rounded-lg p-2.5 sm:p-3">
                <div className="text-[10px] font-bold text-[#B8680B] uppercase tracking-wider mb-0.5">
                  Tích Lũy (15%)
                </div>
                <div className="text-sm sm:text-lg font-bold text-[#D97706] font-mono-num truncate">
                  {formatCurrencyVND(totalSavingsAllTime)}
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 sm:p-3">
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">
                  Trung Bình / Lần
                </div>
                <div className="text-sm sm:text-lg font-bold text-slate-900 font-mono-num truncate">
                  {formatCurrencyVND(averageIncome)}
                </div>
              </div>
            </div>
          </div>

          {/* Horizontal Slide Block */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                Bản ghi
                <span className="ml-1.5 text-xs font-semibold text-slate-500 font-mono-num">
                  ({records.length})
                </span>
              </h3>

              {records.length > 0 && onOpenAll && (
                <button
                  type="button"
                  onClick={onOpenAll}
                  className="text-xs sm:text-sm font-bold text-brand-primary hover:text-brand-deep inline-flex items-center gap-0.5 py-1 pl-2 pr-0.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Xem thêm</span>
                  <ChevronRight className="w-4 h-4 shrink-0" />
                </button>
              )}
            </div>

            {records.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-7 text-center space-y-3">
                <div className="w-10 h-10 bg-brand-soft border border-brand-border rounded-xl flex items-center justify-center mx-auto text-brand-primary">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-800">Chưa có lịch sử chia quỹ</h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Dữ liệu sẽ tự động lưu khi bạn thực hiện Chia Quỹ.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onNavigateToAllocate}
                  className="px-4 py-2 bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover text-white rounded-lg font-bold text-xs transition-all shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                >
                  Chia Quỹ Ngay
                </button>
              </div>
            ) : (
              <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-pl-3 sm:scroll-pl-0 overscroll-x-contain no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 pb-1">
                {records.map((rec) => {
                  const stats = getTransferStats(rec);
                  return (
                  <div
                    key={rec.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setDetailRecordId(rec.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setDetailRecordId(rec.id);
                      }
                    }}
                    className={`${
                      records.length === 1 ? 'w-full sm:w-[360px]' : 'w-[85%] sm:w-[340px]'
                    } shrink-0 snap-start bg-white rounded-2xl border border-slate-200 hover:border-brand-border active:scale-[0.99] transition-all p-3.5 shadow-xs cursor-pointer select-none flex flex-col justify-between`}
                  >
                    {/* Card Header */}
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          <div className="w-8 h-8 rounded-lg bg-brand-soft text-brand-primary border border-brand-border flex items-center justify-center shrink-0">
                            <Calendar className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-slate-900 text-xs sm:text-sm truncate font-mono-num">
                              {rec.formattedDate}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              {rec.note || `Tiền nhà: ${formatCurrencyVND(rec.houseRent)}`}
                            </div>
                          </div>
                        </div>

                        <div
                          className="flex items-center -mr-1 -mt-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => exportSingleRecordToExcel(rec)}
                            className="w-8 h-8 text-slate-500 hover:text-brand-primary hover:bg-brand-soft rounded-lg flex items-center justify-center transition-colors cursor-pointer"
                            title="Xuất Excel bản ghi này"
                            aria-label="Xuất Excel bản ghi này"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRecord(rec.id)}
                            className="w-8 h-8 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
                            title="Xóa bản ghi"
                            aria-label="Xóa bản ghi"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Income highlight */}
                      <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex items-baseline justify-between gap-2">
                        <span className="text-xs text-slate-500">Thu nhập</span>
                        <span className="text-base font-extrabold text-slate-900 font-mono-num tabular-nums">
                          {formatCurrencyVND(rec.totalIncome)}
                        </span>
                      </div>

                      {/* Compact 2-column Fund Grid */}
                      <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                        {rec.allocations.map((fund) => (
                          <div
                            key={fund.fundId}
                            className={`border rounded-lg px-2 py-1.5 min-w-0 ${getFundMiniCardStyle(fund.fundId)} ${
                              fund.transferred ? 'opacity-70' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10px] truncate opacity-85">
                                {fund.name} ({fund.percentage}%)
                              </span>
                              {fund.transferred && (
                                <Check className="w-3 h-3 text-emerald-600 shrink-0 stroke-[3]" />
                              )}
                            </div>
                            <div className="font-bold font-mono-num tabular-nums text-[11px] truncate mt-0.5">
                              {formatCurrencyVND(fund.amount)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Footer cue */}
                    <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className={`truncate font-semibold inline-flex items-center gap-1 ${
                          stats.allDone
                            ? 'text-emerald-700'
                            : stats.done > 0
                            ? 'text-brand-deep'
                            : 'text-slate-500 font-normal'
                        }`}
                      >
                        {stats.allDone && <Check className="w-3 h-3 stroke-[3] shrink-0" />}
                        <span className="font-mono-num">
                          {stats.allDone ? 'Đã CK đủ' : `Đã CK ${stats.done}/${stats.total}`}
                        </span>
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
          </div>
        </>
      ) : (
        /* ==================== LEVEL 2: FULL LISTVIEW SCREEN ==================== */
        <div className="space-y-3">
          {/* Level 2 Top Bar */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  aria-label="Quay lại"
                  className="w-10 h-10 -ml-1.5 rounded-xl flex items-center justify-center text-slate-700 hover:bg-white hover:border hover:border-slate-200 transition-colors cursor-pointer shrink-0"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}
              <h1 className="text-base sm:text-xl font-bold text-slate-900 tracking-tight truncate">
                Bản ghi chia quỹ
                <span className="ml-1.5 text-xs font-semibold text-slate-500 font-mono-num">
                  ({filteredRecords.length})
                </span>
              </h1>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={records.length === 0}
                onClick={openExportModal}
                className={`h-10 px-3 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs whitespace-nowrap ${
                  records.length > 0
                    ? 'bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover text-white cursor-pointer'
                    : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                <span>Xuất Excel</span>
              </button>

              {records.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(true)}
                  aria-label="Xóa toàn bộ lịch sử"
                  title="Xóa tất cả"
                  className="w-10 h-10 bg-white border border-slate-200 text-rose-600 hover:bg-rose-50 hover:border-rose-200 rounded-xl flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Search Bar */}
          {records.length > 0 && (
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Tìm theo ngày, số tiền, ghi chú..."
                  className="w-full h-11 pl-9 pr-3 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-brand-primary transition-colors"
                />
              </div>
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="h-11 px-3 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl cursor-pointer whitespace-nowrap"
                >
                  Xóa
                </button>
              )}
            </div>
          )}

          {/* ListView */}
          {records.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 py-12 px-4 text-center space-y-3">
              <p className="text-sm font-medium text-slate-500">Chưa có bản ghi nào</p>
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="h-10 px-4 bg-brand-soft hover:bg-brand-soft-hover text-brand-deep border border-brand-border rounded-xl text-xs font-bold cursor-pointer"
                >
                  Quay lại Chia Quỹ
                </button>
              )}
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 py-10 px-4 text-center text-sm text-slate-500">
              Không tìm thấy kết quả cho &ldquo;{searchTerm}&rdquo;.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredRecords.map((rec) => {
                const isExpanded = expandedRecordId === rec.id;
                const stats = getTransferStats(rec);

                return (
                  <div
                    key={rec.id}
                    className="bg-white rounded-2xl border border-slate-200 shadow-2xs hover:border-slate-300 transition-all overflow-hidden"
                  >
                    <div className="p-3.5 sm:p-4">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setExpandedRecordId(isExpanded ? null : rec.id)}
                          className="flex items-start gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-xl bg-brand-soft text-brand-primary border border-brand-border flex items-center justify-center shrink-0">
                            <Calendar className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-900 text-sm font-mono-num">
                                {rec.formattedDate}
                              </span>
                              {rec.note && (
                                <span className="text-xs text-slate-500 truncate">
                                  · {rec.note}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                              <span>
                                Thu nhập:{' '}
                                <strong className="text-slate-900 font-mono-num tabular-nums">
                                  {formatCurrencyVND(rec.totalIncome)}
                                </strong>
                              </span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`font-semibold font-mono-num inline-flex items-center gap-0.5 ${
                                  stats.allDone
                                    ? 'text-emerald-700'
                                    : stats.done > 0
                                    ? 'text-brand-deep'
                                    : 'text-slate-500 font-normal'
                                }`}
                              >
                                {stats.allDone && <Check className="w-3 h-3 stroke-[3]" />}
                                {stats.allDone
                                  ? 'Đã CK đủ'
                                  : `Đã CK ${stats.done}/${stats.total}`}
                              </span>
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center -mr-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => exportSingleRecordToExcel(rec)}
                            className="w-9 h-9 text-slate-500 hover:text-brand-primary hover:bg-brand-soft rounded-lg flex items-center justify-center transition-colors cursor-pointer"
                            title="Xuất Excel bản ghi này"
                            aria-label="Xuất Excel bản ghi này"
                          >
                            <Download className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onDeleteRecord(rec.id)}
                            className="w-9 h-9 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
                            title="Xóa bản ghi"
                            aria-label="Xóa bản ghi"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setExpandedRecordId(isExpanded ? null : rec.id)}
                            aria-label={isExpanded ? 'Thu gọn' : 'Chi tiết'}
                            className="w-9 h-9 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
                          >
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Summary Grid */}
                      <div className="mt-2.5 pt-2.5 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5 text-xs">
                        {rec.allocations.map((fund) => (
                          <div
                            key={fund.fundId}
                            className={`border rounded-lg p-1.5 ${getFundMiniCardStyle(fund.fundId)} ${
                              fund.transferred ? 'opacity-70' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10px] truncate opacity-85">
                                {fund.name} ({fund.percentage}%)
                              </span>
                              {fund.transferred ? (
                                <Check className="w-3 h-3 text-emerald-600 shrink-0 stroke-[3]" />
                              ) : (
                                fund.storageLocation && (
                                  <span className="text-[9px] font-bold shrink-0 opacity-90">
                                    {fund.storageLocation}
                                  </span>
                                )
                              )}
                            </div>
                            <span className="font-bold font-mono-num tabular-nums text-[11px] mt-0.5 block">
                              {formatCurrencyVND(fund.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="border-t border-slate-200 bg-slate-50/80 p-3 sm:p-4"
                        >
                          {renderBreakdownTable(rec, 'list')}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== MODAL: SELECT RECORDS TO EXPORT EXCEL ==================== */}
      <AnimatePresence>
        {showExportModal && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
            onClick={() => setShowExportModal(false)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-4 pb-[max(20px,env(safe-area-inset-bottom))] flex flex-col max-h-[85vh]"
            >
              <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mb-3 sm:hidden shrink-0" />

              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <FileSpreadsheet className="w-4 h-4 text-brand-primary shrink-0" />
                  <h3 className="text-base font-bold text-slate-900 truncate">
                    Chọn bản ghi xuất Excel
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowExportModal(false)}
                  aria-label="Đóng"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Select All Toggle */}
              <div className="flex items-center justify-between gap-2 py-2.5 border-b border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleSelectAllExport}
                  className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 hover:text-brand-primary cursor-pointer py-1"
                >
                  {allExportSelected ? (
                    <CheckSquare className="w-4 h-4 text-brand-primary" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400" />
                  )}
                  <span>{allExportSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}</span>
                </button>
                <span className="text-xs font-semibold text-slate-500 font-mono-num">
                  Đã chọn {selectedExportIds.length}/{records.length}
                </span>
              </div>

              {/* Scrollable Records Checklist */}
              <div className="overflow-y-auto divide-y divide-slate-100 flex-1 my-1">
                {records.map((rec) => {
                  const checked = selectedExportIds.includes(rec.id);
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => toggleExportId(rec.id)}
                      className={`w-full flex items-center gap-3 py-3 px-2 rounded-xl text-left transition-colors cursor-pointer ${
                        checked ? 'bg-brand-soft/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="w-5 h-5 text-brand-primary shrink-0" />
                      ) : (
                        <Square className="w-5 h-5 text-slate-300 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-bold text-slate-900 font-mono-num truncate">
                          {rec.formattedDate}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          <strong className="text-slate-700 font-mono-num">
                            {formatCurrencyVND(rec.totalIncome)}
                          </strong>
                          {rec.note ? ` · ${rec.note}` : ''}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {exportError && (
                <div className="mt-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex items-center gap-2 shrink-0">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span>{exportError}</span>
                </div>
              )}

              <div className="flex items-center gap-2 pt-3 border-t border-slate-100 mt-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowExportModal(false)}
                  className="flex-1 h-11 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={selectedExportIds.length === 0}
                  onClick={handleConfirmExport}
                  className={`flex-1 h-11 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 transition-all ${
                    selectedExportIds.length > 0
                      ? 'bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover text-white shadow-xs cursor-pointer'
                      : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>
                    Xuất Excel{selectedExportIds.length > 0 ? ` (${selectedExportIds.length})` : ''}
                  </span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ==================== MODAL: SLIDE RECORD DETAIL ==================== */}
      <AnimatePresence>
        {detailRecord && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
            onClick={() => setDetailRecordId(null)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-4 pb-[max(20px,env(safe-area-inset-bottom))] flex flex-col max-h-[88vh]"
            >
              <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mb-3 sm:hidden shrink-0" />

              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 font-mono-num">
                    {detailRecord.formattedDate}
                  </h3>
                  <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                    <span>
                      Thu nhập:{' '}
                      <strong className="text-slate-900 font-mono-num">
                        {formatCurrencyVND(detailRecord.totalIncome)}
                      </strong>
                    </span>
                    {detailRecord.note && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="break-words">{detailRecord.note}</span>
                      </>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailRecordId(null)}
                  aria-label="Đóng"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="overflow-y-auto py-3 flex-1">
                {renderBreakdownTable(detailRecord, 'modal')}
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={() => exportSingleRecordToExcel(detailRecord)}
                  className="flex-1 h-11 bg-brand-soft hover:bg-brand-soft-hover text-brand-deep border border-brand-border rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Xuất Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteRecord(detailRecord.id);
                    setDetailRecordId(null);
                  }}
                  className="h-11 px-4 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Xóa</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ==================== MODAL: CONFIRM CLEAR ALL ==================== */}
      {showClearConfirm && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowClearConfirm(false)}
        >
          <motion.div
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-2xl max-w-md w-full p-5 pb-[max(20px,env(safe-area-inset-bottom))] shadow-xl border border-slate-200"
          >
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center mb-3">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900">Xóa toàn bộ lịch sử?</h3>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              Hành động này sẽ xóa vĩnh viễn tất cả {records.length} bản ghi phân bổ thu nhập đã lưu trên trình duyệt của bạn.
            </p>
            <div className="flex items-center gap-2 mt-5">
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="flex-1 h-11 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold transition-all cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setShowClearConfirm(false);
                }}
                className="flex-1 h-11 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-sm font-bold transition-all shadow-xs cursor-pointer"
              >
                Xóa hết
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
};
