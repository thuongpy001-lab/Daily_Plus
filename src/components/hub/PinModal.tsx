import React, { useState } from 'react';
import { Lock, X, Delete } from 'lucide-react';
import { ModalPortal } from '../FormActionBar';

interface PinModalProps {
  title: string;
  subtitle?: string;
  onConfirm: (pin: string) => boolean | void;
  onClose: () => void;
}

export const PinModal: React.FC<PinModalProps> = ({
  title,
  subtitle,
  onConfirm,
  onClose,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleDigit = (digit: string) => {
    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setError(null);
    if (next.length === 4) {
      setTimeout(() => {
        const res = onConfirm(next);
        if (res === false) {
          setError('Mã PIN chưa đúng. Thử lại nhé!');
          setPin('');
        }
      }, 120);
    }
  };

  const handleBackspace = () => {
    setPin((prev) => prev.slice(0, -1));
    setError(null);
  };

  return (
    <ModalPortal>
    <div
      className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl max-w-xs w-full p-5 shadow-2xl border border-slate-200 space-y-4"
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-brand-soft text-brand-primary border border-brand-border flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">{title}</h3>
              {subtitle && <p className="text-[11px] text-slate-500">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4 PIN dots */}
        <div className="flex items-center justify-center gap-3 py-2">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`w-3.5 h-3.5 rounded-full border-2 transition-all ${
                idx < pin.length
                  ? 'bg-brand-primary border-brand-primary scale-110'
                  : 'border-slate-300 bg-slate-50'
              }`}
            />
          ))}
        </div>

        {error && (
          <div className="text-center text-xs font-medium text-rose-600">{error}</div>
        )}

        {/* iPhone-style keypad */}
        <div className="grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="h-12 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-base font-bold text-slate-900 font-mono transition-all cursor-pointer"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={onClose}
            className="h-12 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-12 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-base font-bold text-slate-900 font-mono transition-all cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Xóa số"
            className="h-12 rounded-xl flex items-center justify-center text-slate-600 hover:bg-slate-100 active:scale-95 cursor-pointer"
          >
            <Delete className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
};
