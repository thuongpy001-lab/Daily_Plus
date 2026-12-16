import React from 'react';
import { Bell, CheckCheck, Trash2, Volume2, X } from 'lucide-react';
import { AppNotification } from '../../types/hub';
import { playIphoneTing } from '../../utils/hubStorage';

interface NotificationModalProps {
  notifications: AppNotification[];
  soundEnabled: boolean;
  onToggleSound: () => void;
  onMarkAllRead: () => void;
  onDeleteOne: (id: string) => void;
  onClearAll: () => void;
  onClose: () => void;
}

export const NotificationModal: React.FC<NotificationModalProps> = ({
  notifications,
  soundEnabled,
  onToggleSound,
  onMarkAllRead,
  onDeleteOne,
  onClearAll,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white rounded-t-3xl sm:rounded-2xl max-w-md w-full p-4 space-y-3 shadow-2xl border border-slate-200 max-h-[82vh] flex flex-col">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#E85627]" />
            <h3 className="text-sm font-bold text-slate-900">
              Thông báo ({notifications.length}/30)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sound toggle & Ting test */}
        <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs">
          <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={soundEnabled}
              onChange={onToggleSound}
              className="accent-[#E85627]"
            />
            <span>Âm báo ting iPhone</span>
          </label>
          <button
            type="button"
            onClick={() => playIphoneTing()}
            className="px-2.5 py-1 bg-[#FFF3EE] text-[#E85627] rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Thử ting</span>
          </button>
        </div>

        {notifications.length > 0 && (
          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={onMarkAllRead}
              className="text-[#E85627] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Đã đọc hết
            </button>
            <button
              type="button"
              onClick={onClearAll}
              className="text-rose-600 font-semibold cursor-pointer"
            >
              Xóa tất cả
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-2">
          {notifications.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Chưa có thông báo nào trong 7 ngày qua.
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-2.5 rounded-xl border flex items-start justify-between gap-2 ${
                  n.read
                    ? 'bg-slate-50 border-slate-200'
                    : 'bg-[#FFF3EE] border-[#FAD4C5]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900">{n.title}</div>
                  {n.body && <div className="text-[11px] text-slate-600 mt-0.5">{n.body}</div>}
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteOne(n.id)}
                  className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
