import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  History,
  Download,
  Trash2,
  Search,
  Calendar,
  Layers,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  AlertTriangle,
  Info,
  CheckCircle,
  Copy,
  Check,
  Eye,
  X,
  ExternalLink,
} from 'lucide-react';
import { AllocationRecord } from '../types';
import { formatCurrencyVND, numberToVietnameseWords } from '../utils/formatters';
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
    <div className="space-y-4 max-w-6xl mx-auto pb-12">
      {/* Header & Stats Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4 mb-4">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <div className="w-7 h-7 rounded-lg bg-[#FFF3EE] text-[#E85627] border border-[#FAD4C5] flex items-center justify-center font-bold">
                <History className="w-4 h-4" />
              </div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                Lịch Sử Phân Bổ & Xuất Báo Cáo
              </h1>
            </div>
            <p className="text-xs text-slate-500">
              Theo dõi lịch sử chia quỹ, kiểm tra chi tiết và xuất file Excel (.xlsx)
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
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
                className="px-2.5 py-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all"
                title="Xóa toàn bộ lịch sử"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xóa tất cả
              </button>
            )}
          </div>
        </div>

        {/* Quick Stats Overview */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">
              Tổng Thu Nhập Đã Chia
            </div>
            <div className="text-lg sm:text-xl font-bold text-slate-900 font-mono-num">
              {formatCurrencyVND(totalAllocatedAllTime)}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              Qua {records.length} lần phân bổ
            </div>
          </div>

          <div className="bg-[#FFF3EE] border border-[#FAD4C5] rounded-lg p-3">
            <div className="text-[10px] font-bold text-[#C94218] uppercase tracking-wider mb-0.5">
              Tổng Hỗ Trợ Bố Mẹ (15%)
            </div>
            <div className="text-lg sm:text-xl font-bold text-[#E85627] font-mono-num">
              {formatCurrencyVND(totalParentsAllTime)}
            </div>
            <div className="text-[10px] text-[#C94218]/80 mt-0.5">
              Khoản phụng dưỡng gia đình
            </div>
          </div>

          <div className="bg-[#FFF8EB] border border-[#FDE2B8] rounded-lg p-3">
            <div className="text-[10px] font-bold text-[#B8680B] uppercase tracking-wider mb-0.5">
              Tổng Tích Lũy Dài Hạn (15%)
            </div>
            <div className="text-lg sm:text-xl font-bold text-[#D97706] font-mono-num">
              {formatCurrencyVND(totalSavingsAllTime)}
            </div>
            <div className="text-[10px] text-[#B8680B]/80 mt-0.5">
              Quỹ an toàn & dự phòng
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">
              Thu Nhập TB / Lần
            </div>
            <div className="text-lg sm:text-xl font-bold text-slate-900 font-mono-num">
              {formatCurrencyVND(averageIncome)}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              Tính trên các bản ghi hiện tại
            </div>
          </div>
        </div>

        {/* Search & Filter Bar */}
        {records.length > 0 && (
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm kiếm theo ngày, số tiền, ghi chú..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#E85627] focus:bg-white transition-all"
              />
            </div>
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="text-[11px] text-slate-500 hover:text-slate-700 font-medium px-2 py-1"
              >
                Xóa tìm kiếm
              </button>
            )}
          </div>
        )}
      </div>

      {/* Record List */}
      {records.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
          <div className="w-12 h-12 bg-[#FFF3EE] border border-[#FAD4C5] rounded-xl flex items-center justify-center mx-auto text-[#E85627]">
            <History className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800">Chưa có bản ghi lịch sử nào</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto mt-0.5">
              Khi bạn thực hiện tính năng "Chia Quỹ" ở màn hình chính, lịch sử sẽ tự động được lưu lại tại đây để quản lý và xuất file Excel.
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateToAllocate}
            className="px-4 py-2 bg-gradient-to-r from-[#E85627] to-[#F79A2E] hover:from-[#D1481C] hover:to-[#E5881D] text-white rounded-lg font-bold text-xs transition-all shadow-xs cursor-pointer inline-flex items-center gap-1.5"
          >
            Đến màn hình Chia Quỹ ngay
          </button>
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-slate-500 text-xs">
          Không tìm thấy bản ghi nào khớp với từ khóa "{searchTerm}".
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Danh sách {filteredRecords.length} lần chia quỹ (Mới nhất ở trên)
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
                <div className="p-3.5 sm:p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-[#FFF3EE] text-[#E85627] border border-[#FAD4C5] flex items-center justify-center font-bold shrink-0 mt-0.5">
                        <Calendar className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 text-sm">
                            {rec.formattedDate}
                          </span>
                          {rec.note && (
                            <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.2 rounded font-medium">
                              {rec.note}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Tổng thu nhập: <strong className="text-slate-800 font-mono-num">{formatCurrencyVND(rec.totalIncome)}</strong> • Tiền nhà: <span className="font-mono-num">{formatCurrencyVND(rec.houseRent)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Separate Highlight Pills & Actions */}
                    <div className="flex items-center gap-2 sm:self-center flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <div className="bg-slate-900 border border-[#E85627]/30 text-white rounded-lg px-2 py-1 text-right">
                          <div className="text-[9px] uppercase font-bold text-[#FF8A65] font-mono tracking-wider">
                            Bố mẹ (15%)
                          </div>
                          <div className="text-xs sm:text-sm font-extrabold text-[#FF8A65] font-mono-num">
                            {formatCurrencyVND(parents)}
                          </div>
                        </div>
                        <div className="bg-slate-900 border border-[#F79A2E]/30 text-white rounded-lg px-2 py-1 text-right">
                          <div className="text-[9px] uppercase font-bold text-[#F79A2E] font-mono tracking-wider">
                            Tích lũy (15%)
                          </div>
                          <div className="text-xs sm:text-sm font-extrabold text-[#F79A2E] font-mono-num">
                            {formatCurrencyVND(savings)}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => exportSingleRecordToExcel(rec)}
                        className="p-1.5 text-slate-500 hover:text-[#E85627] hover:bg-[#FFF3EE] rounded transition-all cursor-pointer"
                        title="Xuất file Excel cho lần này"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteRecord(rec.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-all"
                        title="Xóa bản ghi này"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedRecordId(isExpanded ? null : rec.id)}
                        className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-all flex items-center gap-1 text-xs font-semibold"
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

                  {/* Summary Grid Pills */}
                  <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-xs">
                    <div className="bg-slate-50 border border-slate-200/60 rounded-md p-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 block text-[10px]">Mua Laptop (25%)</span>
                        <span className="text-[9px] bg-sky-100 text-sky-800 font-bold px-1 rounded">ZaloPay</span>
                      </div>
                      <span className="font-bold text-slate-800 font-mono-num text-[11px] mt-0.5 block">{formatCurrencyVND(laptop)}</span>
                    </div>
                    <div className="bg-rose-50/70 border border-rose-100 rounded-md p-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-rose-600 block text-[10px]">Bố mẹ (15%)</span>
                        <span className="text-[9px] bg-rose-100 text-rose-800 font-bold px-1 rounded">MoMo (Bố mẹ)</span>
                      </div>
                      <span className="font-bold text-rose-700 font-mono-num text-[11px] mt-0.5 block">{formatCurrencyVND(parents)}</span>
                    </div>
                    <div className="bg-amber-50/70 border border-amber-100 rounded-md p-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-amber-600 block text-[10px]">Thiết yếu (35%)</span>
                        <span className="text-[9px] bg-emerald-100 text-emerald-800 font-bold px-1 rounded">BIDV</span>
                      </div>
                      <span className="font-bold text-amber-700 font-mono-num text-[11px] mt-0.5 block">{formatCurrencyVND(essential)}</span>
                    </div>
                    <div className="bg-indigo-50/70 border border-indigo-100 rounded-md p-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-indigo-600 block text-[10px]">Tích lũy (15%)</span>
                        <span className="text-[9px] bg-indigo-100 text-indigo-800 font-bold px-1 rounded">MoMo (Tích lũy)</span>
                      </div>
                      <span className="font-bold text-indigo-700 font-mono-num text-[11px] mt-0.5 block">{formatCurrencyVND(savings)}</span>
                    </div>
                    <div className="bg-purple-50/70 border border-purple-100 rounded-md p-1.5 col-span-2 sm:col-span-1">
                      <div className="flex items-center justify-between">
                        <span className="text-purple-600 block text-[10px]">Vui chơi (10%)</span>
                        <span className="text-[9px] bg-amber-100 text-amber-800 font-bold px-1 rounded">SHB</span>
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
                      <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-2">
                        Chi tiết từng quỹ trong lần phân bổ này:
                      </div>

                      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 text-[11px]">
                            <tr>
                              <th className="py-2 px-3">Tên Quỹ</th>
                              <th className="py-2 px-2.5">Nơi Lưu Trữ</th>
                              <th className="py-2 px-2 text-center">Tỷ Lệ</th>
                              <th className="py-2 px-3 text-right">Số Tiền</th>
                              <th className="py-2 px-3">Mục Đích</th>
                              <th className="py-2 px-2 text-center">Sao Chép</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-xs">
                            <tr>
                              <td className="py-2 px-3 font-semibold text-slate-800">Tiền nhà cố định</td>
                              <td className="py-2 px-2.5">{renderStorageBadge(rec.houseRentStorage || 'SHB')}</td>
                              <td className="py-2 px-2 text-center text-slate-500 text-[11px]">Cố định</td>
                              <td className="py-2 px-3 text-right font-bold text-slate-800 font-mono-num">
                                {formatCurrencyVND(rec.houseRent)}
                              </td>
                              <td className="py-2 px-3 text-slate-500 text-[11px]">Tiền trọ / nhà ở</td>
                              <td className="py-2 px-2 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleCopy(rec.houseRent.toString(), `rent_${rec.id}`)}
                                  className="text-slate-400 hover:text-slate-700"
                                >
                                  {copiedKey === `rent_${rec.id}` ? <Check className="w-3 h-3 text-[#E85627] inline" /> : <Copy className="w-3 h-3 inline" />}
                                </button>
                              </td>
                            </tr>
                            {rec.allocations.map((item) => (
                              <tr key={item.fundId}>
                                <td className="py-2 px-3 font-semibold text-slate-800">
                                  {item.name}
                                </td>
                                <td className="py-2 px-2.5">
                                  {renderStorageBadge(item.storageLocation)}
                                </td>
                                <td className="py-2 px-2 text-center font-mono-num text-slate-600 text-[11px]">
                                  {item.percentage}%
                                </td>
                                <td className="py-2 px-3 text-right font-bold text-slate-800 font-mono-num">
                                  {formatCurrencyVND(item.amount)}
                                </td>
                                <td className="py-2 px-3 text-slate-500 text-[11px]">
                                  {item.description}
                                </td>
                                <td className="py-2 px-2 text-center">
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(item.amount.toString(), `${item.fundId}_${rec.id}`)}
                                    className="text-slate-400 hover:text-slate-700"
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
