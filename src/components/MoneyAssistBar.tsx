import React, { useMemo } from 'react';
import { Mic, MicOff, AlertCircle } from 'lucide-react';
import { formatInputNumber } from '../utils/formatters';
import { getAmountSuggestions } from '../utils/voiceNumberParser';
import { VoiceMoneyController } from '../hooks/useVoiceMoneyInput';

interface VoiceMoneyButtonProps {
  voice: VoiceMoneyController;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export const VoiceMoneyButton: React.FC<VoiceMoneyButtonProps> = ({
  voice,
  size = 'sm',
  className = '',
}) => {
  const sizeClass =
    size === 'xs'
      ? 'w-7 h-7 rounded-lg'
      : size === 'md'
      ? 'w-9 h-9 rounded-md'
      : 'w-8 h-8 rounded-lg';
  const iconClass = size === 'xs' ? 'w-3.5 h-3.5' : 'w-4 h-4';

  return (
    <button
      type="button"
      onClick={voice.toggle}
      aria-label={voice.isListening ? 'Dừng nhập bằng giọng nói' : 'Nhập số tiền bằng giọng nói'}
      title={voice.isListening ? 'Bấm để dừng nghe' : 'Nhập số tiền bằng giọng nói'}
      className={`shrink-0 flex items-center justify-center transition-all cursor-pointer ${sizeClass} ${
        voice.isListening
          ? 'bg-brand-primary text-white shadow-sm animate-pulse'
          : 'bg-brand-soft hover:bg-brand-soft-hover text-brand-primary border border-brand-border/90'
      } ${className}`}
    >
      {voice.isListening ? (
        <MicOff className={iconClass} />
      ) : (
        <Mic className={iconClass} />
      )}
    </button>
  );
};

interface AmountSuggestionBarProps {
  value: string | number;
  onSelect: (amount: number) => void;
  voice?: VoiceMoneyController;
  maxCount?: number;
  maxValue?: number;
  exampleHint?: string;
  showVoiceFeedback?: boolean;
  className?: string;
}

export const AmountSuggestionBar: React.FC<AmountSuggestionBarProps> = ({
  value,
  onSelect,
  voice,
  maxCount = 4,
  maxValue = 500_000_000,
  exampleHint = '4 triệu',
  showVoiceFeedback = true,
  className = '',
}) => {
  const suggestions = useMemo(
    () => getAmountSuggestions(value, { maxCount, maxValue }),
    [value, maxCount, maxValue]
  );

  const hasFeedback =
    showVoiceFeedback && voice && (voice.isListening || voice.error || voice.transcript);

  if (suggestions.length === 0 && !hasFeedback) return null;

  return (
    <div className={`mt-1.5 space-y-1 ${className}`}>
      {suggestions.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-1"
          role="group"
          aria-label="Gợi ý số tiền"
        >
          {suggestions.map((amt) => (
            <button
              key={amt}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onSelect(amt);
                voice?.clearFeedback();
              }}
              className="h-6 px-2 rounded-md text-[11px] font-semibold font-mono-num tabular-nums bg-brand-soft hover:bg-brand-soft-hover active:scale-95 text-brand-deep border border-brand-border/80 transition-all cursor-pointer whitespace-nowrap"
            >
              {formatInputNumber(amt)}
            </button>
          ))}
        </div>
      )}

      {showVoiceFeedback && voice?.isListening && (
        <div className="text-[11px] font-medium text-brand-deep bg-[#FFF8EB] border border-[#FDE2B8] rounded-md px-2 py-0.5 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-brand-primary animate-ping shrink-0" />
          <span className="truncate">
            {voice.transcript
              ? `Đang nghe: "${voice.transcript}"`
              : `Đang nghe... (VD: "${exampleHint}")`}
          </span>
        </div>
      )}

      {showVoiceFeedback && voice && !voice.isListening && voice.transcript && !voice.error && (
        <div className="text-[11px] font-medium text-slate-600 bg-slate-100/80 border border-slate-200 rounded-md px-2 py-0.5 flex items-center gap-1.5">
          <Mic className="w-3 h-3 shrink-0 text-brand-primary" />
          <span className="truncate">
            Đã nghe: <strong className="text-slate-800">{voice.transcript}</strong>
          </span>
        </div>
      )}

      {showVoiceFeedback && voice?.error && (
        <div className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-2 py-0.5 flex items-center gap-1.5">
          <AlertCircle className="w-3 h-3 shrink-0 text-rose-500" />
          <span>{voice.error}</span>
        </div>
      )}
    </div>
  );
};
