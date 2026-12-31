import React, { useState } from 'react';
import { ChevronLeft, Plus, Edit3, Trash2, RotateCcw, CalendarClock, Check, X } from 'lucide-react';
import { MonthlyPresetItem, ReminderCalendarType } from '../types/hub';
import {
  clampMonthDay,
  loadMonthlyPresets,
  normalizeTimeHHMM,
  resetMonthlyPresets,
  saveMonthlyPresets,
} from '../utils/monthlyReminders';
import {
  formatExactCurrencyVND,
  formatInputNumber,
  parseFormattedNumber,
} from '../utils/formatters';
import { useVoiceMoneyInput } from '../hooks/useVoiceMoneyInput';
import { AmountSuggestionBar, VoiceMoneyButton } from './MoneyAssistBar';

interface MonthlyPresetsSettingsProps {
  onBack: () => void;
}

export const MonthlyPresetsSettings: React.FC<MonthlyPresetsSettingsProps> = ({ onBack }) => {
  const [presets, setPresets] = useState<MonthlyPresetItem[]>(() => loadMonthlyPresets());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [title, setTitle] = useState('');
  const [calendarType, setCalendarType] = useState<ReminderCalendarType>('solar');
  const [dayInput, setDayInput] = useState('5');
  const [timeInput, setTimeInput] = useState('09:00');
  const [amountInput, setAmountInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const amountVoice = useVoiceMoneyInput({
    exampleHint: '2 triệu 500',
    onAmount: (amt) => setAmountInput(formatInputNumber(amt)),
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((curr) => (curr === msg ? null : curr));
    }, 2800);
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setCalendarType('solar');
    setDayInput('5');
    setTimeInput('09:00');
    setAmountInput('');
    setNoteInput('');
    setFormError(null);
    setShowForm(false);
  };

  const openCreate = () => {
    setEditingId(null);
    setTitle('');
    setCalendarType('solar');
    setDayInput('5');
    setTimeInput('09:00');
    setAmountInput('');
    setNoteInput('');
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (preset: MonthlyPresetItem) => {
    setEditingId(preset.id);
    setTitle(preset.title);
    setCalendarType(preset.calendarType === 'lunar' ? 'lunar' : 'solar');
    setDayInput(String(preset.monthDay));
    setTimeInput(preset.remindAt);
    setAmountInput(preset.defaultAmount ? formatInputNumber(String(preset.defaultAmount)) : '');
    setNoteInput(preset.note || '');
    setFormError(null);
    setShowForm(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError('Vui lòng nhập tên mẫu nhắc nhở.');
      return;
    }
    const maxDay = calendarType === 'lunar' ? 30 : 31;
    const dayNum = parseInt(dayInput, 10);
    if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > maxDay) {
      setFormError(
        calendarType === 'lunar'
          ? 'Ngày âm lịch phải từ 1 đến 30.'
          : 'Ngày trong tháng phải từ 1 đến 31.'
      );
      return;
    }
    const safeTime = normalizeTimeHHMM(timeInput, '09:00');
    const parsedAmt = parseFormattedNumber(amountInput);
    const defaultAmount = parsedAmt > 0 ? Math.round(parsedAmt) : undefined;
    const trimmedNote = noteInput.trim().slice(0, 300);

    const nextItem: MonthlyPresetItem = {
      id: editingId || `preset_${Date.now()}`,
      title: trimmedTitle.slice(0, 120),
      monthDay: clampMonthDay(dayNum, 5, calendarType),
      ...(calendarType === 'lunar' ? { calendarType: 'lunar' as const } : {}),
      remindAt: safeTime,
      ...(defaultAmount ? { defaultAmount } : {}),
      ...(trimmedNote ? { note: trimmedNote } : {}),
    };

    const nextList = editingId
      ? presets.map((p) => (p.id === editingId ? nextItem : p))
      : [...presets, nextItem];

    const saved = saveMonthlyPresets(nextList);
    setPresets(saved);
    showNotice(editingId ? 'Đã cập nhật mẫu nhắc nhở.' : 'Đã thêm mẫu nhắc nhở mới.');
    resetForm();
  };

  const handleDelete = (id: string) => {
    const saved = saveMonthlyPresets(presets.filter((p) => p.id !== id));
    setPresets(saved);
    if (editingId === id) resetForm();
    showNotice('Đã xóa mẫu nhắc nhở.');
  };

  const handleResetDefaults = () => {
    const defaults = resetMonthlyPresets();
    setPresets(defaults);
    resetForm();
    showNotice('Đã khôi phục 3 mẫu mặc định.');
  };

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-800 hover:text-brand-primary transition-colors cursor-pointer py-1"
        >
          <ChevronLeft className="w-5 h-5" />
          <span>Mẫu nhắc nhở hàng tháng</span>
        </button>

        <button
          type="button"
          onClick={handleResetDefaults}
          className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Mặc định gốc</span>
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-slate-500 leading-relaxed">
            Các mẫu này hiển thị ở mục <strong>Gợi ý tạo nhanh</strong> khi tạo nhắc nhở hàng tháng.
          </p>
          {!showForm && (
            <button
              type="button"
              onClick={openCreate}
              className="h-9 px-3 rounded-xl bg-gradient-to-r from-brand-primary to-brand-secondary text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm mẫu</span>
            </button>
          )}
        </div>

        {feedback && (
          <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {showForm && (
          <form
            onSubmit={handleSave}
            noValidate
            className="rounded-xl border border-brand-border bg-[#FFF8F5] p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-brand-deep">
                {editingId ? 'Sửa mẫu nhắc nhở' : 'Thêm mẫu nhắc nhở mới'}
              </span>
              <button
                type="button"
                onClick={resetForm}
                aria-label="Đóng biểu mẫu"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Tên khoản nhắc <span className="text-brand-primary">*</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="VD: Tiền điện, tiền internet..."
                className="w-full h-10 px-3 text-sm font-semibold bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-700">Loại lịch</span>
              <div className="grid grid-cols-2 bg-white border border-slate-200 rounded-xl p-0.5 shrink-0">
                {(
                  [
                    { value: 'solar', label: 'Dương lịch' },
                    { value: 'lunar', label: 'Âm lịch' },
                  ] as const
                ).map((opt) => {
                  const active = calendarType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setCalendarType(opt.value);
                        setFormError(null);
                      }}
                      className={`px-3 h-7 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                        active
                          ? 'bg-brand-primary text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {calendarType === 'lunar'
                    ? 'Ngày âm lịch (1–30)'
                    : 'Ngày trong tháng (1–31)'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={dayInput}
                  onChange={(e) => {
                    setDayInput(e.target.value.replace(/\D/g, '').slice(0, 2));
                    if (formError) setFormError(null);
                  }}
                  placeholder={calendarType === 'lunar' ? '15' : '5'}
                  className="w-full h-10 px-3 text-sm font-bold font-mono-num bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Giờ nhắc mặc định
                </label>
                <input
                  type="time"
                  value={timeInput}
                  onChange={(e) => setTimeInput(e.target.value || '09:00')}
                  className="w-full h-10 px-3 text-sm font-bold font-mono-num bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Số tiền gợi ý (tuỳ chọn)
                </label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={amountInput}
                    onChange={(e) => {
                      setAmountInput(formatInputNumber(e.target.value));
                      amountVoice.clearFeedback();
                    }}
                    placeholder="VD: 2.500.000"
                    className="w-full h-10 pl-3 pr-10 text-sm font-semibold font-mono-num bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary"
                  />
                  <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
                    <VoiceMoneyButton voice={amountVoice} size="xs" />
                  </div>
                </div>
                <AmountSuggestionBar
                  value={amountInput}
                  voice={amountVoice}
                  exampleHint="2 triệu 500"
                  onSelect={(amt) => setAmountInput(formatInputNumber(amt))}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Ghi chú mặc định (tuỳ chọn)
                </label>
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="VD: Chuyển khoản chủ nhà..."
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary"
                />
              </div>
            </div>

            {formError && (
              <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                {formError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={resetForm}
                className="h-9 px-3 rounded-xl bg-white border border-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold cursor-pointer"
              >
                {editingId ? 'Lưu mẫu' : 'Thêm mẫu'}
              </button>
            </div>
          </form>
        )}

        {presets.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Chưa có mẫu nào. Bấm <strong>Thêm mẫu</strong> hoặc <strong>Mặc định gốc</strong>.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 overflow-hidden">
            {presets.map((preset) => (
              <div
                key={preset.id}
                className="px-3 py-2.5 bg-white flex items-start justify-between gap-2"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-brand-soft text-brand-primary flex items-center justify-center shrink-0 mt-0.5">
                    <CalendarClock className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 break-words">
                      {preset.title}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                      Ngày {preset.monthDay}
                      {preset.calendarType === 'lunar' ? ' ÂL' : ' DL'} · {preset.remindAt}
                      {preset.defaultAmount
                        ? ` · ${formatExactCurrencyVND(preset.defaultAmount)}`
                        : ''}
                    </div>
                    {preset.note && (
                      <div className="text-[11px] text-slate-400 mt-0.5 break-words">
                        {preset.note}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(preset)}
                    aria-label="Sửa mẫu"
                    className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(preset.id)}
                    aria-label="Xóa mẫu"
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
