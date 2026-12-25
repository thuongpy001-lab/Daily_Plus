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
} from 'lucide-react';
import { ReminderItem } from '../../types/hub';
import {
  MAX_REPEAT_AFTER_MINUTES,
  WEEKDAY_OPTIONS,
  clearReminderFiredSlots,
  closeReminderNotifications,
  downloadReminderIcs,
  getActiveSessionOccKey,
  getDefaultTimezone,
  getDismissedTodayOccKey,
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
}) => {
  const deviceTimezone = useMemo(() => getDefaultTimezone(), []);
  const initialDefaults = useMemo(() => getDefaultTimeForTz(deviceTimezone), [deviceTimezone]);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [hourInput, setHourInput] = useState(initialDefaults.hourStr);
  const [minuteInput, setMinuteInput] = useState(initialDefaults.minuteStr);
  const [period, setPeriod] = useState<'AM' | 'PM'>(initialDefaults.period);
  const [timezone, setTimezone] = useState(deviceTimezone);
  const [leadInput, setLeadInput] = useState('0');
  const [repeatAfterInput, setRepeatAfterInput] = useState('0');
  const [weekdays, setWeekdays] = useState<number[]>([initialDefaults.weekday]);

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

  const openCreate = () => {
    const defaults = getDefaultTimeForTz(deviceTimezone);
    setEditingId(null);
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
    setShowForm(true);
  };

  const openEdit = (item: ReminderItem) => {
    const sched = normalizeReminderSchedule(item);
    const t12 = to12Hour(sched.hour24, sched.minute);
    setEditingId(item.id);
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

    const repeatAfterMinutes =
      repeatAfterInput.trim() === '' ? 0 : parseInt(repeatAfterInput, 10);
    if (
      !Number.isInteger(repeatAfterMinutes) ||
      repeatAfterMinutes < 0 ||
      repeatAfterMinutes > MAX_REPEAT_AFTER_MINUTES
    ) {
      setFormError(`Số phút nhắc lại tối đa ${MAX_REPEAT_AFTER_MINUTES} phút (tự dừng sau 1 giờ).`);
      return;
    }

    if (weekdays.length === 0) {
      setFormError('Vui lòng chọn ít nhất 1 ngày trong tuần.');
      return;
    }

    setFormError(null);

    if (!pushSnapshot.configured && permStatus === 'default') {
      const res = await requestDeviceNotificationPermission();
      setPermStatus(res);
    }

    const timeStr = to24HourString(hourNum, minuteNum, period);
    const orderedWeekdays = WEEKDAY_OPTIONS.map((o) => o.value).filter((d) =>
      weekdays.includes(d)
    );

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
                timezone,
                repeat: 'weekly',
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
        timezone,
        repeat: 'weekly',
        enabled: true,
        createdAt: new Date().toISOString(),
      };
      onUpdateReminders([item, ...reminders]);
      showTempFeedback(
        pushSnapshot.status === 'ready'
          ? 'Đã tạo nhắc nhở. Bấm "Bật đẩy nền" ở trên để nhận báo khi tắt màn hình.'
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

  const restoreCurrentOccurrence = (id: string) => {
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
    showTempFeedback('Đã bật lại thông báo cho hôm nay.');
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
          <BellRing className="w-4 h-4 text-[#E85627]" />
          <span>Nhắc nhở ({activeReminders.length})</span>
        </h2>

        <button
          type="button"
          onClick={openCreate}
          className="px-3 py-1.5 bg-gradient-to-r from-[#E85627] to-[#F79A2E] text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs cursor-pointer"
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
            <Smartphone className="w-4 h-4 text-[#E85627] shrink-0 mt-0.5" />
          ) : pushSnapshot.status === 'loading' ? (
            <Loader2 className="w-4 h-4 text-slate-400 animate-spin shrink-0 mt-0.5" />
          ) : pushSnapshot.status === 'unconfigured' && permStatus === 'granted' ? (
            <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          ) : (
            <BellOff className="w-4 h-4 text-[#E85627] shrink-0 mt-0.5" />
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
                className="px-2.5 py-1.5 bg-[#FFF3EE] hover:bg-[#FFE6DC] text-[#C94218] rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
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
              className="px-3 py-1.5 bg-[#E85627] hover:bg-[#D1481C] text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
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
                  className="px-2.5 py-1.5 bg-[#E85627] text-white rounded-lg text-xs font-bold cursor-pointer disabled:opacity-60"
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
                <Send className="w-3 h-3 text-[#E85627]" />
                <span>Thử báo</span>
              </button>
            </>
          )}
        </div>
      </div>

      {feedback && (
        <div className="text-xs font-semibold text-[#C94218] bg-[#FFF3EE] border border-[#FAD4C5] rounded-xl px-3 py-2">
          {feedback}
        </div>
      )}

      {/* Create / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSave}
          noValidate
          className="bg-white rounded-2xl border border-[#FAD4C5] p-3.5 sm:p-4 space-y-3.5 shadow-xs"
        >
          {/* Title */}
          <div>
            <label
              htmlFor="reminder-title"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Tiêu đề nhắc nhở <span className="text-[#E85627]">*</span>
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
              placeholder="Ví dụ: Đóng tiền nhà, uống thuốc..."
              className="w-full h-11 px-3.5 text-sm font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-[#E85627] placeholder:font-normal placeholder:text-slate-400"
            />
          </div>

          {/* Time (HH:MM + AM/PM) & Timezone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1">
                Giờ nhắc <span className="text-[#E85627]">*</span>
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
                    className="w-full h-11 px-2 text-center text-base font-bold font-mono-num bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-[#E85627]"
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
                    className="w-full h-11 px-2 text-center text-base font-bold font-mono-num bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-[#E85627]"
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
                            ? 'bg-[#E85627] text-white shadow-2xs'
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
                className="w-full h-11 px-3 text-sm font-medium bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-[#E85627]"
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

          {/* Weekly Weekday Picker */}
          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-1.5">
              Lặp lại hằng tuần <span className="text-[#E85627]">*</span>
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
                        ? 'bg-[#E85627] border-[#E85627] text-white shadow-2xs'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {day.short}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Free Numeric Minute Inputs (No preset suggestions) */}
          <div className="grid grid-cols-2 gap-3">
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
                className="w-full h-11 px-3.5 text-sm font-semibold font-mono-num bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-[#E85627]"
              />
              <div className="mt-1 text-[11px] text-slate-500">0 = chỉ báo đúng giờ</div>
            </div>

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
                className="w-full h-11 px-3.5 text-sm font-semibold font-mono-num bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-[#E85627]"
              />
              <div className="mt-1 text-[11px] text-slate-500">
                Tối đa 60 · tự dừng sau 1 giờ
              </div>
            </div>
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
              className="w-full h-11 px-3.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-[#E85627] placeholder:text-slate-400"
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
              className="h-11 px-5 text-sm font-bold text-white bg-gradient-to-r from-[#E85627] to-[#F79A2E] hover:from-[#D1481C] hover:to-[#E5881D] rounded-xl cursor-pointer shadow-xs transition-all"
            >
              {editingId ? 'Lưu thay đổi' : 'Lưu nhắc nhở'}
            </button>
          </div>
        </form>
      )}

      {/* Reminder List */}
      {activeReminders.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
          Chưa có nhắc nhở nào. Bấm "Tạo nhắc nhở" để đặt lịch hằng tuần.
        </div>
      ) : (
        <div className="space-y-2.5">
          {activeReminders.map((rem) => {
            const sched = normalizeReminderSchedule(rem);
            const t12 = to12Hour(sched.hour24, sched.minute);
            const clockMain = `${String(t12.hour12).padStart(2, '0')}:${String(
              t12.minute
            ).padStart(2, '0')}`;
            const offsetLabel = getTimezoneShortOffset(sched.timezone, new Date(nowTick));
            const nextPush = rem.enabled ? getNextPushInfo(rem, nowTick) : null;
            const countdownLabel = !rem.enabled
              ? 'Đang tắt'
              : nextPush
              ? getNextPushLabel(nextPush, nowTick)
              : 'Chưa chọn ngày';
            const inRepeatWindow = Boolean(rem.enabled && nextPush?.kind === 'repeat');
            const activeOccKey = getActiveSessionOccKey(rem, nowTick);
            const dismissedTodayOccKey = getDismissedTodayOccKey(rem, nowTick);
            const isForeignTz = sched.timezone !== deviceTimezone;

            return (
              <div
                key={rem.id}
                className={`bg-white rounded-xl border p-3.5 shadow-2xs transition-opacity space-y-2 ${
                  !rem.enabled
                    ? 'border-slate-200/70 opacity-60'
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
                    <span className="text-xs font-bold text-[#E85627]">{t12.period}</span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {activeOccKey ? (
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
                          className="w-7 h-7 inline-flex items-center justify-center rounded-full border border-slate-200 bg-white text-slate-400 hover:text-[#E85627] hover:border-[#FAD4C5] hover:bg-[#FFF3EE] cursor-pointer transition-colors shrink-0"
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
                        rem.enabled ? 'bg-[#E85627]' : 'bg-slate-300'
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

                {/* Row 2: Live Countdown Badge + Action Icons aligned straight below switch */}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold font-mono-num truncate ${
                      !rem.enabled
                        ? 'bg-slate-100 text-slate-500'
                        : !nextPush
                        ? 'bg-slate-100 text-slate-500'
                        : nextPush.kind === 'repeat'
                        ? 'bg-rose-100 text-rose-700'
                        : nextPush.kind === 'pre'
                        ? 'bg-amber-50 text-amber-800'
                        : 'bg-[#FFF3EE] text-[#C94218]'
                    }`}
                  >
                    {countdownLabel}
                  </span>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => downloadReminderIcs(rem)}
                      className="p-1.5 text-slate-400 hover:text-[#E85627] cursor-pointer rounded-lg hover:bg-[#FFF3EE]"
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

                  {/* Weekday Strip */}
                  <div className="flex items-center gap-1 flex-wrap">
                    {WEEKDAY_OPTIONS.map((day) => {
                      const active = sched.weekdays.includes(day.value);
                      return (
                        <span
                          key={day.value}
                          className={`w-6 h-6 inline-flex items-center justify-center rounded-md text-[10px] font-bold ${
                            active
                              ? 'bg-[#FFF3EE] text-[#C94218]'
                              : 'text-slate-300 bg-slate-50'
                          }`}
                        >
                          {day.short}
                        </span>
                      );
                    })}
                  </div>

                  {/* Schedule Details */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1 font-mono-num">
                      <Globe className="w-3 h-3 text-slate-400" />
                      {isForeignTz ? `${sched.timezone} (${offsetLabel})` : offsetLabel}
                    </span>
                    {sched.leadMinutes > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <BellRing className="w-3 h-3 text-[#F79A2E]" />
                        Báo trước {sched.leadMinutes}p
                      </span>
                    )}
                    {sched.repeatAfterMinutes > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <RotateCw className="w-3 h-3 text-[#E85627]" />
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
    </div>
  );
};
