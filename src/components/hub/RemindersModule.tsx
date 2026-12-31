import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  BellRing,
  Plus,
  Trash2,
  Edit3,
  CalendarPlus,
  CheckCircle2,
  BellOff,
  Send,
  AlertTriangle,
  Globe,
  RotateCw,
  RotateCcw,
  Check,
  Loader2,
  Smartphone,
  CalendarDays,
  History,
  Settings2,
  X,
} from 'lucide-react';
import {
  MonthlyPresetItem,
  ReminderCalendarType,
  ReminderItem,
  ReminderRepeat,
} from '../../types/hub';
import {
  formatExactCurrencyVND,
  formatInputNumber,
  parseFormattedNumber,
} from '../../utils/formatters';
import { useVoiceMoneyInput } from '../../hooks/useVoiceMoneyInput';
import { AmountSuggestionBar, VoiceMoneyButton } from '../MoneyAssistBar';
import {
  MonthlyCompletionsMap,
  clampMonthDay,
  formatMonthKeyLabel,
  getEffectiveDayInMonth,
  getMonthlyHistoryForReminder,
  loadMonthlyCompletions,
  loadMonthlyPresets,
  recordMonthlyCompletion,
  removeMonthlyCompletion,
} from '../../utils/monthlyReminders';
import { getLunarMonthlyOccurrenceDates, solarToLunar } from '../../utils/lunarCalendar';
import {
  MAX_REPEAT_AFTER_MINUTES,
  WEEKDAY_OPTIONS,
  clearReminderFiredSlots,
  closeReminderNotifications,
  downloadReminderIcs,
  getActiveSessionOccKey,
  getDefaultTimezone,
  getDismissedTodayOccKey,
  getMonthlyReminderStatus,
  getNextPushInfo,
  getNextPushLabel,
  getReminderSortTimestamp,
  getTimezoneOptions,
  getTimezoneShortOffset,
  getZonedParts,
  makeDismissedKey,
  normalizeReminderSchedule,
  requestDeviceNotificationPermission,
  sendLockScreenNotification,
  to12Hour,
  to24HourString,
} from '../../utils/reminders';
import {
  PushStatusSnapshot,
  disableBackgroundPush,
  enableBackgroundPush,
  getPushStatusSnapshot,
  markReminderResetDone,
  refreshPushStatus,
  sendTestBackgroundPush,
  subscribePushStatus,
  syncRemindersToPushServer,
} from '../../utils/pushClient';

interface RemindersModuleProps {
  reminders: ReminderItem[];
  onUpdateReminders: (reminders: ReminderItem[]) => void;
  focusReminder?: { id: string; nonce: number } | null;
  onOpenMonthlyPresetSettings?: () => void;
}

const MAX_LEAD_MINUTES = 720;

function sanitizeDigits(raw: string, maxLen: number): string {
  return raw.replace(/\D/g, '').slice(0, maxLen);
}

function getDefaultTimeForTz(tz: string): {
  hourStr: string;
  minuteStr: string;
  period: 'AM' | 'PM';
  weekday: number;
} {
  const nowParts = getZonedParts(Date.now(), tz);
  const nextHourParts = getZonedParts(Date.now() + 60 * 60_000, tz);
  const t12 = to12Hour(nextHourParts.hour, nextHourParts.minute);
  return {
    hourStr: String(t12.hour12).padStart(2, '0'),
    minuteStr: String(t12.minute).padStart(2, '0'),
    period: t12.period,
    weekday: nowParts.weekday,
  };
}

export const RemindersModule: React.FC<RemindersModuleProps> = ({
  reminders,
  onUpdateReminders,
  focusReminder,
  onOpenMonthlyPresetSettings,
}) => {
  const deviceTimezone = useMemo(() => getDefaultTimezone(), []);
  const initialDefaults = useMemo(() => getDefaultTimeForTz(deviceTimezone), [deviceTimezone]);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [repeatMode, setRepeatMode] = useState<ReminderRepeat>('weekly');
  const [calendarType, setCalendarType] = useState<ReminderCalendarType>('solar');
  const [monthDayInput, setMonthDayInput] = useState(() =>
    String(getZonedParts(Date.now(), deviceTimezone).day)
  );
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [hourInput, setHourInput] = useState(initialDefaults.hourStr);
  const [minuteInput, setMinuteInput] = useState(initialDefaults.minuteStr);
  const [period, setPeriod] = useState<'AM' | 'PM'>(initialDefaults.period);
  const [timezone, setTimezone] = useState(deviceTimezone);
  const [leadInput, setLeadInput] = useState('0');
  const [repeatAfterInput, setRepeatAfterInput] = useState('0');
  const [weekdays, setWeekdays] = useState<number[]>([initialDefaults.weekday]);

  // Configurable monthly presets & local monthly completion history (amount + note)
  const [monthlyPresets, setMonthlyPresets] = useState<MonthlyPresetItem[]>(() =>
    loadMonthlyPresets()
  );
  const [monthlyCompletions, setMonthlyCompletions] = useState<MonthlyCompletionsMap>(() =>
    loadMonthlyCompletions()
  );
  const [completionModal, setCompletionModal] = useState<{
    reminder: ReminderItem;
    monthKey: string;
    occKey: string;
  } | null>(null);
  const [completionAmountInput, setCompletionAmountInput] = useState('');
  const [completionNoteInput, setCompletionNoteInput] = useState('');
  const completionVoice = useVoiceMoneyInput({
    exampleHint: '2 triệu 500',
    onAmount: (amt) => setCompletionAmountInput(formatInputNumber(amt)),
  });
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({});
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const [permStatus, setPermStatus] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );
  const [pushSnapshot, setPushSnapshot] = useState<PushStatusSnapshot>(() =>
    getPushStatusSnapshot()
  );
  const [pushBusy, setPushBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onPresetsUpdated = () => setMonthlyPresets(loadMonthlyPresets());
    window.addEventListener('qltc:monthly_presets_updated', onPresetsUpdated);
    return () => window.removeEventListener('qltc:monthly_presets_updated', onPresetsUpdated);
  }, []);

  useEffect(() => {
    if (!focusReminder?.id) return;
    setHighlightedId(focusReminder.id);
    let cancelled = false;
    let attempts = 0;
    let scrollTimer: number | null = null;
    let clearTimer: number | null = null;

    const tryScroll = () => {
      if (cancelled) return;
      const el = cardRefs.current[focusReminder.id];
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        clearTimer = window.setTimeout(() => {
          if (!cancelled) {
            setHighlightedId((curr) => (curr === focusReminder.id ? null : curr));
          }
        }, 5000);
        return;
      }
      attempts += 1;
      if (attempts < 25) {
        scrollTimer = window.setTimeout(tryScroll, 200);
      } else {
        clearTimer = window.setTimeout(() => {
          if (!cancelled) {
            setHighlightedId((curr) => (curr === focusReminder.id ? null : curr));
          }
        }, 3000);
      }
    };

    scrollTimer = window.setTimeout(tryScroll, 120);
    return () => {
      cancelled = true;
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      if (clearTimer !== null) window.clearTimeout(clearTimer);
    };
  }, [focusReminder]);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const unsub = subscribePushStatus(setPushSnapshot);
    void refreshPushStatus();

    const onWake = () => {
      if (document.visibilityState === 'visible') {
        if (typeof window !== 'undefined' && 'Notification' in window) {
          setPermStatus(Notification.permission);
        }
        void refreshPushStatus();
      }
    };
    document.addEventListener('visibilitychange', onWake);

    return () => {
      unsub();
      document.removeEventListener('visibilitychange', onWake);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const timezoneOptions = useMemo(() => getTimezoneOptions(timezone), [timezone]);

  const activeReminders = useMemo(() => {
    return reminders
      .filter((r) => !r.deletedAt)
      .sort((a, b) => {
        if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
        return getReminderSortTimestamp(a, nowTick) - getReminderSortTimestamp(b, nowTick);
      });
  }, [reminders, nowTick]);

  const currentZoneClock = useMemo(() => {
    const p = getZonedParts(nowTick, timezone);
    const t12 = to12Hour(p.hour, p.minute);
    const offset = getTimezoneShortOffset(timezone, new Date(nowTick));
    return `${String(t12.hour12).padStart(2, '0')}:${String(t12.minute).padStart(2, '0')} ${
      t12.period
    } · ${offset}`;
  }, [nowTick, timezone]);

  const showTempFeedback = (msg: string) => {
    setFeedback(msg);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
      feedbackTimerRef.current = null;
    }, 3500);
  };

  const resetForm = () => {
    const defaults = getDefaultTimeForTz(deviceTimezone);
    setEditingId(null);
    setRepeatMode('weekly');
    setCalendarType('solar');
    setMonthDayInput(String(getZonedParts(Date.now(), deviceTimezone).day));
    setTitle('');
    setNote('');
    setHourInput(defaults.hourStr);
    setMinuteInput(defaults.minuteStr);
    setPeriod(defaults.period);
    setTimezone(deviceTimezone);
    setLeadInput('0');
    setRepeatAfterInput('0');
    setWeekdays([defaults.weekday]);
    setFormError(null);
    setShowForm(false);
  };

  const openCreate = (mode: ReminderRepeat = 'weekly') => {
    const defaults = getDefaultTimeForTz(deviceTimezone);
    setMonthlyPresets(loadMonthlyPresets());
    setEditingId(null);
    setRepeatMode(mode);
    setCalendarType('solar');
    setMonthDayInput(String(getZonedParts(Date.now(), deviceTimezone).day));
    setTitle('');
    setNote('');
    setHourInput(mode === 'monthly' ? '09' : defaults.hourStr);
    setMinuteInput(mode === 'monthly' ? '00' : defaults.minuteStr);
    setPeriod(mode === 'monthly' ? 'AM' : defaults.period);
    setTimezone(deviceTimezone);
    setLeadInput('0');
    setRepeatAfterInput('0');
    setWeekdays([defaults.weekday]);
    setFormError(null);
    setShowForm(true);
  };

  const applyMonthlyPreset = (preset: MonthlyPresetItem) => {
    const [hStr, mStr] = (preset.remindAt || '09:00').split(':');
    const t12 = to12Hour(parseInt(hStr || '9', 10) || 9, parseInt(mStr || '0', 10) || 0);
    const nextCal: ReminderCalendarType = preset.calendarType === 'lunar' ? 'lunar' : 'solar';
    setRepeatMode('monthly');
    setCalendarType(nextCal);
    setTitle(preset.title);
    setMonthDayInput(String(clampMonthDay(preset.monthDay, 1, nextCal)));
    setHourInput(String(t12.hour12).padStart(2, '0'));
    setMinuteInput(String(t12.minute).padStart(2, '0'));
    setPeriod(t12.period);
    const amountSuffix = preset.defaultAmount
      ? `Số tiền dự kiến: ${formatExactCurrencyVND(preset.defaultAmount)}`
      : '';
    const noteParts = [preset.note?.trim(), amountSuffix].filter(Boolean);
    setNote(noteParts.join(' · '));
    setFormError(null);
  };

  const openEdit = (item: ReminderItem) => {
    const sched = normalizeReminderSchedule(item);
    const t12 = to12Hour(sched.hour24, sched.minute);
    setMonthlyPresets(loadMonthlyPresets());
    setEditingId(item.id);
    setRepeatMode(sched.repeat === 'monthly' ? 'monthly' : 'weekly');
    setCalendarType(sched.calendarType);
    setMonthDayInput(String(sched.monthDay));
    setTitle(item.title);
    setNote(item.note || '');
    setHourInput(String(t12.hour12).padStart(2, '0'));
    setMinuteInput(String(t12.minute).padStart(2, '0'));
    setPeriod(t12.period);
    setTimezone(sched.timezone);
    setLeadInput(String(sched.leadMinutes));
    setRepeatAfterInput(String(sched.repeatAfterMinutes));
    setWeekdays(
      sched.weekdays.length > 0
        ? sched.weekdays
        : [getZonedParts(Date.now(), sched.timezone).weekday]
    );
    setFormError(null);
    setShowForm(true);
  };

  const toggleWeekday = (dayValue: number) => {
    setFormError(null);
    setWeekdays((prev) => {
      const next = prev.includes(dayValue)
        ? prev.filter((d) => d !== dayValue)
        : [...prev, dayValue];
      return WEEKDAY_OPTIONS.map((o) => o.value).filter((d) => next.includes(d));
    });
  };

  const handleEnablePush = async () => {
    if (pushBusy) return;
    if (pushSnapshot.configured) {
      setPushBusy(true);
      try {
        const res = await enableBackgroundPush(reminders);
        if (typeof window !== 'undefined' && 'Notification' in window) {
          setPermStatus(Notification.permission);
        }
        showTempFeedback(res.message);
      } finally {
        setPushBusy(false);
      }
      return;
    }

    const res = await requestDeviceNotificationPermission();
    setPermStatus(res);
    if (res === 'granted') {
      showTempFeedback('Đã bật quyền thông báo trên thiết bị.');
    } else if (res === 'denied') {
      showTempFeedback('Quyền thông báo đang bị chặn. Hãy bật lại trong Cài đặt.');
    } else if (res === 'unsupported') {
      showTempFeedback('Hãy thêm ứng dụng ra Màn hình chính để bật thông báo trên thiết bị này.');
    }
  };

  const handleDisablePush = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      const res = await disableBackgroundPush();
      showTempFeedback(res.message);
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestPush = async () => {
    if (pushBusy) return;
    if (pushSnapshot.status === 'active') {
      setPushBusy(true);
      try {
        const res = await sendTestBackgroundPush();
        showTempFeedback(res.message);
      } finally {
        setPushBusy(false);
      }
      return;
    }

    let perm = permStatus;
    if (perm !== 'granted') {
      perm = await requestDeviceNotificationPermission();
      setPermStatus(perm);
    }
    if (perm !== 'granted') {
      showTempFeedback('Cần cấp quyền thông báo hoặc mở từ biểu tượng Màn hình chính.');
      return;
    }
    const ok = await sendLockScreenNotification(
      'Nhắc nhở thử nghiệm',
      'Thông báo đang hoạt động và chỉ hiển thị 1 lần mỗi mốc.',
      `test_reminder_push_${Date.now()}`
    );
    showTempFeedback(
      ok ? 'Đã gửi 1 thông báo kiểm tra.' : 'Không thể gửi thông báo trên trình duyệt này.'
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError('Vui lòng nhập tiêu đề nhắc nhở.');
      return;
    }

    const hourNum = parseInt(hourInput, 10);
    const minuteNum = parseInt(minuteInput, 10);
    if (!Number.isInteger(hourNum) || hourNum < 1 || hourNum > 12) {
      setFormError('Giờ phải từ 1 đến 12.');
      return;
    }
    if (!Number.isInteger(minuteNum) || minuteNum < 0 || minuteNum > 59) {
      setFormError('Phút phải từ 00 đến 59.');
      return;
    }

    const leadMinutes = leadInput.trim() === '' ? 0 : parseInt(leadInput, 10);
    if (!Number.isInteger(leadMinutes) || leadMinutes < 0 || leadMinutes > MAX_LEAD_MINUTES) {
      setFormError(`Số phút báo trước phải từ 0 đến ${MAX_LEAD_MINUTES}.`);
      return;
    }

    const isMonthly = repeatMode === 'monthly';
    const isLunar = isMonthly && calendarType === 'lunar';
    const maxDay = isLunar ? 30 : 31;
    const monthDayNum = parseInt(monthDayInput, 10);
    if (isMonthly) {
      if (!Number.isInteger(monthDayNum) || monthDayNum < 1 || monthDayNum > maxDay) {
        setFormError(
          isLunar
            ? 'Ngày âm lịch phải từ 1 đến 30.'
            : 'Ngày trong tháng phải từ 1 đến 31.'
        );
        return;
      }
    }

    const repeatAfterMinutes = isMonthly
      ? 0
      : repeatAfterInput.trim() === ''
      ? 0
      : parseInt(repeatAfterInput, 10);
    if (
      !isMonthly &&
      (!Number.isInteger(repeatAfterMinutes) ||
        repeatAfterMinutes < 0 ||
        repeatAfterMinutes > MAX_REPEAT_AFTER_MINUTES)
    ) {
      setFormError(`Số phút nhắc lại tối đa ${MAX_REPEAT_AFTER_MINUTES} phút (tự dừng sau 1 giờ).`);
      return;
    }

    if (!isMonthly && weekdays.length === 0) {
      setFormError('Vui lòng chọn ít nhất 1 ngày trong tuần.');
      return;
    }

    setFormError(null);

    if (!pushSnapshot.configured && permStatus === 'default') {
      const res = await requestDeviceNotificationPermission();
      setPermStatus(res);
    }

    const timeStr = to24HourString(hourNum, minuteNum, period);
    const orderedWeekdays = isMonthly
      ? [0]
      : WEEKDAY_OPTIONS.map((o) => o.value).filter((d) => weekdays.includes(d));
    const safeMonthDay = isMonthly ? clampMonthDay(monthDayNum, 1, calendarType) : undefined;
    const safeCalendarType: ReminderCalendarType | undefined = isMonthly
      ? calendarType
      : undefined;

    if (editingId) {
      clearReminderFiredSlots(editingId);
      markReminderResetDone(editingId);
      window.dispatchEvent(
        new CustomEvent('qltc:notif_reset', { detail: { reminderId: editingId } })
      );
      onUpdateReminders(
        reminders.map((r) =>
          r.id === editingId
            ? {
                ...r,
                title: trimmedTitle,
                note: note.trim() || undefined,
                remindAt: timeStr,
                leadMinutes,
                repeatAfterMinutes,
                weekdays: orderedWeekdays,
                monthDay: safeMonthDay,
                calendarType: safeCalendarType,
                timezone,
                repeat: isMonthly ? 'monthly' : 'weekly',
                lastNotifiedFor: undefined,
              }
            : r
        )
      );
      showTempFeedback('Đã cập nhật nhắc nhở.');
    } else {
      const item: ReminderItem = {
        id: 'rem_' + Date.now(),
        title: trimmedTitle,
        note: note.trim() || undefined,
        remindAt: timeStr,
        leadMinutes,
        repeatAfterMinutes,
        weekdays: orderedWeekdays,
        ...(safeMonthDay ? { monthDay: safeMonthDay } : {}),
        ...(safeCalendarType ? { calendarType: safeCalendarType } : {}),
        timezone,
        repeat: isMonthly ? 'monthly' : 'weekly',
        enabled: true,
        createdAt: new Date().toISOString(),
      };
      onUpdateReminders([item, ...reminders]);
      showTempFeedback(
        pushSnapshot.status === 'ready'
          ? 'Đã tạo nhắc nhở. Bấm "Bật đẩy nền" ở trên để nhận báo khi tắt màn hình.'
          : isMonthly
          ? `Đã tạo nhắc nhở ngày ${safeMonthDay} ${isLunar ? 'Âm lịch' : 'Dương lịch'} hằng tháng.`
          : 'Đã tạo nhắc nhở mới.'
      );
    }

    resetForm();
  };

  const toggleEnabled = (id: string) => {
    const target = reminders.find((r) => r.id === id);
    const enabling = target ? !target.enabled : false;
    if (enabling) {
      clearReminderFiredSlots(id);
      markReminderResetDone(id);
      window.dispatchEvent(new CustomEvent('qltc:notif_reset', { detail: { reminderId: id } }));
    }
    onUpdateReminders(
      reminders.map((r) =>
        r.id === id
          ? {
              ...r,
              enabled: !r.enabled,
              ...(enabling ? { lastNotifiedFor: undefined } : {}),
            }
          : r
      )
    );
  };

  const dismissCurrentOccurrence = (id: string, occKey: string) => {
    const dismissed = makeDismissedKey(occKey);
    const nextReminders = reminders.map((r) =>
      r.id === id ? { ...r, lastNotifiedFor: dismissed } : r
    );
    window.dispatchEvent(
      new CustomEvent('qltc:notif_ack', { detail: { reminderId: id, occKey } })
    );
    void closeReminderNotifications(id, occKey);
    onUpdateReminders(nextReminders);
    if (pushSnapshot.status === 'active') {
      void syncRemindersToPushServer(nextReminders, { force: true });
    }
    showTempFeedback('Đã hoàn thành hôm nay. Sẽ tự nhắc lại vào ngày tiếp theo.');
  };

  const openMonthlyCompleteModal = (reminder: ReminderItem, monthKey: string, occKey: string) => {
    setCompletionModal({ reminder, monthKey, occKey });
    // Pre-fill suggested amount from matching preset if user didn't already enter one
    const matchedPreset = monthlyPresets.find(
      (p) => p.title.trim().toLowerCase() === reminder.title.trim().toLowerCase()
    );
    setCompletionAmountInput(
      matchedPreset?.defaultAmount ? formatInputNumber(String(matchedPreset.defaultAmount)) : ''
    );
    setCompletionNoteInput('');
  };

  const confirmMonthlyCompletion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!completionModal) return;
    const { reminder, monthKey, occKey } = completionModal;
    const parsedAmount = parseFormattedNumber(completionAmountInput);
    const nextCompletions = recordMonthlyCompletion(reminder.id, monthKey, {
      amount: parsedAmount > 0 ? Math.round(parsedAmount) : undefined,
      note: completionNoteInput.trim() || undefined,
    });
    setMonthlyCompletions(nextCompletions);

    const dismissed = makeDismissedKey(occKey);
    const nextReminders = reminders.map((r) =>
      r.id === reminder.id ? { ...r, lastNotifiedFor: dismissed } : r
    );
    window.dispatchEvent(
      new CustomEvent('qltc:notif_ack', { detail: { reminderId: reminder.id, occKey } })
    );
    void closeReminderNotifications(reminder.id, occKey);
    onUpdateReminders(nextReminders);
    if (pushSnapshot.status === 'active') {
      void syncRemindersToPushServer(nextReminders, { force: true });
    }
    setCompletionModal(null);
    showTempFeedback(`Đã ghi nhận hoàn thành ${formatMonthKeyLabel(monthKey)}.`);
  };

  const undoMonthlyCompletion = (reminderId: string, monthKey: string) => {
    const nextCompletions = removeMonthlyCompletion(reminderId, monthKey);
    setMonthlyCompletions(nextCompletions);
    restoreCurrentOccurrence(reminderId, true);
    showTempFeedback(`Đã bỏ tích hoàn thành ${formatMonthKeyLabel(monthKey)}.`);
  };

  const restoreCurrentOccurrence = (id: string, silent = false) => {
    clearReminderFiredSlots(id);
    markReminderResetDone(id);
    window.dispatchEvent(new CustomEvent('qltc:notif_reset', { detail: { reminderId: id } }));
    const nextReminders = reminders.map((r) =>
      r.id === id ? { ...r, lastNotifiedFor: undefined } : r
    );
    onUpdateReminders(nextReminders);
    if (pushSnapshot.status === 'active') {
      void syncRemindersToPushServer(nextReminders, { force: true, resetDoneIds: [id] });
    }
    if (!silent) {
      showTempFeedback('Đã bật lại thông báo cho hôm nay.');
    }
  };

  const softDelete = (id: string) => {
    clearReminderFiredSlots(id);
    onUpdateReminders(
      reminders.map((r) => (r.id === id ? { ...r, deletedAt: Date.now() } : r))
    );
  };

  return (
    <div className="space-y-3.5">
      {/* Header + Add */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
          <BellRing className="w-4 h-4 text-brand-primary" />
          <span>Nhắc nhở ({activeReminders.length})</span>
        </h2>

        <button
          type="button"
          onClick={() => openCreate('weekly')}
          className="px-3 py-1.5 bg-gradient-to-r from-brand-primary to-brand-secondary text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tạo nhắc nhở</span>
        </button>
      </div>

      {/* Honest Notification Status Banner */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          {pushSnapshot.status === 'active' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : pushSnapshot.status === 'ios_browser' ? (
            <Smartphone className="w-4 h-4 text-brand-primary shrink-0 mt-0.5" />
          ) : pushSnapshot.status === 'loading' ? (
            <Loader2 className="w-4 h-4 text-slate-400 animate-spin shrink-0 mt-0.5" />
          ) : pushSnapshot.status === 'unconfigured' && permStatus === 'granted' ? (
            <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          ) : (
            <BellOff className="w-4 h-4 text-brand-primary shrink-0 mt-0.5" />
          )}
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-800">
              {pushSnapshot.status === 'active'
                ? 'Thông báo đẩy nền đang bật'
                : pushSnapshot.status === 'ready'
                ? 'Bật thông báo đẩy khi tắt màn hình'
                : pushSnapshot.status === 'ios_browser'
                ? 'Mở từ Màn hình chính để bật đẩy nền'
                : pushSnapshot.status === 'denied' || permStatus === 'denied'
                ? 'Thông báo đang bị chặn'
                : pushSnapshot.status === 'loading'
                ? 'Đang kiểm tra kết nối thông báo...'
                : permStatus === 'granted'
                ? 'Đã bật thông báo (chế độ trong ứng dụng)'
                : 'Chưa bật quyền thông báo'}
            </div>
            <div className="text-[11px] text-slate-500 leading-snug">
              {pushSnapshot.status === 'active'
                ? 'Tự đồng bộ lịch và đẩy đúng 1 lần mỗi mốc ra màn hình khóa kể cả khi tắt ứng dụng.'
                : pushSnapshot.status === 'ready'
                ? 'Cấp quyền 1 lần để máy chủ tự đẩy thông báo khi tắt màn hình.'
                : pushSnapshot.status === 'ios_browser'
                ? 'Trên iPhone/iPad, hãy mở ứng dụng từ biểu tượng đã thêm ra Màn hình chính.'
                : pushSnapshot.status === 'denied' || permStatus === 'denied'
                ? 'Hãy vào Cài đặt thiết bị hoặc trình duyệt để cho phép thông báo cho ứng dụng này.'
                : pushSnapshot.status === 'loading'
                ? 'Vui lòng chờ giây lát.'
                : 'Hiện chỉ báo khi đang mở ứng dụng. Hoàn tất cấu hình máy chủ đẩy trên Vercel để báo khi tắt màn hình, hoặc bấm biểu tượng Lịch trên từng nhắc nhở.'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {pushSnapshot.status === 'active' && (
            <>
              <button
                type="button"
                disabled={pushBusy}
                onClick={handleTestPush}
                className="px-2.5 py-1.5 bg-brand-soft hover:bg-[#FFE6DC] text-brand-deep rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
              >
                {pushBusy ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Send className="w-3 h-3" />
                )}
                <span>Thử đẩy nền</span>
              </button>
              <button
                type="button"
                disabled={pushBusy}
                onClick={handleDisablePush}
                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                Tắt
              </button>
            </>
          )}

          {pushSnapshot.status === 'ready' && (
            <button
              type="button"
              disabled={pushBusy}
              onClick={handleEnablePush}
              className="px-3 py-1.5 bg-brand-primary hover:bg-brand-primary-hover text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
            >
              {pushBusy && <Loader2 className="w-3 h-3 animate-spin" />}
              <span>Bật đẩy nền</span>
            </button>
          )}

          {pushSnapshot.status === 'unconfigured' && (
            <>
              {permStatus !== 'granted' && (
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={handleEnablePush}
                  className="px-2.5 py-1.5 bg-brand-primary text-white rounded-lg text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  Bật ngay
                </button>
              )}
              <button
                type="button"
                disabled={pushBusy}
                onClick={handleTestPush}
                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3 h-3 text-brand-primary" />
                <span>Thử báo</span>
              </button>
            </>
          )}
        </div>
      </div>

      {feedback && (
        <div className="text-xs font-semibold text-brand-deep bg-brand-soft border border-brand-border rounded-xl px-3 py-2">
          {feedback}
        </div>
      )}

      {/* Create / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSave}
          noValidate
          className="bg-white rounded-2xl border border-brand-border p-3.5 sm:p-4 space-y-3.5 shadow-xs"
        >
          {/* Mode Switcher: Weekly vs Monthly */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200/80">
            <button
              type="button"
              onClick={() => {
                setRepeatMode('weekly');
                setFormError(null);
              }}
              className={`h-9 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                repeatMode === 'weekly'
                  ? 'bg-white text-brand-deep shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Hàng tuần
            </button>
            <button
              type="button"
              onClick={() => {
                setRepeatMode('monthly');
                setRepeatAfterInput('0');
                setFormError(null);
              }}
              className={`h-9 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                repeatMode === 'monthly'
                  ? 'bg-white text-brand-deep shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Hàng tháng</span>
            </button>
          </div>

          {/* Configurable Quick-Create Presets (Monthly mode only) */}
          {repeatMode === 'monthly' && !editingId && (
            <div className="rounded-xl bg-[#FFF8F5] border border-brand-border/80 p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-brand-deep">
                  Gợi ý tạo nhanh
                </span>
                {onOpenMonthlyPresetSettings && (
                  <button
                    type="button"
                    onClick={onOpenMonthlyPresetSettings}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-brand-primary cursor-pointer"
                  >
                    <Settings2 className="w-3 h-3" />
                    <span>Chỉnh mẫu</span>
                  </button>
                )}
              </div>
              {monthlyPresets.length === 0 ? (
                <div className="text-[11px] text-slate-500">
                  Chưa có mẫu gợi ý. Bạn có thể thêm trong Cài đặt → Mẫu nhắc nhở hàng tháng.
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {monthlyPresets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyMonthlyPreset(preset)}
                      className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-brand-soft border border-brand-border text-[11px] font-semibold text-slate-800 hover:text-brand-deep cursor-pointer transition-colors"
                    >
                      {preset.title} · Ngày {preset.monthDay}
                      {preset.calendarType === 'lunar' ? ' ÂL' : ''}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Title */}
          <div>
            <label
              htmlFor="reminder-title"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Tiêu đề nhắc nhở <span className="text-brand-primary">*</span>
            </label>
            <input
              id="reminder-title"
              type="text"
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder={
                repeatMode === 'monthly'
                  ? 'Ví dụ: Tiền nhà, tiền trả góp...'
                  : 'Ví dụ: Uống thuốc, ghi chi tiêu...'
              }
              className="w-full h-11 px-3.5 text-sm font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary placeholder:font-normal placeholder:text-slate-400"
            />
          </div>

          {/* Time (HH:MM + AM/PM) & Timezone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1">
                Giờ nhắc <span className="text-brand-primary">*</span>
              </span>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 flex-1 min-w-0">
                  <input
                    id="reminder-hour"
                    type="text"
                    inputMode="numeric"
                    aria-label="Giờ (1 đến 12)"
                    value={hourInput}
                    onChange={(e) => {
                      setHourInput(sanitizeDigits(e.target.value, 2));
                      if (formError) setFormError(null);
                    }}
                    onBlur={() => {
                      const n = parseInt(hourInput, 10);
                      if (Number.isInteger(n) && n >= 1 && n <= 12) {
                        setHourInput(String(n).padStart(2, '0'));
                      }
                    }}
                    placeholder="09"
                    className="w-full h-11 px-2 text-center text-base font-bold font-mono-num bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary"
                  />
                  <span className="text-base font-bold text-slate-400 select-none">:</span>
                  <input
                    id="reminder-minute"
                    type="text"
                    inputMode="numeric"
                    aria-label="Phút (00 đến 59)"
                    value={minuteInput}
                    onChange={(e) => {
                      setMinuteInput(sanitizeDigits(e.target.value, 2));
                      if (formError) setFormError(null);
                    }}
                    onBlur={() => {
                      const n = parseInt(minuteInput, 10);
                      if (Number.isInteger(n) && n >= 0 && n <= 59) {
                        setMinuteInput(String(n).padStart(2, '0'));
                      }
                    }}
                    placeholder="00"
                    className="w-full h-11 px-2 text-center text-base font-bold font-mono-num bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary"
                  />
                </div>

                <div
                  role="group"
                  aria-label="Chọn sáng hoặc chiều"
                  className="grid grid-cols-2 bg-slate-100 border border-slate-200 rounded-xl p-1 h-11 shrink-0"
                >
                  {(['AM', 'PM'] as const).map((p) => {
                    const active = period === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setPeriod(p)}
                        className={`px-3 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                          active
                            ? 'bg-brand-primary text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="reminder-timezone"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Múi giờ
              </label>
              <select
                id="reminder-timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full h-11 px-3 text-sm font-medium bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary"
              >
                {timezoneOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <div className="mt-1 text-[11px] text-slate-500 font-mono-num">
                Hiện tại: {currentZoneClock}
              </div>
            </div>
          </div>

          {/* Schedule Picker: Weekly Weekdays OR Monthly Day (Solar 1–31 / Lunar 1–30) */}
          {repeatMode === 'monthly' ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
              {/* Calendar Type Toggle: Dương lịch / Âm lịch */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">Loại lịch</span>
                <div
                  role="group"
                  aria-label="Chọn Dương lịch hoặc Âm lịch"
                  className="grid grid-cols-2 bg-white border border-slate-200 rounded-xl p-0.5 shrink-0"
                >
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
                          const p = getZonedParts(nowTick, timezone);
                          const parsed = parseInt(monthDayInput, 10);
                          if (opt.value === 'lunar') {
                            if (!Number.isInteger(parsed) || parsed < 1 || parsed > 30) {
                              setMonthDayInput(String(solarToLunar(p.year, p.month, p.day).day));
                            }
                          } else if (!Number.isInteger(parsed) || parsed < 1 || parsed > 31) {
                            setMonthDayInput(String(p.day));
                          }
                          setFormError(null);
                        }}
                        className={`px-3 h-8 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-brand-primary text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="reminder-month-day"
                  className="text-xs font-semibold text-slate-700"
                >
                  {calendarType === 'lunar'
                    ? 'Ngày âm lịch hằng tháng (1–30)'
                    : 'Ngày nhắc hằng tháng (1–31)'}{' '}
                  <span className="text-brand-primary">*</span>
                </label>
                <input
                  id="reminder-month-day"
                  type="text"
                  inputMode="numeric"
                  value={monthDayInput}
                  onChange={(e) => {
                    setMonthDayInput(sanitizeDigits(e.target.value, 2));
                    if (formError) setFormError(null);
                  }}
                  placeholder={calendarType === 'lunar' ? '15' : '5'}
                  className="w-20 h-10 px-2 text-center text-base font-bold font-mono-num bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-brand-primary"
                />
              </div>

              {calendarType === 'lunar' &&
                (() => {
                  const target = parseInt(monthDayInput, 10);
                  if (!Number.isInteger(target) || target < 1 || target > 30) return null;
                  const p = getZonedParts(nowTick, timezone);
                  const occs = getLunarMonthlyOccurrenceDates(p.year, p.month, p.day, target, 0, 1);
                  const todayUtc = Date.UTC(p.year, p.month - 1, p.day);
                  const upcoming =
                    occs.find(
                      (o) => Date.UTC(o.solar.year, o.solar.month - 1, o.solar.day) >= todayUtc
                    ) || occs[occs.length - 1];
                  if (!upcoming) return null;
                  const dd = String(upcoming.solar.day).padStart(2, '0');
                  const mm = String(upcoming.solar.month).padStart(2, '0');
                  const leapLabel = upcoming.lunar.isLeap ? ' nhuận' : '';
                  return (
                    <div className="text-[11px] font-semibold text-brand-deep bg-brand-soft border border-brand-border rounded-lg px-2.5 py-1.5">
                      Kỳ tới: ngày {dd}/{mm}/{upcoming.solar.year} Dương lịch (
                      {upcoming.lunar.day}/{upcoming.lunar.month}
                      {leapLabel} ÂL)
                    </div>
                  );
                })()}

              <p className="text-[11px] text-slate-500 leading-snug">
                Mỗi tháng chỉ gửi thông báo <strong>1 lần</strong> đúng ngày{' '}
                {calendarType === 'lunar' ? 'âm lịch' : 'dương lịch'} đã chọn. Qua ngày đó sẽ giữ
                hiển thị trong app nhưng không báo lại.
                {calendarType === 'lunar'
                  ? parseInt(monthDayInput, 10) === 30
                    ? ' (Tháng âm lịch thiếu 29 ngày sẽ tự nhắc vào ngày 29.)'
                    : ''
                  : parseInt(monthDayInput, 10) >= 29
                  ? ' (Tháng không có ngày này sẽ tự dời về ngày cuối tháng.)'
                  : ''}
              </p>
            </div>
          ) : (
            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                Lặp lại hằng tuần <span className="text-brand-primary">*</span>
              </span>
              <div className="grid grid-cols-7 gap-1.5">
                {WEEKDAY_OPTIONS.map((day) => {
                  const selected = weekdays.includes(day.value);
                  return (
                    <button
                      key={day.value}
                      type="button"
                      aria-pressed={selected}
                      aria-label={day.label}
                      onClick={() => toggleWeekday(day.value)}
                      className={`h-11 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-brand-primary border-brand-primary text-white shadow-2xs'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {day.short}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Free Numeric Minute Inputs */}
          <div className={`grid gap-3 ${repeatMode === 'monthly' ? 'grid-cols-1' : 'grid-cols-2'}`}>
            <div>
              <label
                htmlFor="reminder-lead"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Báo trước (phút)
              </label>
              <input
                id="reminder-lead"
                type="text"
                inputMode="numeric"
                value={leadInput}
                onChange={(e) => {
                  setLeadInput(sanitizeDigits(e.target.value, 3));
                  if (formError) setFormError(null);
                }}
                placeholder="0"
                className="w-full h-11 px-3.5 text-sm font-semibold font-mono-num bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary"
              />
              <div className="mt-1 text-[11px] text-slate-500">0 = chỉ báo đúng giờ</div>
            </div>

            {repeatMode !== 'monthly' && (
              <div>
                <label
                  htmlFor="reminder-repeat-after"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Nhắc lại sau (phút)
                </label>
                <input
                  id="reminder-repeat-after"
                  type="text"
                  inputMode="numeric"
                  value={repeatAfterInput}
                  onChange={(e) => {
                    setRepeatAfterInput(sanitizeDigits(e.target.value, 2));
                    if (formError) setFormError(null);
                  }}
                  placeholder="0"
                  className="w-full h-11 px-3.5 text-sm font-semibold font-mono-num bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary"
                />
                <div className="mt-1 text-[11px] text-slate-500">
                  Tối đa 60 · tự dừng sau 1 giờ
                </div>
              </div>
            )}
          </div>

          {/* Optional Note */}
          <div>
            <label
              htmlFor="reminder-note"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Ghi chú
            </label>
            <input
              id="reminder-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú thêm (không bắt buộc)..."
              className="w-full h-11 px-3.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary placeholder:text-slate-400"
            />
          </div>

          {formError && (
            <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={resetForm}
              className="h-11 px-4 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer transition-colors"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="h-11 px-5 text-sm font-bold text-white bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover rounded-xl cursor-pointer shadow-xs transition-all"
            >
              {editingId ? 'Lưu thay đổi' : 'Lưu nhắc nhở'}
            </button>
          </div>
        </form>
      )}

      {/* Reminder List */}
      {activeReminders.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
          Chưa có nhắc nhở nào. Bấm "Tạo nhắc nhở" để đặt lịch hằng tuần hoặc hằng tháng.
        </div>
      ) : (
        <div className="space-y-2.5">
          {activeReminders.map((rem) => {
            const sched = normalizeReminderSchedule(rem);
            const isMonthly = sched.repeat === 'monthly';
            const t12 = to12Hour(sched.hour24, sched.minute);
            const clockMain = `${String(t12.hour12).padStart(2, '0')}:${String(
              t12.minute
            ).padStart(2, '0')}`;
            const offsetLabel = getTimezoneShortOffset(sched.timezone, new Date(nowTick));
            const nextPush = rem.enabled ? getNextPushInfo(rem, nowTick) : null;
            const monthlyHistory = isMonthly
              ? getMonthlyHistoryForReminder(monthlyCompletions, rem.id)
              : [];
            const nowParts = getZonedParts(nowTick, sched.timezone);
            const isLunarMonthly = isMonthly && sched.calendarType === 'lunar';
            const baseMonthlyStatus = isMonthly ? getMonthlyReminderStatus(rem, nowTick, false) : null;
            const currentMonthKey = baseMonthlyStatus
              ? baseMonthlyStatus.monthKey
              : `${nowParts.year}-${String(nowParts.month).padStart(2, '0')}`;
            const currentMonthLocalRecord = isMonthly
              ? monthlyCompletions[rem.id]?.[currentMonthKey]
              : undefined;
            const monthlyStatus = isMonthly
              ? getMonthlyReminderStatus(rem, nowTick, Boolean(currentMonthLocalRecord))
              : null;
            const effectiveDayThisMonth =
              isMonthly && !isLunarMonthly
                ? getEffectiveDayInMonth(nowParts.year, nowParts.month, sched.monthDay)
                : monthlyStatus?.effectiveDay ?? sched.monthDay;
            const targetDisplaySolar = monthlyStatus
              ? monthlyStatus.state === 'completed'
                ? monthlyStatus.nextSolarDate
                : monthlyStatus.currentSolarDate
              : null;
            const targetSolarStr = targetDisplaySolar
              ? `${String(targetDisplaySolar.day).padStart(2, '0')}/${String(
                  targetDisplaySolar.month
                ).padStart(2, '0')}/${targetDisplaySolar.year}`
              : '';
            const lunarCompletedLabel =
              isLunarMonthly && monthlyStatus?.currentLunar
                ? `T${monthlyStatus.currentLunar.month}${
                    monthlyStatus.currentLunar.isLeap ? 'N' : ''
                  } ÂL`
                : `T${nowParts.month}`;
            const isHighlighted = highlightedId === rem.id;
            const isHistoryOpen = Boolean(expandedHistoryIds[rem.id]);

            const countdownLabel = !rem.enabled
              ? 'Đang tắt'
              : isMonthly && monthlyStatus
              ? monthlyStatus.state === 'completed'
                ? isLunarMonthly
                  ? `Đã xong ${lunarCompletedLabel}`
                  : `Đã xong ${formatMonthKeyLabel(monthlyStatus.monthKey)}`
                : monthlyStatus.state === 'overdue'
                ? `Quá hạn ${monthlyStatus.daysOverdue} ngày · không báo nữa`
                : monthlyStatus.state === 'due_today'
                ? nextPush && nextPush.kind === 'due' && nextPush.occKey === monthlyStatus.currentOccKey
                  ? `Hôm nay · ${getNextPushLabel(nextPush, nowTick)}`
                  : 'Đến hạn hôm nay'
                : isLunarMonthly && monthlyStatus.currentLunar
                ? `Còn ${monthlyStatus.daysUntilDue} ngày (${String(
                    monthlyStatus.currentSolarDate.day
                  ).padStart(2, '0')}/${String(monthlyStatus.currentSolarDate.month).padStart(
                    2,
                    '0'
                  )} DL)`
                : `Còn ${monthlyStatus.daysUntilDue} ngày (${String(
                    monthlyStatus.effectiveDay
                  ).padStart(2, '0')}/${String(nowParts.month).padStart(2, '0')})`
              : nextPush
              ? getNextPushLabel(nextPush, nowTick)
              : 'Chưa chọn ngày';

            const inRepeatWindow = Boolean(!isMonthly && rem.enabled && nextPush?.kind === 'repeat');
            const activeOccKey = !isMonthly ? getActiveSessionOccKey(rem, nowTick) : null;
            const dismissedTodayOccKey = !isMonthly ? getDismissedTodayOccKey(rem, nowTick) : null;
            const isForeignTz = sched.timezone !== deviceTimezone;

            return (
              <div
                key={rem.id}
                ref={(el) => {
                  cardRefs.current[rem.id] = el;
                }}
                className={`scroll-mt-20 bg-white rounded-xl border p-3.5 shadow-2xs transition-all space-y-2 ${
                  isHighlighted
                    ? 'ring-2 ring-brand-primary border-brand-primary bg-[#FFF8F5]/40'
                    : !rem.enabled
                    ? 'border-slate-200/70 opacity-60'
                    : isMonthly && monthlyStatus?.state === 'completed'
                    ? 'border-emerald-200 bg-emerald-50/20'
                    : isMonthly && monthlyStatus?.state === 'overdue'
                    ? 'border-amber-200 bg-amber-50/20'
                    : inRepeatWindow
                    ? 'border-rose-200 bg-rose-50/20'
                    : 'border-slate-200'
                }`}
              >
                {/* Row 1: Prominent 12h Clock + Top-Right Done Action & Toggle */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-1.5 min-w-0 shrink-0">
                    <span className="font-mono-num text-2xl font-extrabold tracking-tight text-slate-900 leading-none">
                      {clockMain}
                    </span>
                    <span className="text-xs font-bold text-brand-primary">{t12.period}</span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isMonthly && monthlyStatus ? (
                      monthlyStatus.isMonthDone ? (
                        <div className="inline-flex items-center gap-1">
                          <span className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold whitespace-nowrap">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Đã xong {isLunarMonthly ? lunarCompletedLabel : `T${nowParts.month}`}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              undoMonthlyCompletion(rem.id, monthlyStatus.monthKey)
                            }
                            aria-label="Bỏ tích hoàn thành tháng này"
                            title="Bỏ tích · đặt lại chưa xong tháng này"
                            className="w-7 h-7 inline-flex items-center justify-center rounded-full border border-slate-200 bg-white text-slate-400 hover:text-brand-primary hover:border-brand-border hover:bg-brand-soft cursor-pointer transition-colors shrink-0"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            openMonthlyCompleteModal(
                              rem,
                              monthlyStatus.monthKey,
                              monthlyStatus.currentOccKey
                            )
                          }
                          className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                            monthlyStatus.state === 'due_today' ||
                            monthlyStatus.state === 'overdue'
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                              : 'bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
                          <span>Tích xong</span>
                        </button>
                      )
                    ) : activeOccKey ? (
                      <button
                        type="button"
                        onClick={() => dismissCurrentOccurrence(rem.id, activeOccKey)}
                        className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                          inRepeatWindow || nextPush?.kind === 'due'
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                            : 'bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
                        <span>Đã xong hôm nay</span>
                      </button>
                    ) : dismissedTodayOccKey ? (
                      <div className="inline-flex items-center gap-1">
                        <span className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-emerald-50/90 border border-emerald-200/80 text-emerald-700 text-[11px] font-bold whitespace-nowrap">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Đã xong hôm nay</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => restoreCurrentOccurrence(rem.id)}
                          aria-label="Hoàn tác đã xong hôm nay"
                          title="Hoàn tác · bật lại nhắc nhở hôm nay"
                          className="w-7 h-7 inline-flex items-center justify-center rounded-full border border-slate-200 bg-white text-slate-400 hover:text-brand-primary hover:border-brand-border hover:bg-brand-soft cursor-pointer transition-colors shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : null}

                    <button
                      type="button"
                      role="switch"
                      aria-checked={rem.enabled}
                      onClick={() => toggleEnabled(rem.id)}
                      title={rem.enabled ? 'Tắt nhắc nhở' : 'Bật nhắc nhở'}
                      className={`w-10 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                        rem.enabled ? 'bg-brand-primary' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                          rem.enabled ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Row 2: Status / Countdown + Action Icons */}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold font-mono-num truncate ${
                      !rem.enabled
                        ? 'bg-slate-100 text-slate-500'
                        : isMonthly && monthlyStatus?.state === 'completed'
                        ? 'bg-emerald-100/80 text-emerald-800'
                        : isMonthly && monthlyStatus?.state === 'overdue'
                        ? 'bg-amber-100 text-amber-800'
                        : isMonthly && monthlyStatus?.state === 'due_today'
                        ? 'bg-brand-soft text-brand-deep'
                        : !nextPush
                        ? 'bg-slate-100 text-slate-500'
                        : nextPush.kind === 'repeat'
                        ? 'bg-rose-100 text-rose-700'
                        : nextPush.kind === 'pre'
                        ? 'bg-amber-50 text-amber-800'
                        : 'bg-brand-soft text-brand-deep'
                    }`}
                  >
                    {countdownLabel}
                  </span>

                  <div className="flex items-center gap-0.5 shrink-0">
                    {isMonthly && monthlyHistory.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedHistoryIds((prev) => ({
                            ...prev,
                            [rem.id]: !prev[rem.id],
                          }))
                        }
                        className={`px-2 h-7 text-[11px] font-semibold inline-flex items-center gap-1 rounded-lg cursor-pointer ${
                          isHistoryOpen
                            ? 'bg-slate-200 text-slate-800'
                            : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                        }`}
                        title="Xem lịch sử hoàn thành theo tháng"
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>{monthlyHistory.length}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => downloadReminderIcs(rem)}
                      className="p-1.5 text-slate-400 hover:text-brand-primary cursor-pointer rounded-lg hover:bg-brand-soft"
                      title="Thêm vào Lịch thiết bị (.ics) để báo khi tắt màn hình"
                    >
                      <CalendarPlus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(rem)}
                      className="p-1.5 text-slate-400 hover:text-slate-800 cursor-pointer rounded-lg hover:bg-slate-100"
                      title="Sửa"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => softDelete(rem.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer rounded-lg hover:bg-rose-50"
                      title="Xóa vào Thùng rác"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Details */}
                <div className="space-y-1.5 pt-0.5">
                  <div className="font-bold text-sm text-slate-900 break-words leading-snug">
                    {rem.title}
                  </div>

                  {/* Schedule Strip */}
                  {isMonthly ? (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md ${
                          isLunarMonthly
                            ? 'bg-amber-50 text-amber-800 border border-amber-200/80'
                            : 'bg-brand-soft text-brand-deep'
                        }`}
                      >
                        <CalendarDays className="w-3 h-3" />
                        {isLunarMonthly
                          ? `Âm lịch · Ngày ${sched.monthDay}`
                          : `Dương lịch · Ngày ${sched.monthDay}`}
                        {!isLunarMonthly && effectiveDayThisMonth !== sched.monthDay
                          ? ` (tháng ${nowParts.month}: ngày ${effectiveDayThisMonth})`
                          : ''}
                        {isLunarMonthly &&
                        monthlyStatus?.currentLunar &&
                        monthlyStatus.currentLunar.day !== sched.monthDay
                          ? ` (tháng này: ${monthlyStatus.currentLunar.day} ÂL)`
                          : ''}
                      </span>
                      {isLunarMonthly && targetSolarStr && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-mono-num">
                          DL: {targetSolarStr}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 flex-wrap">
                      {WEEKDAY_OPTIONS.map((day) => {
                        const active = sched.weekdays.includes(day.value);
                        return (
                          <span
                            key={day.value}
                            className={`w-6 h-6 inline-flex items-center justify-center rounded-md text-[10px] font-bold ${
                              active
                                ? 'bg-brand-soft text-brand-deep'
                                : 'text-slate-300 bg-slate-50'
                            }`}
                          >
                            {day.short}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {/* Recorded Completion Summary for Current Month */}
                  {isMonthly && currentMonthLocalRecord && (
                    <div className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200/70 rounded-lg px-2.5 py-1.5 leading-snug">
                      Đã ghi nhận{' '}
                      {new Intl.DateTimeFormat('vi-VN', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      }).format(new Date(currentMonthLocalRecord.completedAt))}
                      {currentMonthLocalRecord.amount
                        ? ` · ${formatExactCurrencyVND(currentMonthLocalRecord.amount)}`
                        : ''}
                      {currentMonthLocalRecord.note ? ` · ${currentMonthLocalRecord.note}` : ''}
                    </div>
                  )}

                  {/* Expandable Monthly Completion History */}
                  {isMonthly && isHistoryOpen && monthlyHistory.length > 0 && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 divide-y divide-slate-200/70 overflow-hidden">
                      {monthlyHistory.slice(0, 12).map((entry) => (
                        <div
                          key={entry.monthKey}
                          className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            <span className="font-bold text-slate-800">
                              {formatMonthKeyLabel(entry.monthKey)}
                            </span>
                            {entry.note && (
                              <span className="text-slate-500"> · {entry.note}</span>
                            )}
                          </div>
                          <div className="font-mono-num text-emerald-700 font-semibold shrink-0">
                            {entry.amount ? formatExactCurrencyVND(entry.amount) : 'Đã xong'}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Schedule Details */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1 font-mono-num">
                      <Globe className="w-3 h-3 text-slate-400" />
                      {isForeignTz ? `${sched.timezone} (${offsetLabel})` : offsetLabel}
                    </span>
                    {sched.leadMinutes > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <BellRing className="w-3 h-3 text-brand-secondary" />
                        Báo trước {sched.leadMinutes}p
                      </span>
                    )}
                    {!isMonthly && sched.repeatAfterMinutes > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <RotateCw className="w-3 h-3 text-brand-primary" />
                        Nhắc lại mỗi {sched.repeatAfterMinutes}p (tối đa 1g)
                      </span>
                    )}
                  </div>

                  {rem.note && (
                    <div className="text-xs text-slate-500 break-words">{rem.note}</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Monthly Completion Modal (Optional Actual Amount + Short Note) */}
      {completionModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3"
          onClick={() => setCompletionModal(null)}
        >
          <form
            onSubmit={confirmMonthlyCompletion}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-xl p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-slate-900 leading-snug">
                  Hoàn thành {formatMonthKeyLabel(completionModal.monthKey)}
                </div>
                <div className="text-xs text-slate-500 mt-0.5 truncate">
                  {completionModal.reminder.title}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCompletionModal(null)}
                aria-label="Đóng"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label
                htmlFor="monthly-complete-amount"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Số tiền thực tế (tuỳ chọn)
              </label>
              <div className="relative">
                <input
                  id="monthly-complete-amount"
                  type="text"
                  inputMode="numeric"
                  value={completionAmountInput}
                  onChange={(e) => {
                    setCompletionAmountInput(formatInputNumber(e.target.value));
                    completionVoice.clearFeedback();
                  }}
                  placeholder="VD: 2.500.000"
                  className="w-full h-11 pl-3.5 pr-12 text-sm font-bold font-mono-num bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary"
                />
                <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
                  <VoiceMoneyButton voice={completionVoice} size="sm" />
                </div>
              </div>
              <AmountSuggestionBar
                value={completionAmountInput}
                voice={completionVoice}
                exampleHint="2 triệu 500"
                onSelect={(amt) => setCompletionAmountInput(formatInputNumber(amt))}
              />
            </div>

            <div>
              <label
                htmlFor="monthly-complete-note"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Ghi chú ngắn (tuỳ chọn)
              </label>
              <input
                id="monthly-complete-note"
                type="text"
                value={completionNoteInput}
                onChange={(e) => setCompletionNoteInput(e.target.value)}
                placeholder="VD: Đã chuyển khoản SHB..."
                className="w-full h-11 px-3.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-brand-primary"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCompletionModal(null)}
                className="h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Xác nhận đã xong</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
