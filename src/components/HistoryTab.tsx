import React, { useState, useEffect, useMemo } from 'react';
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
  onDeleteRecord: (id: string) => void;
  onClearAll: () => void;
  onNavigateToAllocate: () => void;
  mode?: 'preview' | 'full';
  onOpenAll?: () => void;
  onBack?: () => void;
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
  onDeleteRecord,
  onClearAll,
  onNavigateToAllocate,
  mode = 'preview',
  onOpenAll,
  onBack,
}) => {
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [expandedRecordId, setExpandedRecordId] = useState<string | null>(null);
  const [detailRecord, setDetailRecord] = useState<AllocationRecord | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState<boolean>(false);

  // Selective Excel export modal state
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [selectedExportIds, setSelectedExportIds] = useState<string[]>([]);
  const [exportError, setExportError] = useState<string | null>(null);

  // Close open modals on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showExportModal) setShowExportModal(false);
      else if (detailRecord) setDetailRecord(null);
      else if (showClearConfirm) setShowClearConfirm(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showExportModal, detailRecord, showClearConfirm]);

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

  // Keep detail modal in sync if record is deleted
  useEffect(() => {
    if (detailRecord && !records.some((r) => r.id === detailRecord.id)) {
      setDetailRecord(null);
    }
  }, [records, detailRecord]);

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

  const renderBreakdownTable = (rec: AllocationRecord, keyPrefix: string) => (
    <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 text-[10px] sm:text-[11px]">
          <tr>
            <th className="py-2 px-2.5 sm:px-3">Quỹ</th>
            <th className="py-2 px-2">Nơi lưu</th>
            <th className="py-2 px-1.5 text-center">%</th>
            <th className="py-2 px-2.5 sm:px-3 text-right">Số tiền</th>
            <th className="py-2 px-2 text-center">Chép</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-xs">
          <tr>
            <td className="py-2 px-2.5 sm:px-3 font-semibold text-slate-800">Tiền nhà</td>
            <td className="py-2 px-2">{renderStorageBadge(rec.houseRentStorage || 'SHB')}</td>
            <td className="py-2 px-1.5 text-center text-slate-500 text-[11px]">—</td>
            <td className="py-2 px-2.5 sm:px-3 text-right font-bold text-slate-800 font-mono-num whitespace-nowrap">
              {formatCurrencyVND(rec.houseRent)}
            </td>
            <td className="py-2 px-2 text-center">
              <button
                type="button"
                onClick={() => handleCopy(rec.houseRent.toString(), `${keyPrefix}_rent_${rec.id}`)}
                aria-label="Sao chép tiền nhà"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {copiedKey === `${keyPrefix}_rent_${rec.id}` ? (
                  <Check className="w-3.5 h-3.5 text-[#E85627] inline" />
                ) : (
                  <Copy className="w-3.5 h-3.5 inline" />
                )}
              </button>
            </td>
          </tr>
          {rec.allocations.map((item) => (
            <tr key={item.fundId}>
              <td className="py-2 px-2.5 sm:px-3 font-semibold text-slate-800">{item.name}</td>
              <td className="py-2 px-2">{renderStorageBadge(item.storageLocation)}</td>
              <td className="py-2 px-1.5 text-center font-mono-num text-slate-600 text-[11px]">
                {item.percentage}%
              </td>
              <td className="py-2 px-2.5 sm:px-3 text-right font-bold text-slate-800 font-mono-num whitespace-nowrap">
                {formatCurrencyVND(item.amount)}
              </td>
              <td className="py-2 px-2 text-center">
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(item.amount.toString(), `${keyPrefix}_${item.fundId}_${rec.id}`)
                  }
                  aria-label={`Sao chép ${item.name}`}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {copiedKey === `${keyPrefix}_${item.fundId}_${rec.id}` ? (
                    <Check className="w-3.5 h-3.5 text-[#E85627] inline" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 inline" />
                  )}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-4 max-w-6xl mx-auto">
      {mode === 'preview' ? (
        /* ==================== LEVEL 1: STATS + HORIZONTAL SLIDE BLOCK ==================== */
        <>
          {/* Header & Stats Card */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-3.5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-3 mb-3.5">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[#FFF3EE] text-[#E85627] border border-[#FAD4C5] flex items-center justify-center font-bold shrink-0">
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
                      ? 'bg-gradient-to-r from-[#E85627] to-[#F79A2E] hover:from-[#D1481C] hover:to-[#E5881D] text-white cursor-pointer'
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

              <div className="bg-[#FFF3EE] border border-[#FAD4C5] rounded-lg p-2.5 sm:p-3">
                <div className="text-[10px] font-bold text-[#C94218] uppercase tracking-wider mb-0.5">
                  Hỗ Trợ Bố Mẹ (15%)
                </div>
                <div className="text-sm sm:text-lg font-bold text-[#E85627] font-mono-num truncate">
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
                  className="text-xs sm:text-sm font-bold text-[#E85627] hover:text-[#C94218] inline-flex items-center gap-0.5 py-1 pl-2 pr-0.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Xem thêm</span>
                  <ChevronRight className="w-4 h-4 shrink-0" />
                </button>
              )}
            </div>

            {records.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-7 text-center space-y-3">
                <div className="w-10 h-10 bg-[#FFF3EE] border border-[#FAD4C5] rounded-xl flex items-center justify-center mx-auto text-[#E85627]">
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
                  className="px-4 py-2 bg-gradient-to-r from-[#E85627] to-[#F79A2E] hover:from-[#D1481C] hover:to-[#E5881D] text-white rounded-lg font-bold text-xs transition-all shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                >
                  Chia Quỹ Ngay
                </button>
              </div>
            ) : (
              <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-pl-3 sm:scroll-pl-0 overscroll-x-contain no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 pb-1">
                {records.map((rec) => (
                  <div
                    key={rec.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setDetailRecord(rec)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setDetailRecord(rec);
                      }
                    }}
                    className={`${
                      records.length === 1 ? 'w-full sm:w-[360px]' : 'w-[85%] sm:w-[340px]'
                    } shrink-0 snap-start bg-white rounded-2xl border border-slate-200 hover:border-[#FAD4C5] active:scale-[0.99] transition-all p-3.5 shadow-xs cursor-pointer select-none flex flex-col justify-between`}
                  >
                    {/* Card Header */}
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          <div className="w-8 h-8 rounded-lg bg-[#FFF3EE] text-[#E85627] border border-[#FAD4C5] flex items-center justify-center shrink-0">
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
                            className="w-8 h-8 text-slate-500 hover:text-[#E85627] hover:bg-[#FFF3EE] rounded-lg flex items-center justify-center transition-colors cursor-pointer"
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
                            className={`border rounded-lg px-2 py-1.5 min-w-0 ${getFundMiniCardStyle(fund.fundId)}`}
                          >
                            <div className="text-[10px] truncate opacity-85">
                              {fund.name} ({fund.percentage}%)
                            </div>
                            <div className="font-bold font-mono-num tabular-nums text-[11px] truncate mt-0.5">
                              {formatCurrencyVND(fund.amount)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Footer cue */}
                    <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 truncate">
                        Nhà: <strong className="font-mono-num text-slate-700">{formatCurrencyVND(rec.houseRent)}</strong>
                      </span>
                      <span className="text-[#E85627] font-semibold inline-flex items-center gap-0.5 shrink-0">
                        Chi tiết
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                ))}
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
                    ? 'bg-gradient-to-r from-[#E85627] to-[#F79A2E] hover:from-[#D1481C] hover:to-[#E5881D] text-white cursor-pointer'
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
                  className="w-full h-11 pl-9 pr-3 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#E85627] transition-colors"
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
                  className="h-10 px-4 bg-[#FFF3EE] hover:bg-[#FFE6DB] text-[#C94218] border border-[#FAD4C5] rounded-xl text-xs font-bold cursor-pointer"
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
                          <div className="w-9 h-9 rounded-xl bg-[#FFF3EE] text-[#E85627] border border-[#FAD4C5] flex items-center justify-center shrink-0">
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
                              <span className="font-mono-num tabular-nums">
                                Nhà: {formatCurrencyVND(rec.houseRent)}
                              </span>
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center -mr-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => exportSingleRecordToExcel(rec)}
                            className="w-9 h-9 text-slate-500 hover:text-[#E85627] hover:bg-[#FFF3EE] rounded-lg flex items-center justify-center transition-colors cursor-pointer"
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
                            className={`border rounded-lg p-1.5 ${getFundMiniCardStyle(fund.fundId)}`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10px] truncate opacity-85">
                                {fund.name} ({fund.percentage}%)
                              </span>
                              {fund.storageLocation && (
                                <span className="text-[9px] font-bold shrink-0 opacity-90">
                                  {fund.storageLocation}
                                </span>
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
                  <FileSpreadsheet className="w-4 h-4 text-[#E85627] shrink-0" />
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
                  className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 hover:text-[#E85627] cursor-pointer py-1"
                >
                  {allExportSelected ? (
                    <CheckSquare className="w-4 h-4 text-[#E85627]" />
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
                        checked ? 'bg-[#FFF3EE]/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="w-5 h-5 text-[#E85627] shrink-0" />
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
                      ? 'bg-gradient-to-r from-[#E85627] to-[#F79A2E] hover:from-[#D1481C] hover:to-[#E5881D] text-white shadow-xs cursor-pointer'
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
            onClick={() => setDetailRecord(null)}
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
                  onClick={() => setDetailRecord(null)}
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
                  className="flex-1 h-11 bg-[#FFF3EE] hover:bg-[#FFE6DB] text-[#C94218] border border-[#FAD4C5] rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Xuất Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteRecord(detailRecord.id);
                    setDetailRecord(null);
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
