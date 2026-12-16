import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  History,
  Download,
  Trash2,
  Search,
  Calendar,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  AlertTriangle,
  Copy,
  Check,
} from 'lucide-react';
import { AllocationRecord } from '../types';
import { formatCurrencyVND } from '../utils/formatters';
import { exportRecordsToExcel, exportSingleRecordToExcel } from '../utils/excel';
import { FundIcon } from './FundIcon';
import { renderStorageBadge } from './AllocateTab';

interface HistoryTabProps {
  records: AllocationRecord[];
  onDeleteRecord: (id: string) => void;
  onClearAll: () => void;
  onNavigateToAllocate: () => void;
}

export const HistoryTab: React.FC<HistoryTabProps> = ({
  records,
  onDeleteRecord,
  onClearAll,
  onNavigateToAllocate,
}) => {
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [expandedRecordId, setExpandedRecordId] = useState<string | null>(null);
  const [selectedRecordForModal, setSelectedRecordForModal] = useState<AllocationRecord | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState<boolean>(false);

  // Filter records based on search term
  const filteredRecords = records.filter((r) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      r.formattedDate.toLowerCase().includes(term) ||
      (r.note && r.note.toLowerCase().includes(term)) ||
      r.totalIncome.toString().includes(term) ||
      r.quickTransferTotal.toString().includes(term)
    );
  });

  // Calculate high-level summary metrics
  const totalAllocatedAllTime = records.reduce((sum, r) => sum + r.totalIncome, 0);
  const totalParentsAllTime = records.reduce(
    (sum, r) => sum + (r.allocations.find((f) => f.fundId === 'parents' || f.name.includes('bố mẹ'))?.amount || 0),
    0
  );
  const totalSavingsAllTime = records.reduce(
    (sum, r) => sum + (r.allocations.find((f) => f.fundId === 'savings' || f.name.includes('Tích lũy'))?.amount || 0),
    0
  );
  const averageIncome = records.length > 0 ? Math.round(totalAllocatedAllTime / records.length) : 0;

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleExportAll = () => {
    try {
      exportRecordsToExcel(filteredRecords.length > 0 ? filteredRecords : records);
    } catch (err: any) {
      alert(err.message || 'Không thể xuất file Excel');
    }
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto">
      {/* Header & Stats Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-3.5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-3 mb-3.5">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#FFF3EE] text-[#E85627] border border-[#FAD4C5] flex items-center justify-center font-bold shrink-0">
              <History className="w-4 h-4" />
            </div>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
              Lịch Sử Phân Bổ
            </h1>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={records.length === 0}
              onClick={handleExportAll}
              className={`px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs ${
                records.length > 0
                  ? 'bg-gradient-to-r from-[#E85627] to-[#F79A2E] hover:from-[#D1481C] hover:to-[#E5881D] text-white cursor-pointer'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Xuất Excel ({records.length})</span>
            </button>

            {records.length > 0 && (
              <button
                type="button"
                onClick={() => setShowClearConfirm(true)}
                className="px-2.5 py-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer"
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

        {/* Search Bar */}
        {records.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm theo ngày, số tiền, ghi chú..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#E85627] focus:bg-white transition-all"
              />
            </div>
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="text-[11px] text-slate-500 hover:text-slate-700 font-medium px-2 py-1 cursor-pointer"
              >
                Xóa
              </button>
            )}
          </div>
        )}
      </div>

      {/* Record List */}
      {records.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
          <div className="w-11 h-11 bg-[#FFF3EE] border border-[#FAD4C5] rounded-xl flex items-center justify-center mx-auto text-[#E85627]">
            <History className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-800">Chưa có lịch sử chia quỹ</h3>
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
      ) : filteredRecords.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-slate-500 text-xs">
          Không tìm thấy kết quả cho "{searchTerm}".
        </div>
      ) : (
        <div className="space-y-3">
          <div className="px-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {filteredRecords.length} bản ghi
            </span>
          </div>

          {filteredRecords.map((rec) => {
            const isExpanded = expandedRecordId === rec.id;
            const laptop = rec.allocations.find((f) => f.fundId === 'laptop' || f.name.includes('Laptop'))?.amount || 0;
            const parents = rec.allocations.find((f) => f.fundId === 'parents' || f.name.includes('bố mẹ'))?.amount || 0;
            const essential = rec.allocations.find((f) => f.fundId === 'essential' || f.name.includes('thiết yếu'))?.amount || 0;
            const savings = rec.allocations.find((f) => f.fundId === 'savings' || f.name.includes('Tích lũy'))?.amount || 0;
            const entertainment = rec.allocations.find((f) => f.fundId === 'entertainment' || f.name.includes('Vui chơi'))?.amount || 0;

            return (
              <div
                key={rec.id}
                className="bg-white rounded-xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all overflow-hidden"
              >
                {/* Main Card Header */}
                <div className="p-3 sm:p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#FFF3EE] text-[#E85627] border border-[#FAD4C5] flex items-center justify-center font-bold shrink-0">
                        <Calendar className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 text-sm">
                            {rec.formattedDate}
                          </span>
                          {rec.note && (
                            <span className="text-[11px] text-slate-500 truncate">
                              · {rec.note}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Thu nhập: <strong className="text-slate-800 font-mono-num">{formatCurrencyVND(rec.totalIncome)}</strong> · Nhà: <span className="font-mono-num">{formatCurrencyVND(rec.houseRent)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => exportSingleRecordToExcel(rec)}
                        className="p-1.5 text-slate-500 hover:text-[#E85627] hover:bg-[#FFF3EE] rounded transition-all cursor-pointer"
                        title="Xuất Excel"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteRecord(rec.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-all cursor-pointer"
                        title="Xóa bản ghi"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedRecordId(isExpanded ? null : rec.id)}
                        className="px-2 py-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-all flex items-center gap-1 text-xs font-semibold cursor-pointer"
                      >
                        <span>{isExpanded ? 'Thu gọn' : 'Chi tiết'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Summary Grid */}
                  <div className="mt-2.5 pt-2.5 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-xs">
                    <div className="bg-slate-50 border border-slate-200/60 rounded-md p-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-slate-500 text-[10px] truncate">Laptop (25%)</span>
                        <span className="text-[9px] text-sky-700 font-bold shrink-0">ZaloPay</span>
                      </div>
                      <span className="font-bold text-slate-800 font-mono-num text-[11px] mt-0.5 block">{formatCurrencyVND(laptop)}</span>
                    </div>
                    <div className="bg-rose-50/70 border border-rose-100 rounded-md p-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-rose-600 text-[10px] truncate">Bố mẹ (15%)</span>
                        <span className="text-[9px] text-rose-700 font-bold shrink-0">MoMo</span>
                      </div>
                      <span className="font-bold text-rose-700 font-mono-num text-[11px] mt-0.5 block">{formatCurrencyVND(parents)}</span>
                    </div>
                    <div className="bg-amber-50/70 border border-amber-100 rounded-md p-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-amber-700 text-[10px] truncate">Thiết yếu (35%)</span>
                        <span className="text-[9px] text-emerald-700 font-bold shrink-0">BIDV</span>
                      </div>
                      <span className="font-bold text-amber-800 font-mono-num text-[11px] mt-0.5 block">{formatCurrencyVND(essential)}</span>
                    </div>
                    <div className="bg-indigo-50/70 border border-indigo-100 rounded-md p-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-indigo-600 text-[10px] truncate">Tích lũy (15%)</span>
                        <span className="text-[9px] text-indigo-700 font-bold shrink-0">MoMo</span>
                      </div>
                      <span className="font-bold text-indigo-700 font-mono-num text-[11px] mt-0.5 block">{formatCurrencyVND(savings)}</span>
                    </div>
                    <div className="bg-purple-50/70 border border-purple-100 rounded-md p-1.5 col-span-2 sm:col-span-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-purple-600 text-[10px] truncate">Vui chơi (10%)</span>
                        <span className="text-[9px] text-amber-700 font-bold shrink-0">SHB</span>
                      </div>
                      <span className="font-bold text-purple-700 font-mono-num text-[11px] mt-0.5 block">{formatCurrencyVND(entertainment)}</span>
                    </div>
                  </div>
                </div>

                {/* Expanded Detailed Breakdown Table */}
                <AnimatePresence>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="border-t border-slate-200 bg-slate-50/80 p-3 sm:p-4"
                    >
                      <div className="bg-white rounded-lg border border-slate-200 overflow-x-auto">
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
                                  onClick={() => handleCopy(rec.houseRent.toString(), `rent_${rec.id}`)}
                                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                                >
                                  {copiedKey === `rent_${rec.id}` ? <Check className="w-3 h-3 text-[#E85627] inline" /> : <Copy className="w-3 h-3 inline" />}
                                </button>
                              </td>
                            </tr>
                            {rec.allocations.map((item) => (
                              <tr key={item.fundId}>
                                <td className="py-2 px-2.5 sm:px-3 font-semibold text-slate-800">
                                  {item.name}
                                </td>
                                <td className="py-2 px-2">
                                  {renderStorageBadge(item.storageLocation)}
                                </td>
                                <td className="py-2 px-1.5 text-center font-mono-num text-slate-600 text-[11px]">
                                  {item.percentage}%
                                </td>
                                <td className="py-2 px-2.5 sm:px-3 text-right font-bold text-slate-800 font-mono-num whitespace-nowrap">
                                  {formatCurrencyVND(item.amount)}
                                </td>
                                <td className="py-2 px-2 text-center">
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(item.amount.toString(), `${item.fundId}_${rec.id}`)}
                                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
                                  >
                                    {copiedKey === `${item.fundId}_${rec.id}` ? <Check className="w-3 h-3 text-[#E85627] inline" /> : <Copy className="w-3 h-3 inline" />}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}

      {/* Confirmation Modal for Clearing All Records */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white rounded-xl max-w-md w-full p-5 shadow-xl border border-slate-200"
          >
            <div className="w-10 h-10 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center mb-3">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900">Xóa toàn bộ lịch sử?</h3>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              Hành động này sẽ xóa vĩnh viễn tất cả {records.length} bản ghi phân bổ thu nhập đã lưu trên trình duyệt của bạn. Bạn không thể hoàn tác sau khi xác nhận.
            </p>
            <div className="flex items-center justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-all"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setShowClearConfirm(false);
                }}
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs"
              >
                Đồng ý xóa hết
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
};
