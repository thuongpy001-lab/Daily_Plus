import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Calculator,
  ArrowRight,
  Copy,
  Check,
  Download,
  Share2,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  Info,
  Layers,
  ArrowUpRight,
  ReceiptText,
  RotateCcw,
  Edit3,
  Save,
  CheckSquare,
  Square,
  ShieldAlert,
  Building2,
  Smartphone,
  Zap,
  CreditCard,
  Landmark,
  Wallet,
  HeartHandshake,
  PiggyBank,
} from 'lucide-react';
import { AppSettings, AllocationRecord, FundAllocationResult } from '../types';
import {
  formatCurrencyVND,
  formatInputNumber,
  parseFormattedNumber,
  numberToVietnameseWords,
  formatDateTimeVN,
} from '../utils/formatters';
import { exportSingleRecordToExcel } from '../utils/excel';
import { calculateExactAllocations } from '../utils/calculator';
import { FundIcon } from './FundIcon';

export function renderStorageBadge(storageName?: string, className = '') {
  if (!storageName) {
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-500 border border-slate-200 ${className}`}>
        Chưa đặt
      </span>
    );
  }
  const name = storageName.trim();
  const lower = name.toLowerCase();

  if (lower.includes('shb')) {
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 text-amber-900 border border-amber-300 shadow-2xs ${className}`}>
        <Landmark className="w-3 h-3 text-amber-600 shrink-0" />
        <span>SHB</span>
      </span>
    );
  }
  if (lower.includes('momo')) {
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-pink-50 text-pink-800 border border-pink-200 shadow-2xs ${className}`}>
        <Smartphone className="w-3 h-3 text-pink-600 shrink-0" />
        <span>{name}</span>
      </span>
    );
  }
  if (lower.includes('zalo')) {
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-sky-50 text-sky-800 border border-sky-200 shadow-2xs ${className}`}>
        <Zap className="w-3 h-3 text-sky-600 shrink-0" />
        <span>ZaloPay</span>
      </span>
    );
  }
  if (lower.includes('bidv')) {
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-900 border border-emerald-300 shadow-2xs ${className}`}>
        <CreditCard className="w-3 h-3 text-emerald-600 shrink-0" />
        <span>BIDV</span>
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-800 border border-slate-200 shadow-2xs ${className}`}>
      <Building2 className="w-3 h-3 text-slate-500 shrink-0" />
      <span>{name}</span>
    </span>
  );
}

interface AllocateTabProps {
  settings: AppSettings;
  onUpdateSettings: (newSettings: AppSettings) => void;
  onSaveRecord: (record: AllocationRecord) => void;
  onNavigateToHistory: () => void;
}

export const AllocateTab: React.FC<AllocateTabProps> = ({
  settings,
  onUpdateSettings,
  onSaveRecord,
  onNavigateToHistory,
}) => {
  const [incomeInput, setIncomeInput] = useState<string>('');
  const [houseRentInput, setHouseRentInput] = useState<string>(
    formatInputNumber(settings.houseRent)
  );
  const [isEditingRent, setIsEditingRent] = useState<boolean>(false);
  const [customNote, setCustomNote] = useState<string>('');
  
  // Current calculation result
  const [result, setResult] = useState<AllocationRecord | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [completedFundIds, setCompletedFundIds] = useState<Record<string, boolean>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Sync house rent input when settings change
  useEffect(() => {
    setHouseRentInput(formatInputNumber(settings.houseRent));
  }, [settings.houseRent]);

  const rawIncome = parseFormattedNumber(incomeInput);
  const rawHouseRent = parseFormattedNumber(houseRentInput);

  // Calculate sum of percentages to ensure validity
  const totalPercentage = settings.funds.reduce((acc, f) => acc + (f.percentage || 0), 0);

  // Handle calculation
  const handleCalculate = (saveToHistory: boolean = true) => {
    setErrorMessage(null);

    if (rawIncome <= 0) {
      setErrorMessage('Vui lòng nhập số tiền thu nhập hợp lệ lớn hơn 0 ₫');
      return;
    }

    if (rawHouseRent >= rawIncome) {
      setErrorMessage(
        `Lỗi: Tiền nhà (${formatCurrencyVND(rawHouseRent)}) phải nhỏ hơn Tổng thu nhập (${formatCurrencyVND(rawIncome)}). Vui lòng điều chỉnh lại!`
      );
      return;
    }

    if (totalPercentage !== 100) {
      setErrorMessage(
        `Lỗi cấu hình: Tổng tỷ lệ các quỹ trong Cài Đặt hiện tại là ${totalPercentage}%, cần đúng 100% để phân bổ chính xác.`
      );
      return;
    }

    const remainingIncome = rawIncome - rawHouseRent;

    // Calculate each fund with Largest Remainder Method (Hare-Niemeyer) - exact to the dong
    const allocations: FundAllocationResult[] = calculateExactAllocations(remainingIncome, settings.funds);

    // Calculate quick transfer sum (Hỗ trợ bố mẹ + Tích lũy dài hạn)
    const quickTransferTotal = allocations
      .filter((a) => a.isQuickTransferTarget)
      .reduce((sum, a) => sum + a.amount, 0);

    const now = new Date();
    const newRecord: AllocationRecord = {
      id: 'rec_' + Date.now(),
      timestamp: now.toISOString(),
      formattedDate: formatDateTimeVN(now),
      totalIncome: rawIncome,
      houseRent: rawHouseRent,
      houseRentStorage: settings.houseRentStorage || 'SHB',
      remainingIncome,
      allocations,
      quickTransferTotal,
      note: customNote.trim() || undefined,
    };

    setResult(newRecord);
    setCompletedFundIds({});

    // Save record to history ONLY when user explicitly clicks the calculate button
    if (saveToHistory) {
      onSaveRecord(newRecord);
    }
  };

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const toggleFundCompleted = (fundId: string) => {
    setCompletedFundIds((prev) => ({
      ...prev,
      [fundId]: !prev[fundId],
    }));
  };

  const handleSaveRentToSettings = () => {
    onUpdateSettings({
      ...settings,
      houseRent: rawHouseRent,
    });
    setIsEditingRent(false);
  };

  // Find parents & savings funds for quick breakdown display
  const parentsFund = result?.allocations.find((a) => a.fundId === 'parents' || a.name.includes('bố mẹ'));
  const savingsFund = result?.allocations.find((a) => a.fundId === 'savings' || a.name.includes('Tích lũy'));

  // Calculate sum of allocations + rent for the summary row
  const calculatedSum = result
    ? result.houseRent + result.allocations.reduce((s, a) => s + a.amount, 0)
    : 0;
  const isMatch = result ? calculatedSum === result.totalIncome : false;

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-12">
      {/* Top Banner / Hero Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4 mb-4">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <div className="w-7 h-7 rounded-lg bg-[#FFF3EE] text-[#E85627] border border-[#FAD4C5] flex items-center justify-center font-bold">
                <Calculator className="w-4 h-4" />
              </div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                Phân Bổ Thu Nhập & Chia Quỹ
              </h1>
            </div>
            <p className="text-xs text-slate-500">
              Trừ tiền nhà cố định, tính toán tỷ lệ 5 quỹ và tổng chuyển khoản nhanh
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className="text-[11px] bg-[#FFF8EB] text-[#C94218] px-2.5 py-1 rounded-md font-medium flex items-center gap-1.5 border border-[#FDE2B8] font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-[#E85627] animate-pulse"></span>
              Quy tắc 5 Quỹ
            </span>
          </div>
        </div>

        {/* Input Form Section */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Main Income Input (7 cols) */}
          <div className="lg:col-span-7 space-y-3">
            <div>
              <label htmlFor="income-input" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Tổng thu nhập trong tháng (VNĐ) <span className="text-[#E85627]">*</span>
              </label>
              <div className="relative">
                <input
                  id="income-input"
                  type="text"
                  inputMode="numeric"
                  value={incomeInput}
                  onChange={(e) => {
                    const formatted = formatInputNumber(e.target.value);
                    setIncomeInput(formatted);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCalculate(true);
                  }}
                  placeholder="Nhập số tiền thu nhập..."
                  className="w-full pl-3.5 pr-12 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xl sm:text-2xl font-bold text-slate-900 font-mono-num focus:bg-white focus:border-[#E85627] focus:outline-none transition-all shadow-inner placeholder:text-slate-400 placeholder:text-base placeholder:font-normal"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 font-mono">
                  VNĐ
                </span>
              </div>

              {/* Number to words preview */}
              {rawIncome > 0 && (
                <div className="mt-1.5 text-[11px] font-medium text-[#B83D16] bg-[#FFF3EE] border border-[#FAD4C5] rounded-md px-2.5 py-1 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#E85627]" />
                  <span>Bằng chữ: <strong className="font-semibold">{numberToVietnameseWords(rawIncome)}</strong></span>
                </div>
              )}
            </div>
          </div>

          {/* House Rent Settings Quick Card (5 cols) */}
          <div className="lg:col-span-5 bg-slate-50 rounded-lg p-3.5 border border-slate-200 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                  <ReceiptText className="w-3.5 h-3.5 text-slate-600" />
                  Tiền nhà tháng này
                </div>
                {!isEditingRent ? (
                  <button
                    type="button"
                    onClick={() => setIsEditingRent(true)}
                    className="text-xs text-[#E85627] hover:text-[#D1481C] font-semibold flex items-center gap-1 cursor-pointer"
                    title="Chỉnh sửa số tiền nhà cho tháng này"
                  >
                    <Edit3 className="w-3 h-3" />
                    Sửa
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSaveRentToSettings}
                    className="text-xs bg-[#E85627] text-white px-2 py-0.5 rounded hover:bg-[#D1481C] font-medium flex items-center gap-1 shadow-xs cursor-pointer"
                    title="Lưu làm tiền nhà mặc định"
                  >
                    <Save className="w-3 h-3" />
                    Lưu mặc định
                  </button>
                )}
              </div>

              {isEditingRent ? (
                <div className="space-y-1.5">
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={houseRentInput}
                      onChange={(e) => setHouseRentInput(formatInputNumber(e.target.value))}
                      className="w-full pl-3 pr-8 py-1.5 text-sm font-bold text-slate-900 bg-white border border-[#E85627] rounded-md focus:outline-none focus:ring-1 focus:ring-[#E85627] font-mono-num"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                      ₫
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-tight">
                    * Điều chỉnh cho tháng này hoặc nhấn "Lưu mặc định".
                  </p>
                </div>
              ) : (
                <div className="flex items-baseline justify-between py-0.5">
                  <span className="text-lg font-bold text-slate-900 font-mono-num">
                    {formatCurrencyVND(rawHouseRent)}
                  </span>
                  <span className="text-[11px] bg-slate-200 text-slate-700 px-1.5 py-0.2 rounded font-medium">
                    Cố định
                  </span>
                </div>
              )}

              <div className="mt-2 pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
                <span className="text-slate-500">Phần còn lại chia quỹ:</span>
                <span className="font-bold text-[#E85627] font-mono-num">
                  {rawIncome > rawHouseRent
                    ? formatCurrencyVND(rawIncome - rawHouseRent)
                    : '0 ₫'}
                </span>
              </div>
            </div>

            {/* Note input */}
            <div className="mt-2.5 pt-2 border-t border-slate-200/60">
              <input
                type="text"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder="Ghi chú tháng này (tùy chọn)..."
                className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#E85627] placeholder:text-slate-400"
              />
            </div>
          </div>
        </div>

        {/* Error Notification */}
        {errorMessage && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-3 p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs font-medium flex items-start gap-2"
          >
            <ShieldAlert className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
            <div>{errorMessage}</div>
          </motion.div>
        )}

        {/* Big Action Button */}
        <div className="mt-4 flex flex-col sm:flex-row items-center gap-2">
          <button
            type="button"
            onClick={() => handleCalculate(true)}
            className="w-full sm:w-auto px-6 py-2.5 bg-gradient-to-r from-[#E85627] to-[#F79A2E] hover:from-[#D1481C] hover:to-[#E5881D] active:scale-[0.99] text-white rounded-lg font-bold text-sm shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Calculator className="w-4 h-4" />
            <span>Chia Quỹ Ngay</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setIncomeInput('');
              setCustomNote('');
              setResult(null);
              setErrorMessage(null);
            }}
            className="w-full sm:w-auto px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg font-medium text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Làm mới
          </button>
        </div>
      </div>

      {/* RESULT SECTION */}
      {result && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="space-y-4"
        >
          {/* ========================================================= */}
          {/* 3. HAI KHOẢN TÁCH RIÊNG: HỖ TRỢ BỐ MẸ & TÍCH LŨY DÀI HẠN */}
          {/* ========================================================= */}
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#E85627] shrink-0"></span>
                <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-800">
                  Tách Riêng 2 Khoản: Hỗ Trợ Bố Mẹ (15%) & Tích Lũy Dài Hạn (15%)
                </h3>
              </div>
              <span className="text-[11px] text-slate-500 font-medium">
                Mỗi khoản có số tiền & nút sao chép độc lập, không gộp chung
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* THẺ 1: HỖ TRỢ BỐ MẸ */}
              <div className="bg-slate-900 border border-[#E85627]/30 rounded-xl p-4 sm:p-5 text-white shadow-sm relative overflow-hidden flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3 mb-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-[#E85627]/20 border border-[#E85627]/40 text-[#FF8A65] flex items-center justify-center font-bold shrink-0">
                        <HeartHandshake className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] uppercase font-mono tracking-wider font-semibold text-[#FF8A65]">
                            Khoản Phụng Dưỡng (15%)
                          </span>
                          <span className="text-[9px] bg-[#E85627]/20 text-[#FFB39B] border border-[#E85627]/30 px-1.5 py-0.2 rounded font-bold">
                            {parentsFund?.storageLocation || 'MoMo (Bố mẹ)'}
                          </span>
                        </div>
                        <h2 className="text-base font-bold tracking-tight text-white">
                          Hỗ Trợ Bố Mẹ
                        </h2>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopy((parentsFund?.amount || 0).toString(), 'copy-parents')}
                      className="bg-[#E85627] hover:bg-[#D1481C] text-white active:scale-95 px-3 py-1.5 rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
                    >
                      {copiedKey === 'copy-parents' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-white" />
                          <span>Đã sao chép!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Sao chép tiền Bố Mẹ</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[11px] text-slate-400 font-medium">
                      Số tiền chuyển biếu bố mẹ tháng này:
                    </div>
                    <div className="text-2xl sm:text-3xl font-extrabold font-mono-num tracking-tight text-[#FF8A65]">
                      {formatCurrencyVND(parentsFund?.amount || 0)}
                    </div>
                    <div className="text-xs text-slate-300 font-medium pt-0.5">
                      Bằng chữ: <span className="font-semibold text-slate-100">{numberToVietnameseWords(parentsFund?.amount || 0)}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-3.5 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Chuyển riêng vào Ví MoMo hoặc STK của bố mẹ</span>
                  <span className="text-[#FF8A65] font-mono font-medium">15% thu nhập ròng</span>
                </div>
              </div>

              {/* THẺ 2: TÍCH LŨY DÀI HẠN & DỰ PHÒNG */}
              <div className="bg-slate-900 border border-[#F79A2E]/30 rounded-xl p-4 sm:p-5 text-white shadow-sm relative overflow-hidden flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3 mb-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-[#F79A2E]/20 border border-[#F79A2E]/40 text-[#F79A2E] flex items-center justify-center font-bold shrink-0">
                        <PiggyBank className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] uppercase font-mono tracking-wider font-semibold text-[#F79A2E]">
                            Quỹ Tiết Kiệm (15%)
                          </span>
                          <span className="text-[9px] bg-[#F79A2E]/20 text-[#FFD08A] border border-[#F79A2E]/30 px-1.5 py-0.2 rounded font-bold">
                            {savingsFund?.storageLocation || 'MoMo (Tích lũy)'}
                          </span>
                        </div>
                        <h2 className="text-base font-bold tracking-tight text-white">
                          Tích Lũy Dài Hạn / Dự Phòng
                        </h2>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopy((savingsFund?.amount || 0).toString(), 'copy-savings')}
                      className="bg-[#F79A2E] hover:bg-[#E5881D] text-slate-950 active:scale-95 px-3 py-1.5 rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
                    >
                      {copiedKey === 'copy-savings' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-slate-950" />
                          <span>Đã sao chép!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Sao chép tiền Tích Lũy</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[11px] text-slate-400 font-medium">
                      Số tiền trích gửi tiết kiệm / tích lũy sinh lời:
                    </div>
                    <div className="text-2xl sm:text-3xl font-extrabold font-mono-num tracking-tight text-[#F79A2E]">
                      {formatCurrencyVND(savingsFund?.amount || 0)}
                    </div>
                    <div className="text-xs text-slate-300 font-medium pt-0.5">
                      Bằng chữ: <span className="font-semibold text-slate-100">{numberToVietnameseWords(savingsFund?.amount || 0)}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-3.5 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Trích riêng gửi Túi Thần Tài / Tiết kiệm sinh lời</span>
                  <span className="text-[#F79A2E] font-mono font-medium">15% thu nhập ròng</span>
                </div>
              </div>
            </div>
          </div>

          {/* ========================================================= */}
          {/* 3.5 TỔNG HỢP THEO NƠI LƯU TRỮ (SHB, MOMO, BIDV, ZALOPAY) */}
          {/* ========================================================= */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#E85627]" />
                Tổng Tiền Theo Nơi Lưu Trữ (Ngân Hàng / Ví Cần Chuyển)
              </h3>
              <span className="text-[11px] text-slate-500 font-medium hidden sm:inline">
                Chạm nút chép để dán vào App ngân hàng
              </span>
            </div>

            {(() => {
              // Group amounts by storage location
              const storageMap: Record<string, { total: number; items: string[]; color: string }> = {};

              // House rent
              const rentStorage = result.houseRentStorage || settings.houseRentStorage || 'SHB';
              if (!storageMap[rentStorage]) {
                storageMap[rentStorage] = { total: 0, items: [], color: 'amber' };
              }
              storageMap[rentStorage].total += result.houseRent;
              storageMap[rentStorage].items.push(`Tiền nhà: ${formatCurrencyVND(result.houseRent)}`);

              // Fund items - separate MoMo parents vs savings if not already separated
              result.allocations.forEach((alloc) => {
                let loc = alloc.storageLocation || 'Khác';
                if (alloc.fundId === 'parents' && loc === 'MoMo') {
                  loc = 'MoMo (Bố mẹ)';
                } else if (alloc.fundId === 'savings' && loc === 'MoMo') {
                  loc = 'MoMo (Tích lũy)';
                }
                if (!storageMap[loc]) {
                  storageMap[loc] = { total: 0, items: [], color: 'slate' };
                }
                storageMap[loc].total += alloc.amount;
                storageMap[loc].items.push(`${alloc.name}: ${formatCurrencyVND(alloc.amount)}`);
              });

              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
                  {/* SHB Card */}
                  {storageMap['SHB'] && (
                    <div className="bg-amber-50/60 border border-amber-200/80 rounded-xl p-3.5 flex flex-col justify-between space-y-2.5 shadow-2xs hover:shadow-xs transition-shadow">
                      <div>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 font-bold text-amber-900 text-xs">
                            <Landmark className="w-4 h-4 text-amber-700" />
                            <span>Ngân hàng SHB</span>
                          </div>
                          <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-1.5 py-0.2 rounded border border-amber-300">
                            SHB
                          </span>
                        </div>
                        <div className="mt-1.5">
                          <div className="text-lg font-extrabold font-mono-num text-amber-900">
                            {formatCurrencyVND(storageMap['SHB'].total)}
                          </div>
                          <div className="text-[11px] text-amber-700/90 mt-0.5 space-y-0.5">
                            {storageMap['SHB'].items.map((item, idx) => (
                              <div key={idx} className="truncate">• {item}</div>
                            ))}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(storageMap['SHB'].total.toString(), 'storage-shb')}
                        className="w-full py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer shadow-2xs"
                      >
                        {copiedKey === 'storage-shb' ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Đã chép số tiền SHB</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Sao chép tiền SHB</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {/* MoMo (Bố mẹ) Card */}
                  {storageMap['MoMo (Bố mẹ)'] && (
                    <div className="bg-rose-50/70 border border-rose-200/80 rounded-xl p-3.5 flex flex-col justify-between space-y-2.5 shadow-2xs hover:shadow-xs transition-shadow">
                      <div>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 font-bold text-rose-900 text-xs">
                            <HeartHandshake className="w-4 h-4 text-rose-600" />
                            <span>Ví MoMo (Bố mẹ)</span>
                          </div>
                          <span className="text-[10px] font-bold bg-rose-100 text-rose-800 px-1.5 py-0.2 rounded border border-rose-300">
                            15%
                          </span>
                        </div>
                        <div className="mt-1.5">
                          <div className="text-lg font-extrabold font-mono-num text-rose-900">
                            {formatCurrencyVND(storageMap['MoMo (Bố mẹ)'].total)}
                          </div>
                          <div className="text-[11px] text-rose-700/90 mt-0.5 space-y-0.5">
                            {storageMap['MoMo (Bố mẹ)'].items.map((item, idx) => (
                              <div key={idx} className="truncate">• {item}</div>
                            ))}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(storageMap['MoMo (Bố mẹ)'].total.toString(), 'storage-momo-parents')}
                        className="w-full py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer shadow-2xs"
                      >
                        {copiedKey === 'storage-momo-parents' ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Đã chép tiền Bố mẹ</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Sao chép tiền Bố mẹ</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {/* MoMo (Tích lũy) Card */}
                  {storageMap['MoMo (Tích lũy)'] && (
                    <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-xl p-3.5 flex flex-col justify-between space-y-2.5 shadow-2xs hover:shadow-xs transition-shadow">
                      <div>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 font-bold text-indigo-900 text-xs">
                            <PiggyBank className="w-4 h-4 text-indigo-600" />
                            <span>Ví MoMo (Tích lũy)</span>
                          </div>
                          <span className="text-[10px] font-bold bg-indigo-100 text-indigo-800 px-1.5 py-0.2 rounded border border-indigo-300">
                            15%
                          </span>
                        </div>
                        <div className="mt-1.5">
                          <div className="text-lg font-extrabold font-mono-num text-indigo-900">
                            {formatCurrencyVND(storageMap['MoMo (Tích lũy)'].total)}
                          </div>
                          <div className="text-[11px] text-indigo-700/90 mt-0.5 space-y-0.5">
                            {storageMap['MoMo (Tích lũy)'].items.map((item, idx) => (
                              <div key={idx} className="truncate">• {item}</div>
                            ))}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(storageMap['MoMo (Tích lũy)'].total.toString(), 'storage-momo-savings')}
                        className="w-full py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer shadow-2xs"
                      >
                        {copiedKey === 'storage-momo-savings' ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Đã chép tiền Tích lũy</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Sao chép tiền Tích lũy</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {/* Generic MoMo Card if any */}
                  {storageMap['MoMo'] && (
                    <div className="bg-pink-50/60 border border-pink-200/80 rounded-xl p-3.5 flex flex-col justify-between space-y-2.5 shadow-2xs hover:shadow-xs transition-shadow">
                      <div>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 font-bold text-pink-900 text-xs">
                            <Smartphone className="w-4 h-4 text-pink-700" />
                            <span>Ví MoMo</span>
                          </div>
                          <span className="text-[10px] font-bold bg-pink-100 text-pink-800 px-1.5 py-0.2 rounded border border-pink-300">
                            MoMo
                          </span>
                        </div>
                        <div className="mt-1.5">
                          <div className="text-lg font-extrabold font-mono-num text-pink-900">
                            {formatCurrencyVND(storageMap['MoMo'].total)}
                          </div>
                          <div className="text-[11px] text-pink-700/90 mt-0.5 space-y-0.5">
                            {storageMap['MoMo'].items.map((item, idx) => (
                              <div key={idx} className="truncate">• {item}</div>
                            ))}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(storageMap['MoMo'].total.toString(), 'storage-momo')}
                        className="w-full py-1.5 bg-pink-600 hover:bg-pink-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer shadow-2xs"
                      >
                        {copiedKey === 'storage-momo' ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Đã chép số tiền MoMo</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Sao chép tiền MoMo</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {/* BIDV Card */}
                  {storageMap['BIDV'] && (
                    <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-xl p-3.5 flex flex-col justify-between space-y-2.5 shadow-2xs hover:shadow-xs transition-shadow">
                      <div>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 font-bold text-emerald-900 text-xs">
                            <CreditCard className="w-4 h-4 text-emerald-700" />
                            <span>Ngân hàng BIDV</span>
                          </div>
                          <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded border border-emerald-300">
                            BIDV
                          </span>
                        </div>
                        <div className="mt-1.5">
                          <div className="text-lg font-extrabold font-mono-num text-emerald-900">
                            {formatCurrencyVND(storageMap['BIDV'].total)}
                          </div>
                          <div className="text-[11px] text-emerald-700/90 mt-0.5 space-y-0.5">
                            {storageMap['BIDV'].items.map((item, idx) => (
                              <div key={idx} className="truncate">• {item}</div>
                            ))}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(storageMap['BIDV'].total.toString(), 'storage-bidv')}
                        className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer shadow-2xs"
                      >
                        {copiedKey === 'storage-bidv' ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Đã chép số tiền BIDV</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Sao chép tiền BIDV</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {/* ZaloPay Card */}
                  {storageMap['Zalo Pay'] || storageMap['ZaloPay'] ? (
                    (() => {
                      const zaloKey = storageMap['Zalo Pay'] ? 'Zalo Pay' : 'ZaloPay';
                      const zaloData = storageMap[zaloKey];
                      return (
                        <div className="bg-sky-50/60 border border-sky-200/80 rounded-xl p-3.5 flex flex-col justify-between space-y-2.5 shadow-2xs hover:shadow-xs transition-shadow">
                          <div>
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5 font-bold text-sky-900 text-xs">
                                <Zap className="w-4 h-4 text-sky-700" />
                                <span>Ví ZaloPay</span>
                              </div>
                              <span className="text-[10px] font-bold bg-sky-100 text-sky-800 px-1.5 py-0.2 rounded border border-sky-300">
                                ZaloPay
                              </span>
                            </div>
                            <div className="mt-1.5">
                              <div className="text-lg font-extrabold font-mono-num text-sky-900">
                                {formatCurrencyVND(zaloData.total)}
                              </div>
                              <div className="text-[11px] text-sky-700/90 mt-0.5 space-y-0.5">
                                {zaloData.items.map((item, idx) => (
                                  <div key={idx} className="truncate">• {item}</div>
                                ))}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopy(zaloData.total.toString(), 'storage-zalopay')}
                            className="w-full py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer shadow-2xs"
                          >
                            {copiedKey === 'storage-zalopay' ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Đã chép số tiền ZaloPay</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Sao chép tiền ZaloPay</span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })()
                  ) : null}

                  {/* Other Custom Storage Cards if any */}
                  {Object.entries(storageMap)
                    .filter(([key]) => !['SHB', 'MoMo', 'MoMo (Bố mẹ)', 'MoMo (Tích lũy)', 'BIDV', 'Zalo Pay', 'ZaloPay'].includes(key))
                    .map(([key, data]) => (
                      <div
                        key={key}
                        className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between space-y-2.5 shadow-2xs hover:shadow-xs transition-shadow"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5 font-bold text-slate-900 text-xs">
                              <Building2 className="w-4 h-4 text-slate-600" />
                              <span>{key}</span>
                            </div>
                            <span className="text-[10px] font-bold bg-slate-200 text-slate-800 px-1.5 py-0.2 rounded">
                              {key}
                            </span>
                          </div>
                          <div className="mt-1.5">
                            <div className="text-lg font-extrabold font-mono-num text-slate-900">
                              {formatCurrencyVND(data.total)}
                            </div>
                            <div className="text-[11px] text-slate-600 mt-0.5 space-y-0.5">
                              {data.items.map((item, idx) => (
                                <div key={idx} className="truncate">• {item}</div>
                              ))}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(data.total.toString(), `storage-${key}`)}
                          className="w-full py-1.5 bg-slate-700 hover:bg-slate-800 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer shadow-2xs"
                        >
                          {copiedKey === `storage-${key}` ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Đã sao chép</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Sao chép {key}</span>
                            </>
                          )}
                        </button>
                      </div>
                    ))}
                </div>
              );
            })()}
          </div>

          {/* ========================================================= */}
          {/* 4. BẢNG HIỂN THỊ KẾT QUẢ PHÂN BỔ CHI TIẾT */}
          {/* ========================================================= */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-3.5 sm:p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-50/50">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                  <ReceiptText className="w-4 h-4 text-[#E85627]" />
                  Bảng Phân Bổ Chi Tiết Toàn Bộ Thu Nhập
                </h3>
                <p className="text-[11px] text-slate-500">
                  Ngày tính: {result.formattedDate} • Thu nhập: {formatCurrencyVND(result.totalIncome)}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => exportSingleRecordToExcel(result)}
                  className="px-2.5 py-1.5 bg-[#FFF3EE] hover:bg-[#FFE6DB] text-[#C94218] border border-[#FAD4C5] rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Xuất Excel bảng này
                </button>
              </div>
            </div>

            {/* Visual distribution bar */}
            <div className="px-4 py-2.5 border-b border-slate-100 bg-white">
              <div className="text-[11px] font-semibold text-slate-500 mb-1.5 flex items-center justify-between">
                <span>Tỷ lệ phân chia trực quan:</span>
                <span className="font-mono-num text-[10px] text-slate-400">
                  Tiền nhà ({Math.round((result.houseRent / result.totalIncome) * 100)}%) + 5 Quỹ ({100 - Math.round((result.houseRent / result.totalIncome) * 100)}%)
                </span>
              </div>
              <div className="h-2.5 w-full bg-slate-100 rounded-md overflow-hidden flex gap-0.5 p-0.5">
                {/* House rent block */}
                <div
                  style={{ width: `${(result.houseRent / result.totalIncome) * 100}%` }}
                  className="h-full bg-slate-600 rounded-xs"
                  title={`Tiền nhà: ${formatCurrencyVND(result.houseRent)}`}
                />
                {result.allocations.map((fund) => {
                  const width = (fund.amount / result.totalIncome) * 100;
                  const colorMap: Record<string, string> = {
                    emerald: 'bg-emerald-500',
                    rose: 'bg-rose-500',
                    amber: 'bg-amber-500',
                    indigo: 'bg-indigo-500',
                    purple: 'bg-purple-500',
                  };
                  return (
                    <div
                      key={fund.fundId}
                      style={{ width: `${width}%` }}
                      className={`h-full ${colorMap[fund.colorClass] || 'bg-blue-500'} rounded-xs`}
                      title={`${fund.name}: ${formatCurrencyVND(fund.amount)}`}
                    />
                  );
                })}
              </div>
            </div>

            {/* High Density Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100/90 text-slate-700 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200">
                    <th className="py-2.5 px-3 sm:px-4">Tên Quỹ & Mục Đích</th>
                    <th className="py-2.5 px-3 text-center sm:text-left">Nơi Lưu Trữ</th>
                    <th className="py-2.5 px-2 text-center">Tỷ Lệ</th>
                    <th className="py-2.5 px-3 sm:px-4 text-right">Số Tiền Phân Bổ</th>
                    <th className="py-2.5 px-3 hidden md:table-cell">Ghi Chú & Định Hướng</th>
                    <th className="py-2.5 px-2 text-center">Thao Tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {/* Fixed House Rent Row */}
                  <tr className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-3 sm:px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-md bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                          <FundIcon name="Home" className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <div className="font-bold text-slate-800">
                            Tiền nhà cố định
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Chi trả phòng trọ / căn hộ hàng tháng
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center sm:text-left">
                      {renderStorageBadge(result.houseRentStorage || settings.houseRentStorage || 'SHB')}
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <span className="inline-block px-1.5 py-0.2 bg-slate-100 text-slate-700 rounded text-[10px] font-semibold">
                        Cố định
                      </span>
                    </td>
                    <td className="py-2.5 px-3 sm:px-4 text-right font-bold text-slate-900 font-mono-num text-sm">
                      {formatCurrencyVND(result.houseRent)}
                    </td>
                    <td className="py-2.5 px-3 hidden md:table-cell text-[11px] text-slate-500">
                      Trừ trước khi chia các quỹ %
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleCopy(result.houseRent.toString(), 'rent')}
                        className="p-1 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-100 transition-colors cursor-pointer"
                        title="Sao chép số tiền"
                      >
                        {copiedKey === 'rent' ? (
                          <Check className="w-3.5 h-3.5 text-[#E85627]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </td>
                  </tr>

                  {/* Fund Rows */}
                  {result.allocations.map((item) => {
                    const isCompleted = !!completedFundIds[item.fundId];
                    return (
                      <tr
                        key={item.fundId}
                        className={`hover:bg-slate-50/70 transition-colors ${
                          isCompleted ? 'bg-[#FFF8EB]/60' : ''
                        }`}
                      >
                        <td className="py-2.5 px-3 sm:px-4">
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                                item.fundId === 'laptop'
                                  ? 'bg-[#FFF8EB] text-[#D97706]'
                                  : item.fundId === 'parents'
                                  ? 'bg-[#FFF3EE] text-[#E85627]'
                                  : item.fundId === 'essential'
                                  ? 'bg-amber-100 text-amber-700'
                                  : item.fundId === 'savings'
                                  ? 'bg-orange-100 text-[#C94218]'
                                  : 'bg-purple-100 text-purple-700'
                              }`}
                            >
                              <FundIcon name={item.iconName} className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <div className="font-bold text-slate-800 flex items-center gap-1.5">
                                <span className={isCompleted ? 'line-through text-slate-400' : ''}>
                                  {item.name}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-500 md:hidden">
                                {item.description}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center sm:text-left">
                          {renderStorageBadge(item.storageLocation)}
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <span className="inline-block px-2 py-0.2 bg-slate-100 text-slate-800 rounded font-bold font-mono-num text-[11px]">
                            {item.percentage}%
                          </span>
                        </td>
                        <td className="py-2.5 px-3 sm:px-4 text-right font-bold text-slate-900 font-mono-num text-sm">
                          {formatCurrencyVND(item.amount)}
                        </td>
                        <td className="py-2.5 px-3 hidden md:table-cell text-[11px] text-slate-500">
                          {item.description}
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleCopy(item.amount.toString(), item.fundId)}
                              className="p-1 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-100 transition-colors cursor-pointer"
                              title="Sao chép số tiền"
                            >
                              {copiedKey === item.fundId ? (
                                <Check className="w-3.5 h-3.5 text-[#E85627]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleFundCompleted(item.fundId)}
                              className={`p-1 rounded transition-colors cursor-pointer ${
                                isCompleted
                                  ? 'text-[#E85627] hover:text-[#D1481C]'
                                  : 'text-slate-300 hover:text-slate-500'
                              }`}
                              title={isCompleted ? 'Đã hoàn thành' : 'Đánh dấu đã chuyển'}
                            >
                              {isCompleted ? (
                                <CheckSquare className="w-3.5 h-3.5" />
                              ) : (
                                <Square className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                {/* SUMMARY FOOTER ROW */}
                <tfoot>
                  <tr className="bg-slate-100/95 font-bold border-t-2 border-slate-300 text-slate-900">
                    <td className="py-3 px-3 sm:px-4">
                      <div className="flex items-center gap-2">
                        <span className="text-xs uppercase tracking-tight">TỔNG CỘNG:</span>
                        {isMatch ? (
                          <span className="inline-flex items-center gap-1 text-[10px] bg-[#FFF3EE] text-[#C94218] border border-[#FAD4C5] px-2 py-0.5 rounded font-mono font-bold" title="Thuật toán Largest Remainder bảo đảm chính xác 100% từng đồng, 0 đồng sai lệch">
                            <CheckCircle2 className="w-3 h-3 text-[#E85627]" />
                            Khớp 100% (0đ lệch)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] bg-rose-100 text-rose-800 border border-rose-300 px-2 py-0.2 rounded font-mono">
                            <AlertCircle className="w-3 h-3 text-rose-600" />
                            Lệch
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-center sm:text-left text-[11px] text-slate-500 font-normal hidden sm:table-cell">
                      Tất cả các ví
                    </td>
                    <td className="py-3 px-2 text-center font-mono-num text-[11px]">
                      100%
                    </td>
                    <td className="py-3 px-3 sm:px-4 text-right font-mono-num text-base text-[#E85627]">
                      {formatCurrencyVND(calculatedSum)}
                    </td>
                    <td className="py-3 px-3 hidden md:table-cell text-[10px] text-slate-500 italic">
                      Đã ghi nhận dữ liệu
                    </td>
                    <td className="py-3 px-2 text-center">
                      <button
                        type="button"
                        onClick={onNavigateToHistory}
                        className="text-[11px] text-[#E85627] hover:text-[#D1481C] font-bold underline underline-offset-2 cursor-pointer"
                      >
                        Lịch Sử
                      </button>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
};
