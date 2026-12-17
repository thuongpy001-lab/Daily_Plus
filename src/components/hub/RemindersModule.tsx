import React, { useState, useEffect } from 'react';
import {
  BellRing,
  Plus,
  Clock,
  Repeat,
  Trash2,
  Edit3,
  CalendarPlus,
  CheckCircle2,
  BellOff,
  Send,
  AlertTriangle,
} from 'lucide-react';
import { ReminderItem, ReminderRepeat } from '../../types/hub';
import {
  REPEAT_LABELS,
  LEAD_TIME_OPTIONS,
  formatLocalDateTimeInput,
  formatReminderDisplay,
  formatRelativeCountdown,
  getScheduledTimestamp,
  requestDeviceNotificationPermission,
  sendLockScreenNotification,
  downloadReminderIcs,
} from '../../utils/reminders';
import { DateTimePickerField } from '../DateTimePickerField';

interface RemindersModuleProps {
  reminders: ReminderItem[];
  onUpdateReminders: (reminders: ReminderItem[]) => void;
}

export const RemindersModule: React.FC<RemindersModuleProps> = ({
  reminders,
  onUpdateReminders,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [remindAt, setRemindAt] = useState(() => {
    const d = new Date(Date.now() + 60 * 60_000);
    d.setSeconds(0, 0);
    return formatLocalDateTimeInput(d);
  });
  const [leadMinutes, setLeadMinutes] = useState<number>(10);
  const [repeat, setRepeat] = useState<ReminderRepeat>('none');
  const [permStatus, setPermStatus] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const activeReminders = reminders
    .filter((r) => !r.deletedAt)
    .sort((a, b) => {
      if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
      return getScheduledTimestamp(a.remindAt) - getScheduledTimestamp(b.remindAt);
    });

  const resetForm = () => {
    const nextHour = new Date(Date.now() + 60 * 60_000);
    nextHour.setSeconds(0, 0);
    setEditingId(null);
    setTitle('');
    setNote('');
    setRemindAt(formatLocalDateTimeInput(nextHour));
    setLeadMinutes(10);
    setRepeat('none');
    setFormError(null);
    setShowForm(false);
  };

  const openCreate = () => {
    resetForm();
    setShowForm(true);
  };

  const openEdit = (item: ReminderItem) => {
    setEditingId(item.id);
    setTitle(item.title);
    setNote(item.note || '');
    setRemindAt(item.remindAt);
    setLeadMinutes(item.leadMinutes);
    setRepeat(item.repeat);
    setFormError(null);
    setShowForm(true);
  };

  const showTempFeedback = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 3000);
  };

  const handleRequestPermission = async () => {
    const res = await requestDeviceNotificationPermission();
    setPermStatus(res);
    if (res === 'granted') {
      showTempFeedback('Đã bật thông báo đẩy lên màn hình khóa thiết bị!');
    } else if (res === 'denied') {
      showTempFeedback('Quyền thông báo đang bị chặn. Hãy bật lại trong Cài đặt trình duyệt.');
    } else if (res === 'unsupported') {
      showTempFeedback('Hãy thêm web ra Màn hình chính (iPhone Safari) để nhận thông báo đẩy.');
    }
  };

  const handleTestPush = async () => {
    let perm = permStatus;
    if (perm !== 'granted') {
      perm = await requestDeviceNotificationPermission();
      setPermStatus(perm);
    }
    if (perm !== 'granted') {
      showTempFeedback('Cần cấp quyền thông báo hoặc mở từ icon Màn hình chính trên iPhone.');
      return;
    }
    const ok = await sendLockScreenNotification(
      '⏰ Nhắc nhở thử nghiệm',
      'Thông báo đẩy lên màn hình khóa đã sẵn sàng!',
      'test_reminder_push'
    );
    showTempFeedback(
      ok
        ? 'Đã gửi thông báo đẩy kiểm tra lên thiết bị!'
        : 'Không thể gửi thông báo trên trình duyệt này.'
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Vui lòng nhập tiêu đề nhắc nhở.');
      return;
    }
    if (!remindAt) {
      setFormError('Vui lòng chọn thời gian nhắc nhở.');
      return;
    }
    setFormError(null);

    if (permStatus === 'default') {
      const res = await requestDeviceNotificationPermission();
      setPermStatus(res);
    }

    if (editingId) {
      onUpdateReminders(
        reminders.map((r) =>
          r.id === editingId
            ? {
                ...r,
                title: title.trim(),
                note: note.trim() || undefined,
                remindAt,
                leadMinutes,
                repeat,
                lastNotifiedFor: r.remindAt !== remindAt ? undefined : r.lastNotifiedFor,
              }
            : r
        )
      );
      showTempFeedback('Đã cập nhật nhắc nhở');
    } else {
      const item: ReminderItem = {
        id: 'rem_' + Date.now(),
        title: title.trim(),
        note: note.trim() || undefined,
        remindAt,
        leadMinutes,
        repeat,
        enabled: true,
        createdAt: new Date().toISOString(),
      };
      onUpdateReminders([item, ...reminders]);
      showTempFeedback('Đã tạo nhắc nhở mới');
    }
    resetForm();
  };

  const toggleEnabled = (id: string) => {
    onUpdateReminders(
      reminders.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
    );
  };

  const softDelete = (id: string) => {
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

      {/* Device Lock Screen Push Status Banner */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
        <div className="flex items-center gap-2 min-w-0">
          {permStatus === 'granted' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <BellOff className="w-4 h-4 text-[#E85627] shrink-0" />
          )}
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-800">
              {permStatus === 'granted'
                ? 'Thông báo màn hình khóa đang bật'
                : permStatus === 'denied'
                ? 'Thông báo đang bị chặn trên trình duyệt'
                : 'Bật thông báo đẩy ra màn hình khóa'}
            </div>
            <div className="text-[11px] text-slate-500">
              {permStatus === 'granted'
                ? 'Tự động đẩy thông báo khi gần đến giờ hẹn.'
                : 'Cấp quyền hoặc thêm ra Màn hình chính để nhận thông báo đẩy.'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {permStatus !== 'granted' && (
            <button
              type="button"
              onClick={handleRequestPermission}
              className="px-2.5 py-1.5 bg-[#E85627] text-white rounded-lg text-xs font-bold cursor-pointer"
            >
              Bật ngay
            </button>
          )}
          <button
            type="button"
            onClick={handleTestPush}
            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Send className="w-3 h-3 text-[#E85627]" />
            <span>Thử đẩy</span>
          </button>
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
          className="bg-white rounded-2xl border border-[#FAD4C5] p-3.5 sm:p-4 space-y-3 shadow-xs"
        >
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
              placeholder="Nhập tiêu đề..."
              className="w-full h-11 px-3.5 text-sm font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-[#E85627] placeholder:font-normal placeholder:text-slate-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <DateTimePickerField
              id="reminder-datetime"
              label="Thời gian"
              required
              mode="datetime"
              value={remindAt}
              onChange={(val) => {
                setRemindAt(val);
                if (formError) setFormError(null);
              }}
              hasError={Boolean(formError && !remindAt)}
              placeholder="Chọn ngày giờ..."
            />

            <div>
              <label
                htmlFor="reminder-lead"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Báo trước
              </label>
              <select
                id="reminder-lead"
                value={leadMinutes}
                onChange={(e) => setLeadMinutes(Number(e.target.value))}
                className="w-full h-11 px-3.5 text-sm font-medium bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-[#E85627]"
              >
                {LEAD_TIME_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="reminder-repeat"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Lặp lại
              </label>
              <select
                id="reminder-repeat"
                value={repeat}
                onChange={(e) => setRepeat(e.target.value as ReminderRepeat)}
                className="w-full h-11 px-3.5 text-sm font-medium bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-[#E85627]"
              >
                <option value="none">Không lặp</option>
                <option value="weekly">1 tuần (Hằng tuần)</option>
                <option value="monthly">1 tháng (Hằng tháng)</option>
                <option value="yearly">1 năm (Hằng năm)</option>
              </select>
            </div>
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú thêm..."
            className="w-full h-11 px-3.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-[#E85627] placeholder:text-slate-400"
          />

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
          Chưa có nhắc nhở nào. Bấm "Tạo nhắc nhở" để đặt lịch đẩy thông báo tự động.
        </div>
      ) : (
        <div className="space-y-2.5">
          {activeReminders.map((rem) => {
            const countdown = formatRelativeCountdown(rem.remindAt, nowTick);
            const isOverdue = getScheduledTimestamp(rem.remindAt) < nowTick;
            return (
              <div
                key={rem.id}
                className={`bg-white rounded-xl border p-3.5 flex items-start justify-between gap-3 shadow-2xs transition-opacity ${
                  rem.enabled ? 'border-slate-200' : 'border-slate-200/70 opacity-60'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-slate-900 break-words">
                      {rem.title}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        !rem.enabled
                          ? 'bg-slate-100 text-slate-500'
                          : isOverdue
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-[#FFF3EE] text-[#C94218]'
                      }`}
                    >
                      {rem.enabled ? countdown : 'Đang tắt'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1 font-mono-num font-semibold text-slate-800">
                      <Clock className="w-3 h-3 text-[#E85627]" />
                      {formatReminderDisplay(rem.remindAt)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <BellRing className="w-3 h-3 text-[#F79A2E]" />
                      {rem.leadMinutes > 0 ? `Báo trước ${rem.leadMinutes} phút` : 'Báo đúng giờ'}
                    </span>
                    {rem.repeat !== 'none' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 font-semibold text-[10px]">
                        <Repeat className="w-2.5 h-2.5" />
                        {REPEAT_LABELS[rem.repeat]}
                      </span>
                    )}
                  </div>

                  {rem.note && (
                    <div className="text-xs text-slate-500 break-words">{rem.note}</div>
                  )}
                </div>

                {/* Controls */}
                <div className="flex flex-col items-end gap-2 shrink-0">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={rem.enabled}
                    onClick={() => toggleEnabled(rem.id)}
                    title={rem.enabled ? 'Tắt nhắc nhở' : 'Bật nhắc nhở'}
                    className={`w-10 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                      rem.enabled ? 'bg-[#E85627]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                        rem.enabled ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => downloadReminderIcs(rem)}
                      className="p-1 text-slate-400 hover:text-[#E85627] cursor-pointer"
                      title="Lưu vào Lịch thiết bị (.ics) để báo màn hình khóa"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(rem)}
                      className="p-1 text-slate-400 hover:text-slate-800 cursor-pointer"
                      title="Sửa"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => softDelete(rem.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      title="Xóa vào Thùng rác"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
