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
  Sparkles,
  Info,
  HelpCircle,
} from 'lucide-react';
import { AppSettings, FundRule } from '../types';
import { DEFAULT_SETTINGS } from '../constants';
import { formatCurrencyVND, formatInputNumber, parseFormattedNumber, numberToVietnameseWords } from '../utils/formatters';
import { FundIcon } from './FundIcon';

interface SettingsTabProps {
  settings: AppSettings;
  onSaveSettings: (newSettings: AppSettings) => void;
}

const COMMON_STORAGE_OPTIONS = ['SHB', 'MoMo (Bố mẹ)', 'MoMo (Tích lũy)', 'MoMo', 'ZaloPay', 'BIDV', 'Techcombank', 'Vietcombank', 'MB Bank', 'VPBank', 'Tiền mặt'];

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  onSaveSettings,
}) => {
  const [houseRentInput, setHouseRentInput] = useState<string>(
    formatInputNumber(settings.houseRent)
  );
  const [houseRentStorage, setHouseRentStorage] = useState<string>(
    settings.houseRentStorage || 'SHB'
  );
  const [funds, setFunds] = useState<FundRule[]>(settings.funds);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);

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
    <div className="space-y-4 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4 mb-4">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <div className="w-7 h-7 rounded-lg bg-[#FFF3EE] text-[#E85627] border border-[#FAD4C5] flex items-center justify-center font-bold">
                <Sliders className="w-4 h-4" />
              </div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                Cài Đặt Thông Số Mặc Định
              </h1>
            </div>
            <p className="text-xs text-slate-500">
              Thiết lập tiền nhà cố định và tỷ lệ phân bổ các quỹ theo nhu cầu tài chính cá nhân
            </p>
          </div>

          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all self-start sm:self-auto cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Khôi phục mặc định
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-6">
          {/* SECTION 1: Fixed House Rent */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
              <ReceiptText className="w-4 h-4 text-[#E85627]" />
              <span>1. Tiền nhà cố định & Nơi lưu trữ (VNĐ)</span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Khoản tiền này sẽ được trừ trực tiếp từ tổng thu nhập đầu tiên. Bạn có thể sửa đổi bất cứ lúc nào khi chủ nhà thay đổi giá thuê.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 max-w-2xl">
              <div className="sm:col-span-7">
                <label htmlFor="house-rent-setting" className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Số tiền phòng trọ / căn hộ (Mặc định: 2.500.000 ₫)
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
                    className="w-full pl-3.5 pr-10 py-2 bg-white border border-slate-300 rounded-lg text-lg font-bold text-slate-900 font-mono-num focus:border-[#E85627] focus:outline-none transition-all shadow-xs"
                    placeholder="2.500.000"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    ₫
                  </span>
                </div>
                {rawHouseRent > 0 && (
                  <div className="mt-1 text-[11px] text-[#E85627] font-medium">
                    Bằng chữ: <strong>{numberToVietnameseWords(rawHouseRent)}</strong>
                  </div>
                )}
              </div>

              <div className="sm:col-span-5">
                <label htmlFor="house-rent-storage" className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Nơi lưu trữ / Tài khoản
                </label>
                <div className="relative">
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
                <div className="mt-1 text-[10px] text-slate-500">
                  Gợi ý: SHB, BIDV, MoMo, ZaloPay...
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 2: Percentage Allocation Rules */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                <Percent className="w-4 h-4 text-[#F79A2E]" />
                <span>2. Tỷ lệ % & Nơi lưu trữ cho từng quỹ</span>
              </div>

              {/* Total Percentage Status Badge */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-medium">Tổng tỷ lệ:</span>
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
                      100% (Hợp lệ)
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                      {currentTotalPercent}% (Lệch {differenceFrom100 > 0 ? `thiếu ${differenceFrom100}%` : `thừa ${Math.abs(differenceFrom100)}%`})
                    </>
                  )}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-500">
              * Tỷ lệ % được tính trên <strong>(Tổng thu nhập - Tiền nhà)</strong>. Bạn có thể chọn hoặc nhập tên ngân hàng/ví lưu trữ cho từng quỹ.
            </p>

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
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">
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
              className={`px-6 py-2 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-xs ${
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
                * Cần tổng 100% để kích hoạt nút Lưu
              </span>
            )}
          </div>
        </form>
      </div>

      {/* Guide Card */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-600 space-y-1.5">
        <div className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
          <HelpCircle className="w-3.5 h-3.5 text-slate-500" />
          Quy tắc phân bổ hoạt động như thế nào?
        </div>
        <p className="leading-relaxed text-[11px]">
          <strong>Bước 1:</strong> Khi bạn nhập Tổng thu nhập (ví dụ: 15.000.000 ₫), hệ thống sẽ trừ trước số tiền nhà cố định (ví dụ: 2.500.000 ₫).
        </p>
        <p className="leading-relaxed text-[11px]">
          <strong>Bước 2:</strong> Số tiền còn lại (12.500.000 ₫) sẽ được chia lần lượt theo các tỷ lệ bạn đã cài đặt: Laptop (25%), Hỗ trợ bố mẹ (15%), Chi tiêu thiết yếu (35%), Tích lũy (15%), Vui chơi (10%).
        </p>
        <p className="leading-relaxed text-[11px]">
          <strong>Bước 3:</strong> Khối "Tổng chuyển khoản nhanh" sẽ tự động cộng [Hỗ trợ bố mẹ] + [Tích lũy] = 30% để bạn thực hiện 1 lần chuyển khoản duy nhất thuận tiện.
        </p>
      </div>
    </div>
  );
};
