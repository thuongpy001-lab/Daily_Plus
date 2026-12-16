import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Sliders,
  Save,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  ReceiptText,
  Percent,
  Lock,
  Trash2,
  Download,
  Upload,
  Sparkles,
} from 'lucide-react';
import { AppSettings, FundRule, AllocationRecord } from '../types';
import { HubData } from '../types/hub';
import { DEFAULT_SETTINGS } from '../constants';
import { formatCurrencyVND, formatInputNumber, parseFormattedNumber, numberToVietnameseWords } from '../utils/formatters';
import { FundIcon } from './FundIcon';
import { PinModal } from './hub/PinModal';

interface SettingsTabProps {
  settings: AppSettings;
  onSaveSettings: (newSettings: AppSettings) => void;
  records: AllocationRecord[];
  hubData: HubData;
  onUpdateHubData: (updater: (prev: HubData) => HubData) => void;
  onImportFullBackup: (payload: { settings?: AppSettings; records?: AllocationRecord[]; hubData?: HubData }) => void;
}

const COMMON_STORAGE_OPTIONS = ['SHB', 'MoMo (Bố mẹ)', 'MoMo (Tích lũy)', 'MoMo', 'ZaloPay', 'BIDV', 'Techcombank', 'Vietcombank', 'MB Bank', 'VPBank', 'Tiền mặt'];

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  onSaveSettings,
  records,
  hubData,
  onUpdateHubData,
  onImportFullBackup,
}) => {
  const [houseRentInput, setHouseRentInput] = useState<string>(
    formatInputNumber(settings.houseRent)
  );
  const [houseRentStorage, setHouseRentStorage] = useState<string>(
    settings.houseRentStorage || 'SHB'
  );
  const [funds, setFunds] = useState<FundRule[]>(settings.funds);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const [pinDialog, setPinDialog] = useState<'set' | 'verify-change' | 'verify-off' | null>(null);
  const [brandName, setBrandName] = useState(hubData.brand.name);
  const [brandEmoji, setBrandEmoji] = useState(hubData.brand.avatarValue);
  const [showTrash, setShowTrash] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);

  const rawHouseRent = parseFormattedNumber(houseRentInput);

  // Calculate current sum of percentages
  const currentTotalPercent = funds.reduce((acc, f) => acc + (Number(f.percentage) || 0), 0);
  const isValid100Percent = currentTotalPercent === 100;
  const differenceFrom100 = 100 - currentTotalPercent;

  const handlePercentageChange = (id: string, newPercentageStr: string) => {
    const cleanNum = parseInt(newPercentageStr.replace(/\D/g, ''), 10);
    const newPercent = isNaN(cleanNum) ? 0 : Math.min(100, Math.max(0, cleanNum));

    setFunds((prev) =>
      prev.map((f) => (f.id === id ? { ...f, percentage: newPercent } : f))
    );
    setSaveSuccess(false);
  };

  const handleStorageLocationChange = (id: string, newStorage: string) => {
    setFunds((prev) =>
      prev.map((f) => (f.id === id ? { ...f, storageLocation: newStorage } : f))
    );
    setSaveSuccess(false);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid100Percent) return;
    if (rawHouseRent <= 0) {
      alert('Vui lòng nhập tiền nhà hợp lệ lớn hơn 0 ₫');
      return;
    }

    onSaveSettings({
      houseRent: rawHouseRent,
      houseRentStorage: houseRentStorage.trim() || 'SHB',
      funds,
    });

    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  const handleResetDefaults = () => {
    if (
      window.confirm(
        'Bạn có chắc chắn muốn khôi phục lại cấu hình gốc (Tiền nhà: 2.500.000đ [SHB], Laptop [ZaloPay 25%], Bố mẹ [MoMo (Bố mẹ) 15%], Thiết yếu [BIDV 35%], Tích lũy [MoMo (Tích lũy) 15%], Vui chơi [SHB 10%])?'
      )
    ) {
      setHouseRentInput(formatInputNumber(DEFAULT_SETTINGS.houseRent));
      setHouseRentStorage(DEFAULT_SETTINGS.houseRentStorage || 'SHB');
      setFunds(DEFAULT_SETTINGS.funds);
      onSaveSettings(DEFAULT_SETTINGS);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    }
  };

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-3.5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-3 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#FFF3EE] text-[#E85627] border border-[#FAD4C5] flex items-center justify-center font-bold shrink-0">
              <Sliders className="w-4 h-4" />
            </div>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
              Cài Đặt Mặc Định
            </h1>
          </div>

          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Khôi phục mặc định
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-5">
          {/* SECTION 1: Fixed House Rent */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 sm:p-5 space-y-3">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
              <ReceiptText className="w-4 h-4 text-[#E85627]" />
              <span>1. Tiền nhà cố định</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 max-w-2xl">
              <div className="sm:col-span-7">
                <label htmlFor="house-rent-setting" className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Số tiền (VNĐ)
                </label>
                <div className="relative">
                  <input
                    id="house-rent-setting"
                    type="text"
                    inputMode="numeric"
                    value={houseRentInput}
                    onChange={(e) => {
                      setHouseRentInput(formatInputNumber(e.target.value));
                      setSaveSuccess(false);
                    }}
                    className="w-full pl-3.5 pr-10 py-2 bg-white border border-slate-300 rounded-lg text-base sm:text-lg font-bold text-slate-900 font-mono-num focus:border-[#E85627] focus:outline-none transition-all shadow-xs"
                    placeholder="2.500.000"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    ₫
                  </span>
                </div>
                {rawHouseRent > 0 && (
                  <div className="mt-1 text-[11px] text-[#E85627] font-medium">
                    {numberToVietnameseWords(rawHouseRent)}
                  </div>
                )}
              </div>

              <div className="sm:col-span-5">
                <label htmlFor="house-rent-storage" className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Nơi lưu trữ
                </label>
                <input
                  id="house-rent-storage"
                  type="text"
                  list="storage-options"
                  value={houseRentStorage}
                  onChange={(e) => {
                    setHouseRentStorage(e.target.value);
                    setSaveSuccess(false);
                  }}
                  placeholder="SHB"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-900 focus:border-[#E85627] focus:outline-none transition-all shadow-xs"
                />
              </div>
            </div>
          </div>

          {/* SECTION 2: Percentage Allocation Rules */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                <Percent className="w-4 h-4 text-[#F79A2E]" />
                <span>2. Tỷ lệ & Nơi lưu trữ 5 quỹ</span>
              </div>

              {/* Total Percentage Status Badge */}
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold font-mono-num flex items-center gap-1.5 ${
                  isValid100Percent
                    ? 'bg-[#FFF3EE] text-[#C94218] border border-[#FAD4C5]'
                    : 'bg-rose-100 text-rose-800 border border-rose-300 animate-pulse'
                }`}
              >
                {isValid100Percent ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#E85627]" />
                    Tổng 100%
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                    {currentTotalPercent}% ({differenceFrom100 > 0 ? `thiếu ${differenceFrom100}%` : `thừa ${Math.abs(differenceFrom100)}%`})
                  </>
                )}
              </span>
            </div>

            <datalist id="storage-options">
              {COMMON_STORAGE_OPTIONS.map((opt) => (
                <option key={opt} value={opt} />
              ))}
            </datalist>

            {/* List of Fund Inputs */}
            <div className="space-y-2.5">
              {funds.map((fund) => (
                <div
                  key={fund.id}
                  className="bg-white border border-slate-200 rounded-lg p-3 sm:p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:border-slate-300 transition-all shadow-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                      <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        fund.id === 'laptop'
                          ? 'bg-[#FFF8EB] text-[#D97706]'
                          : fund.id === 'parents'
                          ? 'bg-[#FFF3EE] text-[#E85627]'
                          : fund.id === 'essential'
                          ? 'bg-amber-100 text-amber-700'
                          : fund.id === 'savings'
                          ? 'bg-orange-100 text-[#C94218]'
                          : 'bg-purple-100 text-purple-700'
                      }`}
                    >
                      <FundIcon name={fund.iconName} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 text-xs">
                        {fund.name}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate hidden sm:block">
                        {fund.description}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-end md:self-center shrink-0">
                    {/* Storage Location Input */}
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-500 hidden sm:inline">
                        Lưu trữ:
                      </span>
                      <input
                        type="text"
                        list="storage-options"
                        value={fund.storageLocation || ''}
                        onChange={(e) => handleStorageLocationChange(fund.id, e.target.value)}
                        placeholder="Nơi lưu trữ (Ví dụ: SHB, MoMo...)"
                        className="w-28 sm:w-32 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs font-bold text-slate-800 focus:bg-white focus:border-[#E85627] focus:outline-none"
                      />
                    </div>

                    {/* Percentage Input */}
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-500 hidden sm:inline">
                        Tỷ lệ:
                      </span>
                      <div className="relative w-20 sm:w-24">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={fund.percentage}
                          onChange={(e) => handlePercentageChange(fund.id, e.target.value)}
                          className="w-full pl-2 pr-6 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-right font-bold text-slate-900 font-mono-num text-xs focus:bg-white focus:border-[#E85627] focus:outline-none"
                        />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                          %
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Validation Error Banner if NOT 100% */}
            {!isValid100Percent && (
              <motion.div
                initial={{ opacity: 0, y: -5 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs flex items-start gap-2.5"
              >
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Tổng các khoản % chưa đúng bằng 100%!</div>
                  <div className="text-[11px] text-rose-700 mt-0.5 leading-relaxed">
                    Hiện tại tổng là <strong>{currentTotalPercent}%</strong> ({differenceFrom100 > 0 ? `Đang thiếu ${differenceFrom100}%` : `Đang vượt quá ${Math.abs(differenceFrom100)}%`}). Vui lòng điều chỉnh lại các ô nhập liệu phía trên để có thể lưu cài đặt.
                  </div>
                </div>
              </motion.div>
            )}

            {/* Success Banner */}
            {saveSuccess && (
              <motion.div
                initial={{ opacity: 0, y: -5 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-3 bg-[#FFF3EE] border border-[#FAD4C5] rounded-lg text-[#C94218] text-xs flex items-center gap-2 font-medium"
              >
                <CheckCircle2 className="w-4 h-4 text-[#E85627] shrink-0" />
                <span>Đã lưu thành công cấu hình cài đặt mới vào bộ nhớ trình duyệt!</span>
              </motion.div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3 pt-3 border-t border-slate-100">
            <button
              type="submit"
              disabled={!isValid100Percent}
              className={`w-full sm:w-auto px-6 py-2.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-xs ${
                isValid100Percent
                  ? 'bg-gradient-to-r from-[#E85627] to-[#F79A2E] hover:from-[#D1481C] hover:to-[#E5881D] text-white cursor-pointer'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              <Save className="w-3.5 h-3.5" />
              <span>Lưu Cài Đặt</span>
            </button>

            {!isValid100Percent && (
              <span className="text-xs text-rose-600 font-medium">
                Cần tổng 100% để lưu
              </span>
            )}
          </div>
        </form>
      </div>

      {/* Kho Cá Nhân & Bảo Mật / Sao Lưu */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-3.5 sm:p-6 space-y-4">
        <h2 className="text-sm sm:text-base font-bold text-slate-900">
          Kho Cá Nhân & Sao Lưu
        </h2>

        {/* Brand Customization */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
          <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#E85627]" />
            <span>Tên & Icon hiển thị</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              maxLength={2}
              value={brandEmoji}
              onChange={(e) => setBrandEmoji(e.target.value)}
              placeholder="💰"
              className="w-12 text-center py-1.5 text-sm bg-white border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              placeholder="Tên ứng dụng..."
              className="flex-1 min-w-[160px] px-3 py-1.5 text-xs font-bold bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#E85627]"
            />
            <button
              type="button"
              onClick={() => {
                onUpdateHubData((prev) => ({
                  ...prev,
                  brand: {
                    name: brandName.trim() || 'Quản Lý Tài Chính',
                    avatarType: 'emoji',
                    avatarValue: brandEmoji.trim(),
                  },
                }));
                setBackupNotice('Đã cập nhật Tên & Icon');
                setTimeout(() => setBackupNotice(null), 2000);
              }}
              className="px-3 py-1.5 bg-[#E85627] text-white rounded-lg text-xs font-bold cursor-pointer"
            >
              Áp dụng
            </button>
          </div>
        </div>

        {/* 4-digit PIN Lock */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <Lock className="w-4 h-4 text-[#E85627]" />
            <span>
              Khóa PIN Ghi chú riêng tư ({hubData.pinHash ? 'Đang bật' : 'Chưa đặt'})
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {hubData.pinHash ? (
              <>
                <button
                  type="button"
                  onClick={() => setPinDialog('verify-change')}
                  className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Đổi PIN
                </button>
                <button
                  type="button"
                  onClick={() => setPinDialog('verify-off')}
                  className="px-2.5 py-1 bg-rose-50 border border-rose-200 rounded-lg text-xs font-semibold text-rose-700 cursor-pointer"
                >
                  Tắt PIN
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setPinDialog('set')}
                className="px-3 py-1 bg-slate-900 text-white rounded-lg text-xs font-bold cursor-pointer"
              >
                Đặt PIN 4 số
              </button>
            )}
          </div>
        </div>

        {/* 30-day Trash */}
        {(() => {
          const trashItems: { kind: string; id: string; title: string; deletedAt: number }[] = [
            ...hubData.notes.filter((x) => x.deletedAt).map((x) => ({ kind: 'notes', id: x.id, title: x.title || 'Ghi chú', deletedAt: x.deletedAt! })),
            ...hubData.deadlines.filter((x) => x.deletedAt).map((x) => ({ kind: 'deadlines', id: x.id, title: x.title, deletedAt: x.deletedAt! })),
            ...hubData.events.filter((x) => x.deletedAt).map((x) => ({ kind: 'events', id: x.id, title: x.title, deletedAt: x.deletedAt! })),
            ...hubData.tracks.filter((x) => x.deletedAt).map((x) => ({ kind: 'tracks', id: x.id, title: x.title, deletedAt: x.deletedAt! })),
            ...hubData.quizzes.filter((x) => x.deletedAt).map((x) => ({ kind: 'quizzes', id: x.id, title: x.title, deletedAt: x.deletedAt! })),
            ...hubData.docs.filter((x) => x.deletedAt).map((x) => ({ kind: 'docs', id: x.id, title: x.title, deletedAt: x.deletedAt! })),
          ].sort((a, b) => b.deletedAt - a.deletedAt);

          const restoreItem = (kind: string, id: string) => {
            onUpdateHubData((prev) => ({
              ...prev,
              [kind]: (prev as any)[kind].map((item: any) =>
                item.id === id ? { ...item, deletedAt: undefined } : item
              ),
            }));
          };

          const permanentDelete = (kind: string, id: string) => {
            onUpdateHubData((prev) => ({
              ...prev,
              [kind]: (prev as any)[kind].filter((item: any) => item.id !== id),
            }));
          };

          const emptyTrash = () => {
            onUpdateHubData((prev) => ({
              ...prev,
              notes: prev.notes.filter((x) => !x.deletedAt),
              deadlines: prev.deadlines.filter((x) => !x.deletedAt),
              events: prev.events.filter((x) => !x.deletedAt),
              tracks: prev.tracks.filter((x) => !x.deletedAt),
              quizzes: prev.quizzes.filter((x) => !x.deletedAt),
              docs: prev.docs.filter((x) => !x.deletedAt),
            }));
          };

          return (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <Trash2 className="w-4 h-4 text-slate-600" />
                  <span>Thùng rác 30 ngày ({trashItems.length})</span>
                </div>
                <div className="flex items-center gap-2">
                  {trashItems.length > 0 && (
                    <button
                      type="button"
                      onClick={emptyTrash}
                      className="text-xs font-semibold text-rose-600 cursor-pointer"
                    >
                      Dọn sạch
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowTrash((v) => !v)}
                    className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    {showTrash ? 'Ẩn' : 'Mở'}
                  </button>
                </div>
              </div>

              {showTrash && (
                <div className="space-y-1.5 pt-1">
                  {trashItems.length === 0 ? (
                    <div className="text-xs text-slate-400">Thùng rác trống.</div>
                  ) : (
                    trashItems.map((item) => {
                      const daysLeft = Math.max(
                        1,
                        30 - Math.floor((Date.now() - item.deletedAt) / (1000 * 60 * 60 * 24))
                      );
                      return (
                        <div
                          key={`${item.kind}-${item.id}`}
                          className="bg-white border border-slate-200 rounded-lg p-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-800 truncate">{item.title}</div>
                            <div className="text-[10px] text-slate-400">Còn {daysLeft} ngày</div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => restoreItem(item.kind, item.id)}
                              className="px-2 py-1 bg-[#FFF3EE] text-[#E85627] rounded font-bold text-[11px] cursor-pointer"
                            >
                              Khôi phục
                            </button>
                            <button
                              type="button"
                              onClick={() => permanentDelete(item.kind, item.id)}
                              className="p-1 text-rose-500 cursor-pointer"
                              title="Xóa ngay"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* JSON Export / Import */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-800">Sao lưu dữ liệu (JSON)</div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const payload = {
                  exportedAt: new Date().toISOString(),
                  settings,
                  records,
                  hubData,
                };
                const blob = new Blob([JSON.stringify(payload, null, 2)], {
                  type: 'application/json',
                });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `backup_taichinh_khocanhan_${new Date().toISOString().slice(0, 10)}.json`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                setBackupNotice('Đã xuất file sao lưu JSON');
                setTimeout(() => setBackupNotice(null), 2500);
              }}
              className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700 flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#E85627]" />
              <span>Xuất JSON</span>
            </button>

            <label className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-[#F79A2E]" />
              <span>Nhập JSON</span>
              <input
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    try {
                      const parsed = JSON.parse(String(reader.result));
                      onImportFullBackup(parsed);
                      setBackupNotice('Đã khôi phục dữ liệu thành công');
                    } catch {
                      setBackupNotice('File JSON không hợp lệ');
                    }
                    setTimeout(() => setBackupNotice(null), 2500);
                  };
                  reader.readAsText(file);
                }}
              />
            </label>
          </div>
        </div>

        {backupNotice && (
          <div className="text-xs font-semibold text-[#C94218] bg-[#FFF3EE] border border-[#FAD4C5] rounded-lg px-3 py-2">
            {backupNotice}
          </div>
        )}
      </div>

      {pinDialog && (
        <PinModal
          title={
            pinDialog === 'set'
              ? 'Đặt mã PIN 4 số'
              : pinDialog === 'verify-change'
              ? 'Xác nhận PIN hiện tại'
              : 'Xác nhận tắt mã PIN'
          }
          onConfirm={(entered) => {
            if (pinDialog === 'set') {
              onUpdateHubData((prev) => ({ ...prev, pinHash: entered }));
              setPinDialog(null);
              return true;
            }
            if (entered !== hubData.pinHash) return false;
            if (pinDialog === 'verify-change') {
              setPinDialog('set');
              return true;
            }
            onUpdateHubData((prev) => ({ ...prev, pinHash: null }));
            setPinDialog(null);
            return true;
          }}
          onClose={() => setPinDialog(null)}
        />
      )}
    </div>
  );
};
