import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Calendar,
  Check,
  Clock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  X,
} from 'lucide-react';

export interface DateTimePickerFieldProps {
  id?: string;
  label?: string;
  required?: boolean;
  mode: 'date' | 'datetime';
  value: string; // 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:mm' or ''
  onChange: (next: string) => void;
  placeholder?: string;
  min?: string; // 'YYYY-MM-DD'
  max?: string; // 'YYYY-MM-DD'
  clearable?: boolean;
  hasError?: boolean;
  popupTitle?: string;
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const QUICK_MINUTES = [0, 15, 30, 45];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getTodayIsoDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

function parseIsoParts(raw: string): {
  year: number;
  month: number; // 0..11
  day: number;
  hour: number;
  minute: number;
} | null {
  if (!raw) return null;
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const hour = match[4] !== undefined ? Number(match[4]) : 0;
    const minute = match[5] !== undefined ? Number(match[5]) : 0;
    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      return {
        year,
        month,
        day,
        hour: Math.min(23, Math.max(0, hour)),
        minute: Math.min(59, Math.max(0, minute)),
      };
    }
  }
  const d = new Date(raw);
  if (isNaN(d.getTime())) return null;
  return {
    year: d.getFullYear(),
    month: d.getMonth(),
    day: d.getDate(),
    hour: d.getHours(),
    minute: d.getMinutes(),
  };
}

export function formatDateDisplayVN(raw: string): string {
  const p = parseIsoParts(raw);
  if (!p) return '';
  return `${pad2(p.day)}/${pad2(p.month + 1)}/${p.year}`;
}

export function formatDateTimeDisplayVN(raw: string): string {
  const p = parseIsoParts(raw);
  if (!p) return '';
  if (raw.includes('T') || raw.includes(':')) {
    return `${pad2(p.hour)}:${pad2(p.minute)} · ${pad2(p.day)}/${pad2(p.month + 1)}/${p.year}`;
  }
  return `${pad2(p.day)}/${pad2(p.month + 1)}/${p.year}`;
}

export const DateTimePickerField: React.FC<DateTimePickerFieldProps> = ({
  id,
  label,
  required = false,
  mode,
  value,
  onChange,
  placeholder,
  min,
  max,
  clearable = false,
  hasError = false,
  popupTitle,
}) => {
  const [open, setOpen] = useState(false);
  const [pickingMonth, setPickingMonth] = useState(false);

  const todayIso = getTodayIsoDate();
  const minIso = min ? min.slice(0, 10) : '';
  const maxIso = max ? max.slice(0, 10) : '';

  const [viewYear, setViewYear] = useState(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => new Date().getMonth());
  const [draftDate, setDraftDate] = useState(todayIso);
  const [draftHour, setDraftHour] = useState('09');
  const [draftMinute, setDraftMinute] = useState('00');

  const isDateDisabled = (iso: string) => {
    if (minIso && iso < minIso) return true;
    if (maxIso && iso > maxIso) return true;
    return false;
  };

  const todayDisabled = isDateDisabled(todayIso);

  const openPicker = () => {
    const parsed = parseIsoParts(value);
    if (parsed) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
      setDraftDate(`${parsed.year}-${pad2(parsed.month + 1)}-${pad2(parsed.day)}`);
      setDraftHour(pad2(parsed.hour));
      setDraftMinute(pad2(parsed.minute));
    } else {
      const now = new Date();
      let initialIso = todayIso;
      if (minIso && initialIso < minIso) initialIso = minIso;
      if (maxIso && initialIso > maxIso) initialIso = maxIso;
      const base = parseIsoParts(initialIso);
      setViewYear(base ? base.year : now.getFullYear());
      setViewMonth(base ? base.month : now.getMonth());
      setDraftDate(initialIso);
      const nextHour = (now.getHours() + 1) % 24;
      setDraftHour(pad2(nextHour));
      setDraftMinute('00');
    }
    setPickingMonth(false);
    setOpen(true);
  };

  // Capture-phase Escape so closing the picker does not close a parent modal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    return { startOffset, daysInMonth };
  }, [viewYear, viewMonth]);

  const parsedHourNum = Math.min(23, Math.max(0, Number.parseInt(draftHour || '0', 10) || 0));
  const parsedMinuteNum = Math.min(59, Math.max(0, Number.parseInt(draftMinute || '0', 10) || 0));

  const stepHour = (delta: number) => {
    const next = (parsedHourNum + delta + 24) % 24;
    setDraftHour(pad2(next));
  };

  const stepMinute = (delta: number) => {
    const next = (parsedMinuteNum + delta + 60) % 60;
    setDraftMinute(pad2(next));
  };

  const handleSelectDay = (iso: string) => {
    if (isDateDisabled(iso)) return;
    setDraftDate(iso);
    if (mode === 'date') {
      onChange(iso);
      setOpen(false);
    }
  };

  const handleJumpToday = () => {
    if (todayDisabled) return;
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setPickingMonth(false);
    setDraftDate(todayIso);
    if (mode === 'date') {
      onChange(todayIso);
      setOpen(false);
    }
  };

  const handleConfirmDateTime = () => {
    const safeDate = draftDate || todayIso;
    const h = pad2(parsedHourNum);
    const m = pad2(parsedMinuteNum);
    onChange(`${safeDate}T${h}:${m}`);
    setOpen(false);
  };

  const handleClear = () => {
    onChange('');
    setOpen(false);
  };

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const displayText =
    mode === 'datetime' ? formatDateTimeDisplayVN(value) : formatDateDisplayVN(value);
  const resolvedPlaceholder =
    placeholder ?? (mode === 'datetime' ? 'Chọn ngày giờ...' : 'Chọn ngày...');
  const resolvedTitle =
    popupTitle ?? (label ? label : mode === 'datetime' ? 'Chọn ngày và giờ' : 'Chọn ngày');

  const popup = (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(false);
          }}
        >
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-4 pb-[max(20px,env(safe-area-inset-bottom))] space-y-3 max-h-[90vh] overflow-y-auto"
          >
            {/* Mobile Drag Handle */}
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />

            {/* Popup Header */}
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2 min-w-0">
                <Calendar className="w-4 h-4 text-brand-primary shrink-0" />
                <h3 className="text-sm font-bold text-slate-900 truncate">{resolvedTitle}</h3>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={todayDisabled}
                  onClick={handleJumpToday}
                  className={`h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                    todayDisabled
                      ? 'text-slate-300 cursor-not-allowed'
                      : 'text-brand-primary bg-brand-soft hover:bg-brand-soft-hover cursor-pointer'
                  }`}
                >
                  Hôm nay
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Đóng"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Month / Year Navigation */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={pickingMonth ? () => setViewYear((y) => y - 1) : goPrevMonth}
                aria-label={pickingMonth ? 'Năm trước' : 'Tháng trước'}
                className="w-9 h-9 rounded-xl border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-700 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setPickingMonth((v) => !v)}
                className="h-9 px-3 rounded-xl hover:bg-slate-100 text-sm font-bold text-slate-900 inline-flex items-center gap-1 transition-colors cursor-pointer font-mono-num"
              >
                <span>{pickingMonth ? `Năm ${viewYear}` : `Tháng ${viewMonth + 1}/${viewYear}`}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-500 transition-transform ${
                    pickingMonth ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={pickingMonth ? () => setViewYear((y) => y + 1) : goNextMonth}
                aria-label={pickingMonth ? 'Năm sau' : 'Tháng sau'}
                className="w-9 h-9 rounded-xl border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-700 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Month Picker Grid or Day Calendar Grid */}
            {pickingMonth ? (
              <div className="grid grid-cols-3 gap-2 py-1">
                {Array.from({ length: 12 }, (_, mIdx) => {
                  const isCurrent = mIdx === viewMonth;
                  return (
                    <button
                      key={mIdx}
                      type="button"
                      onClick={() => {
                        setViewMonth(mIdx);
                        setPickingMonth(false);
                      }}
                      className={`h-11 rounded-xl border text-xs font-bold flex items-center justify-center transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-gradient-to-r from-brand-primary to-brand-secondary border-brand-primary text-white shadow-xs'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Tháng {mIdx + 1}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div>
                <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-slate-400 mb-1.5">
                  {WEEKDAYS.map((w) => (
                    <div key={w} className="py-0.5">
                      {w}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1">
                  {Array.from({ length: calendarCells.startOffset }).map((_, i) => (
                    <div key={`pad-${i}`} className="h-10" />
                  ))}
                  {Array.from({ length: calendarCells.daysInMonth }).map((_, idx) => {
                    const day = idx + 1;
                    const iso = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(day)}`;
                    const disabled = isDateDisabled(iso);
                    const isSelected = iso === (mode === 'date' ? value.slice(0, 10) : draftDate);
                    const isToday = iso === todayIso;

                    return (
                      <button
                        key={iso}
                        type="button"
                        disabled={disabled}
                        onClick={() => handleSelectDay(iso)}
                        className={`h-10 rounded-xl text-xs font-bold font-mono-num tabular-nums flex items-center justify-center transition-colors ${
                          disabled
                            ? 'text-slate-300 cursor-not-allowed'
                            : isSelected
                            ? 'bg-gradient-to-r from-brand-primary to-brand-secondary text-white shadow-xs cursor-pointer'
                            : isToday
                            ? 'bg-brand-soft text-brand-primary border border-brand-border cursor-pointer'
                            : 'text-slate-800 hover:bg-slate-100 active:bg-slate-200 cursor-pointer'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Time Section (datetime mode) */}
            {mode === 'datetime' && (
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-brand-primary" />
                    <span>Giờ</span>
                  </span>
                  <span className="text-xs font-semibold text-slate-500 font-mono-num tabular-nums">
                    {pad2(parsedHourNum)}:{pad2(parsedMinuteNum)} · {formatDateDisplayVN(draftDate)}
                  </span>
                </div>

                <div className="flex items-center justify-center gap-2">
                  {/* Hour Stepper */}
                  <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl p-1 flex-1">
                    <button
                      type="button"
                      onClick={() => stepHour(-1)}
                      aria-label="Giảm giờ"
                      className="w-9 h-9 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer shrink-0"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={2}
                      aria-label="Giờ"
                      value={draftHour}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
                        setDraftHour(digits);
                      }}
                      onBlur={() => setDraftHour(pad2(parsedHourNum))}
                      className="w-full min-w-0 h-9 text-center text-base font-bold text-slate-900 bg-transparent focus:outline-none font-mono-num tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => stepHour(1)}
                      aria-label="Tăng giờ"
                      className="w-9 h-9 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <span className="text-lg font-extrabold text-slate-400 select-none">:</span>

                  {/* Minute Stepper */}
                  <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl p-1 flex-1">
                    <button
                      type="button"
                      onClick={() => stepMinute(-1)}
                      aria-label="Giảm phút"
                      className="w-9 h-9 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer shrink-0"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={2}
                      aria-label="Phút"
                      value={draftMinute}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
                        setDraftMinute(digits);
                      }}
                      onBlur={() => setDraftMinute(pad2(parsedMinuteNum))}
                      className="w-full min-w-0 h-9 text-center text-base font-bold text-slate-900 bg-transparent focus:outline-none font-mono-num tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => stepMinute(1)}
                      aria-label="Tăng phút"
                      className="w-9 h-9 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Quick Minute Selectors */}
                <div className="grid grid-cols-4 gap-1.5">
                  {QUICK_MINUTES.map((m) => {
                    const active = parsedMinuteNum === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setDraftMinute(pad2(m))}
                        className={`h-8 rounded-lg border text-xs font-bold font-mono-num tabular-nums transition-colors cursor-pointer ${
                          active
                            ? 'bg-brand-soft border-brand-primary text-brand-deep'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        :{pad2(m)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Footer Actions */}
            {mode === 'datetime' ? (
              <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-100 shrink-0">
                {clearable && value ? (
                  <button
                    type="button"
                    onClick={handleClear}
                    className="h-11 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <X className="w-4 h-4 shrink-0 text-slate-500" />
                    <span>Xóa</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="h-11 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <X className="w-4 h-4 shrink-0 text-slate-500" />
                    <span>Hủy</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleConfirmDateTime}
                  className="h-11 bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover text-white rounded-xl text-sm font-bold shadow-xs inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                >
                  <Check className="w-4 h-4 shrink-0 stroke-[2.5]" />
                  <span>Xong</span>
                </button>
              </div>
            ) : clearable && value ? (
              <div className="pt-3 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={handleClear}
                  className="w-full h-11 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <X className="w-4 h-4 shrink-0 text-slate-500" />
                  <span>Xóa ngày</span>
                </button>
              </div>
            ) : null}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  return (
    <div className="min-w-0">
      {label && (
        <label htmlFor={id} className="block text-xs font-semibold text-slate-700 mb-1">
          {label} {required && <span className="text-brand-primary">*</span>}
        </label>
      )}
      <button
        id={id}
        type="button"
        onClick={openPicker}
        className={`w-full min-w-0 h-11 px-3.5 rounded-xl border text-sm font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer text-left focus:outline-none ${
          hasError
            ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500'
            : 'border-slate-300 bg-slate-50 hover:bg-white focus:border-brand-primary focus:bg-white'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <Calendar className="w-4 h-4 text-brand-primary shrink-0" />
          <span
            className={`truncate font-mono-num tabular-nums ${
              displayText ? 'text-slate-900' : 'text-slate-400 font-normal'
            }`}
          >
            {displayText || resolvedPlaceholder}
          </span>
        </span>
        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
      </button>

      {typeof document !== 'undefined' ? createPortal(popup, document.body) : null}
    </div>
  );
};
