import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Calculator,
  ArrowRight,
  Copy,
  Check,
  Download,
  AlertCircle,
  CheckCircle2,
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
  HeartHandshake,
  PiggyBank,
  Mic,
  MicOff,
  ReceiptText,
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
import { parseVietnameseSpokenNumber } from '../utils/voiceNumberParser';
import { useVoiceMoneyInput } from '../hooks/useVoiceMoneyInput';
import { AmountSuggestionBar, VoiceMoneyButton } from './MoneyAssistBar';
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

  // Voice input state
  const [isListening, setIsListening] = useState<boolean>(false);
  const [voiceTranscript, setVoiceTranscript] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const rentVoice = useVoiceMoneyInput({
    exampleHint: '2 triệu 500',
    onAmount: (amt) => setHouseRentInput(formatInputNumber(amt)),
  });

  // Clean up speech recognition on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, []);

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

  const handleToggleVoiceInput = () => {
    setVoiceError(null);

    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      setIsListening(false);
      return;
    }

    const SpeechRecognitionAPI =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;

    if (!SpeechRecognitionAPI) {
      setVoiceError(
        'Trình duyệt hiện tại chưa hỗ trợ nhận diện giọng nói. Vui lòng dùng Chrome, Edge hoặc Safari.'
      );
      return;
    }

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.lang = 'vi-VN';
      recognition.interimResults = true;
      recognition.maxAlternatives = 3;
      recognition.continuous = false;

      recognitionRef.current = recognition;
      setVoiceTranscript(null);
      setIsListening(true);

      recognition.onresult = (event: any) => {
        let interimText = '';
        let finalText = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const resultItem = event.results[i];
          const text = resultItem[0]?.transcript || '';
          if (resultItem.isFinal) {
            finalText += text;
          } else {
            interimText += text;
          }
        }

        if (interimText) {
          setVoiceTranscript(interimText.trim());
        }

        if (finalText) {
          const cleanTranscript = finalText.trim();
          setVoiceTranscript(cleanTranscript);

          // Try primary transcript first, then alternatives if needed
          let parsedAmount = parseVietnameseSpokenNumber(cleanTranscript);
          if (!parsedAmount && event.results[0]?.length > 1) {
            for (let altIdx = 1; altIdx < event.results[0].length; altIdx++) {
              const altText = event.results[0][altIdx]?.transcript || '';
              const altParsed = parseVietnameseSpokenNumber(altText);
              if (altParsed) {
                parsedAmount = altParsed;
                setVoiceTranscript(altText.trim());
                break;
              }
            }
          }

          if (parsedAmount && parsedAmount > 0) {
            setIncomeInput(formatInputNumber(parsedAmount));
            setErrorMessage(null);
            setVoiceError(null);
          } else {
            setVoiceError(
              `Chưa nhận diện được số tiền từ "${cleanTranscript}". Hãy thử đọc rõ hơn (ví dụ: "15 triệu" hoặc "15 triệu rưỡi").`
            );
          }
        }
      };

      recognition.onerror = (event: any) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceError('Chưa có quyền truy cập Micro. Vui lòng cho phép quyền Micro trên trình duyệt.');
        } else if (event.error === 'no-speech') {
          setVoiceError('Không nghe thấy giọng nói. Vui lòng bấm Micro và đọc lại số tiền.');
        } else if (event.error !== 'aborted') {
          setVoiceError('Không thể nhận diện giọng nói lúc này. Vui lòng thử lại.');
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceError('Không thể khởi động Micro. Vui lòng kiểm tra thiết bị hoặc quyền trình duyệt.');
    }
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
    <div className="space-y-4 max-w-6xl mx-auto">
      {/* Input Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-3.5 sm:p-6">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3 mb-3.5">
          <div className="w-7 h-7 rounded-lg bg-brand-soft text-brand-primary border border-brand-border flex items-center justify-center font-bold shrink-0">
            <Calculator className="w-4 h-4" />
          </div>
          <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
            Chia Quỹ Thu Nhập
          </h1>
        </div>

        {/* Input Form Section */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4">
          {/* Main Income Input (7 cols) */}
          <div className="lg:col-span-7 space-y-2.5">
            <div>
              <label htmlFor="income-input" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Tổng thu nhập tháng (VNĐ) <span className="text-brand-primary">*</span>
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
                    setVoiceTranscript(null);
                    setVoiceError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCalculate(true);
                  }}
                  placeholder={isListening ? 'Đang nghe...' : 'Nhập số tiền hoặc bấm Micro'}
                  className={`w-full pl-3.5 pr-24 py-2.5 bg-slate-50 border rounded-lg text-xl sm:text-2xl font-bold text-slate-900 font-mono-num focus:bg-white focus:outline-none transition-all shadow-inner placeholder:text-slate-400 placeholder:text-sm sm:placeholder:text-base placeholder:font-normal ${
                    isListening
                      ? 'border-brand-primary ring-2 ring-brand-primary/20 bg-white'
                      : 'border-slate-300 focus:border-brand-primary'
                  }`}
                />
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-400 font-mono select-none">
                    VNĐ
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleVoiceInput}
                    aria-label={isListening ? 'Dừng nhập bằng giọng nói' : 'Nhập số tiền bằng giọng nói'}
                    title={isListening ? 'Bấm để dừng nghe' : 'Nhập bằng giọng nói'}
                    className={`w-9 h-9 rounded-md flex items-center justify-center transition-all cursor-pointer ${
                      isListening
                        ? 'bg-brand-primary text-white shadow-sm animate-pulse'
                        : 'bg-brand-soft hover:bg-brand-soft-hover text-brand-primary border border-brand-border'
                    }`}
                  >
                    {isListening ? (
                      <MicOff className="w-4 h-4" />
                    ) : (
                      <Mic className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Voice Listening / Transcript Feedback */}
              {isListening && (
                <div className="mt-1.5 text-[11px] font-medium text-brand-deep bg-[#FFF8EB] border border-[#FDE2B8] rounded-md px-2.5 py-1 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-brand-primary animate-ping shrink-0" />
                  <span>
                    {voiceTranscript
                      ? `Đang nghe: "${voiceTranscript}"`
                      : 'Đang nghe... (VD: "15 triệu")'}
                  </span>
                </div>
              )}

              {!isListening && voiceTranscript && !voiceError && (
                <div className="mt-1.5 text-[11px] font-medium text-slate-600 bg-slate-100/80 border border-slate-200 rounded-md px-2.5 py-1 flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5 shrink-0 text-brand-primary" />
                  <span className="truncate">
                    Đã nghe: <strong className="text-slate-800">{voiceTranscript}</strong>
                  </span>
                </div>
              )}

              {voiceError && (
                <div className="mt-1.5 text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-2.5 py-1 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-500" />
                  <span>{voiceError}</span>
                </div>
              )}

              {/* Quick scaled amount suggestions (e.g. 4 -> 4.000, 40.000, 400.000, 4.000.000) */}
              <AmountSuggestionBar
                value={incomeInput}
                maxValue={1_000_000_000}
                onSelect={(amt) => {
                  setIncomeInput(formatInputNumber(amt));
                  setVoiceTranscript(null);
                  setVoiceError(null);
                }}
              />

              {/* Number to words preview */}
              {rawIncome > 0 && (
                <div className="mt-1.5 text-[11px] font-medium text-[#B83D16] bg-brand-soft border border-brand-border rounded-md px-2.5 py-1">
                  Bằng chữ: <strong className="font-semibold">{numberToVietnameseWords(rawIncome)}</strong>
                </div>
              )}
            </div>
          </div>

          {/* House Rent Settings Quick Card (5 cols) */}
          <div className="lg:col-span-5 bg-slate-50 rounded-lg p-3 border border-slate-200 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                  <ReceiptText className="w-3.5 h-3.5 text-slate-500" />
                  Tiền nhà
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (isEditingRent) {
                      handleSaveRentToSettings();
                    } else {
                      setIsEditingRent(true);
                    }
                  }}
                  className={`w-[64px] h-7 rounded-md text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer shrink-0 ${
                    isEditingRent
                      ? 'bg-brand-primary hover:bg-brand-primary-hover text-white shadow-xs'
                      : 'bg-brand-soft hover:bg-brand-soft-hover text-brand-primary border border-brand-border'
                  }`}
                >
                  {isEditingRent ? (
                    <>
                      <Save className="w-3 h-3 shrink-0" />
                      <span>Lưu</span>
                    </>
                  ) : (
                    <>
                      <Edit3 className="w-3 h-3 shrink-0" />
                      <span>Sửa</span>
                    </>
                  )}
                </button>
              </div>

              <div className={isEditingRent ? 'space-y-1.5' : 'h-9 flex items-center'}>
                {isEditingRent ? (
                  <>
                    <div className="relative w-full">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={houseRentInput}
                        onChange={(e) => {
                          setHouseRentInput(formatInputNumber(e.target.value));
                          rentVoice.clearFeedback();
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveRentToSettings();
                          }
                        }}
                        className="w-full h-9 pl-3 pr-14 text-sm font-bold text-slate-900 bg-white border border-brand-primary rounded-md focus:outline-none focus:ring-1 focus:ring-brand-primary font-mono-num"
                      />
                      <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-1">
                        <span className="text-[11px] font-semibold text-slate-400">₫</span>
                        <VoiceMoneyButton voice={rentVoice} size="xs" />
                      </div>
                    </div>
                    <AmountSuggestionBar
                      value={houseRentInput}
                      voice={rentVoice}
                      exampleHint="2 triệu 500"
                      onSelect={(amt) => setHouseRentInput(formatInputNumber(amt))}
                    />
                  </>
                ) : (
                  <div className="text-lg font-bold text-slate-900 font-mono-num">
                    {formatCurrencyVND(rawHouseRent)}
                  </div>
                )}
              </div>

              <div className="mt-2 pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
                <span className="text-slate-500">Còn lại chia quỹ:</span>
                <span className="font-bold text-brand-primary font-mono-num">
                  {rawIncome > rawHouseRent
                    ? formatCurrencyVND(rawIncome - rawHouseRent)
                    : '0 ₫'}
                </span>
              </div>
            </div>

            {/* Note input */}
            <div className="mt-2 pt-2 border-t border-slate-200/60">
              <input
                type="text"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder="Ghi chú (tùy chọn)..."
                className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-brand-primary placeholder:text-slate-400"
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
            className="w-full sm:w-auto px-6 py-2.5 bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover active:scale-[0.99] text-white rounded-lg font-bold text-sm shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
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
              setVoiceTranscript(null);
              setVoiceError(null);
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
          {/* 2 KHOẢN TÁCH RIÊNG: HỖ TRỢ BỐ MẸ & TÍCH LŨY DÀI HẠN */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              2 Khoản Tách Riêng (15% / Khoản)
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* THẺ 1: HỖ TRỢ BỐ MẸ */}
              <div className="bg-slate-900 border border-brand-primary/30 rounded-xl p-3.5 sm:p-4 text-white shadow-sm flex flex-col justify-between gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-brand-primary/20 border border-brand-primary/40 text-[#FF8A65] flex items-center justify-center shrink-0">
                      <HeartHandshake className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold tracking-tight text-white truncate">
                        Hỗ Trợ Bố Mẹ
                      </h2>
                      <div className="text-[11px] text-slate-400 truncate">
                        15% · {parentsFund?.storageLocation || 'MoMo (Bố mẹ)'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopy((parentsFund?.amount || 0).toString(), 'copy-parents')}
                    className="bg-brand-primary hover:bg-brand-primary-hover text-white active:scale-95 px-3 py-1.5 rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
                  >
                    {copiedKey === 'copy-parents' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-white" />
                        <span>Đã chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Sao chép</span>
                      </>
                    )}
                  </button>
                </div>

                <div>
                  <div className="text-2xl sm:text-3xl font-extrabold font-mono-num tracking-tight text-[#FF8A65]">
                    {formatCurrencyVND(parentsFund?.amount || 0)}
                  </div>
                  <div className="text-[11px] text-slate-300 truncate mt-0.5">
                    {numberToVietnameseWords(parentsFund?.amount || 0)}
                  </div>
                </div>
              </div>

              {/* THẺ 2: TÍCH LŨY DÀI HẠN & DỰ PHÒNG */}
              <div className="bg-slate-900 border border-brand-secondary/30 rounded-xl p-3.5 sm:p-4 text-white shadow-sm flex flex-col justify-between gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-brand-secondary/20 border border-brand-secondary/40 text-brand-secondary flex items-center justify-center shrink-0">
                      <PiggyBank className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold tracking-tight text-white truncate">
                        Tích Lũy Dài Hạn
                      </h2>
                      <div className="text-[11px] text-slate-400 truncate">
                        15% · {savingsFund?.storageLocation || 'MoMo (Tích lũy)'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopy((savingsFund?.amount || 0).toString(), 'copy-savings')}
                    className="bg-brand-secondary hover:bg-brand-secondary-hover text-slate-950 active:scale-95 px-3 py-1.5 rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
                  >
                    {copiedKey === 'copy-savings' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-slate-950" />
                        <span>Đã chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Sao chép</span>
                      </>
                    )}
                  </button>
                </div>

                <div>
                  <div className="text-2xl sm:text-3xl font-extrabold font-mono-num tracking-tight text-brand-secondary">
                    {formatCurrencyVND(savingsFund?.amount || 0)}
                  </div>
                  <div className="text-[11px] text-slate-300 truncate mt-0.5">
                    {numberToVietnameseWords(savingsFund?.amount || 0)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* TỔNG HỢP THEO NƠI LƯU TRỮ */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-brand-primary" />
              Theo Nơi Lưu Trữ
            </h3>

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
                <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2.5 sm:gap-3">
                  {/* SHB Card */}
                  {storageMap['SHB'] && (
                    <div className="bg-amber-50/60 border border-amber-200/80 rounded-xl p-3 flex flex-col justify-between space-y-2 shadow-2xs">
                      <div>
                        <div className="flex items-center gap-1.5 font-bold text-amber-900 text-xs">
                          <Landmark className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                          <span className="truncate">SHB</span>
                        </div>
                        <div className="mt-1">
                          <div className="text-base sm:text-lg font-extrabold font-mono-num text-amber-900">
                            {formatCurrencyVND(storageMap['SHB'].total)}
                          </div>
                          <div className="text-[10px] text-amber-700/90 mt-0.5 space-y-0.5">
                            {storageMap['SHB'].items.map((item, idx) => (
                              <div key={idx} className="truncate">{item}</div>
                            ))}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(storageMap['SHB'].total.toString(), 'storage-shb')}
                        className="w-full py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer"
                      >
                        {copiedKey === 'storage-shb' ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Sao chép</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {/* MoMo (Bố mẹ) Card */}
                  {storageMap['MoMo (Bố mẹ)'] && (
                    <div className="bg-rose-50/70 border border-rose-200/80 rounded-xl p-3 flex flex-col justify-between space-y-2 shadow-2xs">
                      <div>
                        <div className="flex items-center gap-1.5 font-bold text-rose-900 text-xs">
                          <HeartHandshake className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                          <span className="truncate">MoMo (Bố mẹ)</span>
                        </div>
                        <div className="mt-1">
                          <div className="text-base sm:text-lg font-extrabold font-mono-num text-rose-900">
                            {formatCurrencyVND(storageMap['MoMo (Bố mẹ)'].total)}
                          </div>
                          <div className="text-[10px] text-rose-700/90 mt-0.5 space-y-0.5">
                            {storageMap['MoMo (Bố mẹ)'].items.map((item, idx) => (
                              <div key={idx} className="truncate">{item}</div>
                            ))}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(storageMap['MoMo (Bố mẹ)'].total.toString(), 'storage-momo-parents')}
                        className="w-full py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer"
                      >
                        {copiedKey === 'storage-momo-parents' ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Sao chép</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {/* MoMo (Tích lũy) Card */}
                  {storageMap['MoMo (Tích lũy)'] && (
                    <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-xl p-3 flex flex-col justify-between space-y-2 shadow-2xs">
                      <div>
                        <div className="flex items-center gap-1.5 font-bold text-indigo-900 text-xs">
                          <PiggyBank className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          <span className="truncate">MoMo (Tích lũy)</span>
                        </div>
                        <div className="mt-1">
                          <div className="text-base sm:text-lg font-extrabold font-mono-num text-indigo-900">
                            {formatCurrencyVND(storageMap['MoMo (Tích lũy)'].total)}
                          </div>
                          <div className="text-[10px] text-indigo-700/90 mt-0.5 space-y-0.5">
                            {storageMap['MoMo (Tích lũy)'].items.map((item, idx) => (
                              <div key={idx} className="truncate">{item}</div>
                            ))}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(storageMap['MoMo (Tích lũy)'].total.toString(), 'storage-momo-savings')}
                        className="w-full py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer"
                      >
                        {copiedKey === 'storage-momo-savings' ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Sao chép</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {/* Generic MoMo Card if any */}
                  {storageMap['MoMo'] && (
                    <div className="bg-pink-50/60 border border-pink-200/80 rounded-xl p-3 flex flex-col justify-between space-y-2 shadow-2xs">
                      <div>
                        <div className="flex items-center gap-1.5 font-bold text-pink-900 text-xs">
                          <Smartphone className="w-3.5 h-3.5 text-pink-700 shrink-0" />
                          <span className="truncate">MoMo</span>
                        </div>
                        <div className="mt-1">
                          <div className="text-base sm:text-lg font-extrabold font-mono-num text-pink-900">
                            {formatCurrencyVND(storageMap['MoMo'].total)}
                          </div>
                          <div className="text-[10px] text-pink-700/90 mt-0.5 space-y-0.5">
                            {storageMap['MoMo'].items.map((item, idx) => (
                              <div key={idx} className="truncate">{item}</div>
                            ))}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(storageMap['MoMo'].total.toString(), 'storage-momo')}
                        className="w-full py-1.5 bg-pink-600 hover:bg-pink-700 text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer"
                      >
                        {copiedKey === 'storage-momo' ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Sao chép</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {/* BIDV Card */}
                  {storageMap['BIDV'] && (
                    <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-xl p-3 flex flex-col justify-between space-y-2 shadow-2xs">
                      <div>
                        <div className="flex items-center gap-1.5 font-bold text-emerald-900 text-xs">
                          <CreditCard className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span className="truncate">BIDV</span>
                        </div>
                        <div className="mt-1">
                          <div className="text-base sm:text-lg font-extrabold font-mono-num text-emerald-900">
                            {formatCurrencyVND(storageMap['BIDV'].total)}
                          </div>
                          <div className="text-[10px] text-emerald-700/90 mt-0.5 space-y-0.5">
                            {storageMap['BIDV'].items.map((item, idx) => (
                              <div key={idx} className="truncate">{item}</div>
                            ))}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(storageMap['BIDV'].total.toString(), 'storage-bidv')}
                        className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer"
                      >
                        {copiedKey === 'storage-bidv' ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Sao chép</span>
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
                        <div className="bg-sky-50/60 border border-sky-200/80 rounded-xl p-3 flex flex-col justify-between space-y-2 shadow-2xs">
                          <div>
                            <div className="flex items-center gap-1.5 font-bold text-sky-900 text-xs">
                              <Zap className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                              <span className="truncate">ZaloPay</span>
                            </div>
                            <div className="mt-1">
                              <div className="text-base sm:text-lg font-extrabold font-mono-num text-sky-900">
                                {formatCurrencyVND(zaloData.total)}
                              </div>
                              <div className="text-[10px] text-sky-700/90 mt-0.5 space-y-0.5">
                                {zaloData.items.map((item, idx) => (
                                  <div key={idx} className="truncate">{item}</div>
                                ))}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopy(zaloData.total.toString(), 'storage-zalopay')}
                            className="w-full py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer"
                          >
                            {copiedKey === 'storage-zalopay' ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>Đã chép</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Sao chép</span>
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
                        className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col justify-between space-y-2 shadow-2xs"
                      >
                        <div>
                          <div className="flex items-center gap-1.5 font-bold text-slate-900 text-xs">
                            <Building2 className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                            <span className="truncate">{key}</span>
                          </div>
                          <div className="mt-1">
                            <div className="text-base sm:text-lg font-extrabold font-mono-num text-slate-900">
                              {formatCurrencyVND(data.total)}
                            </div>
                            <div className="text-[10px] text-slate-600 mt-0.5 space-y-0.5">
                              {data.items.map((item, idx) => (
                                <div key={idx} className="truncate">{item}</div>
                              ))}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(data.total.toString(), `storage-${key}`)}
                          className="w-full py-1.5 bg-slate-700 hover:bg-slate-800 text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer"
                        >
                          {copiedKey === `storage-${key}` ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Đã chép</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Sao chép</span>
                            </>
                          )}
                        </button>
                      </div>
                    ))}
                </div>
              );
            })()}
          </div>

          {/* BẢNG HIỂN THỊ KẾT QUẢ PHÂN BỔ CHI TIẾT */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-3 sm:p-4 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/50">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <ReceiptText className="w-4 h-4 text-brand-primary shrink-0" />
                  <span className="truncate">Chi Tiết Phân Bổ</span>
                </h3>
                <p className="text-[11px] text-slate-500 truncate">
                  {result.formattedDate} · {formatCurrencyVND(result.totalIncome)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => exportSingleRecordToExcel(result)}
                className="px-2.5 py-1.5 bg-brand-soft hover:bg-brand-soft-hover text-brand-deep border border-brand-border rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Xuất Excel</span>
              </button>
            </div>

            {/* Visual distribution bar */}
            <div className="px-3 sm:px-4 py-2 border-b border-slate-100 bg-white">
              <div className="text-[10px] font-mono text-slate-500 mb-1 flex items-center justify-end">
                Nhà {Math.round((result.houseRent / result.totalIncome) * 100)}% · {result.allocations.length} Quỹ {100 - Math.round((result.houseRent / result.totalIncome) * 100)}%
              </div>
              <div className="h-2 w-full bg-slate-100 rounded-md overflow-hidden flex gap-0.5 p-0.5">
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
                    sky: 'bg-sky-500',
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
                  <tr className="bg-slate-100/90 text-slate-700 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider border-b border-slate-200">
                    <th className="py-2 px-3 sm:px-4">Quỹ</th>
                    <th className="py-2 px-2 sm:px-3">Nơi lưu</th>
                    <th className="py-2 px-1.5 text-center">%</th>
                    <th className="py-2 px-2.5 sm:px-4 text-right">Số tiền</th>
                    <th className="py-2 px-2 text-center">Chép</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {/* Fixed House Rent Row */}
                  <tr className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-3 sm:px-4">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-md bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                          <FundIcon name="Home" className="w-3.5 h-3.5" />
                        </div>
                        <span className="font-bold text-slate-800">Tiền nhà</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 sm:px-3">
                      {renderStorageBadge(result.houseRentStorage || settings.houseRentStorage || 'SHB')}
                    </td>
                    <td className="py-2.5 px-1.5 text-center text-slate-500 text-[11px]">
                      —
                    </td>
                    <td className="py-2.5 px-2.5 sm:px-4 text-right font-bold text-slate-900 font-mono-num text-xs sm:text-sm whitespace-nowrap">
                      {formatCurrencyVND(result.houseRent)}
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleCopy(result.houseRent.toString(), 'rent')}
                        className="p-1 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-100 transition-colors cursor-pointer"
                        title="Sao chép số tiền"
                      >
                        {copiedKey === 'rent' ? (
                          <Check className="w-3.5 h-3.5 text-brand-primary" />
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
                          <div className="flex items-center gap-2">
                            <div
                              className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${
                                item.fundId === 'laptop'
                                  ? 'bg-[#FFF8EB] text-[#D97706]'
                                  : item.fundId === 'parents'
                                  ? 'bg-brand-soft text-brand-primary'
                                  : item.fundId === 'essential'
                                  ? 'bg-amber-100 text-amber-700'
                                  : item.fundId === 'savings'
                                  ? 'bg-orange-100 text-brand-deep'
                                  : item.fundId === 'incidentals'
                                  ? 'bg-sky-100 text-sky-700'
                                  : 'bg-purple-100 text-purple-700'
                              }`}
                            >
                              <FundIcon name={item.iconName} className="w-3.5 h-3.5" />
                            </div>
                            <span className={`font-bold text-slate-800 ${isCompleted ? 'line-through text-slate-400' : ''}`}>
                              {item.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 sm:px-3">
                          {renderStorageBadge(item.storageLocation)}
                        </td>
                        <td className="py-2.5 px-1.5 text-center font-bold font-mono-num text-[11px] text-slate-700">
                          {item.percentage}%
                        </td>
                        <td className="py-2.5 px-2.5 sm:px-4 text-right font-bold text-slate-900 font-mono-num text-xs sm:text-sm whitespace-nowrap">
                          {formatCurrencyVND(item.amount)}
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
                                <Check className="w-3.5 h-3.5 text-brand-primary" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleFundCompleted(item.fundId)}
                              className={`p-1 rounded transition-colors cursor-pointer ${
                                isCompleted
                                  ? 'text-brand-primary hover:text-brand-primary-hover'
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
                  <tr className="bg-slate-100/95 font-bold border-t border-slate-300 text-slate-900">
                    <td className="py-2.5 px-3 sm:px-4" colSpan={2}>
                      <div className="flex items-center gap-2">
                        <span className="text-xs uppercase tracking-tight">Tổng cộng</span>
                        {isMatch ? (
                          <span className="inline-flex items-center gap-1 text-[10px] text-brand-deep font-mono font-bold">
                            <CheckCircle2 className="w-3 h-3 text-brand-primary" />
                            Khớp 100%
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] text-rose-700 font-mono">
                            <AlertCircle className="w-3 h-3 text-rose-600" />
                            Lệch
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-1.5 text-center font-mono-num text-[11px]">
                      100%
                    </td>
                    <td className="py-2.5 px-2.5 sm:px-4 text-right font-mono-num text-sm sm:text-base text-brand-primary whitespace-nowrap">
                      {formatCurrencyVND(calculatedSum)}
                    </td>
                    <td className="py-2.5 px-2" />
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
