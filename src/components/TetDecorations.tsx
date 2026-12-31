import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { AppTheme, getTet2027Countdown, getThemeAssets, isTetTheme } from '../utils/theme';

interface TetBlossomPetalsProps {
  enabled: boolean;
  theme?: AppTheme;
}

const PETALS = [
  { left: '4%', delay: '0s', duration: '14s', size: 12, type: 'mai', drift: '28px', rot: '220deg' },
  { left: '14%', delay: '-5s', duration: '17s', size: 13, type: 'dao', drift: '-22px', rot: '-180deg' },
  { left: '25%', delay: '-9s', duration: '18s', size: 16, type: 'lixi', drift: '16px', rot: '24deg' },
  { left: '38%', delay: '-3s', duration: '19s', size: 12, type: 'dao', drift: '-26px', rot: '200deg' },
  { left: '53%', delay: '-11s', duration: '16s', size: 11, type: 'mai', drift: '24px', rot: '-240deg' },
  { left: '67%', delay: '-7s', duration: '18s', size: 13, type: 'dao', drift: '-20px', rot: '190deg' },
  { left: '79%', delay: '-2s', duration: '20s', size: 16, type: 'lixi', drift: '-18px', rot: '-26deg' },
  { left: '92%', delay: '-8s', duration: '16s', size: 12, type: 'mai', drift: '-22px', rot: '260deg' },
] as const;

export const TetBlossomPetals: React.FC<TetBlossomPetalsProps> = ({
  enabled,
  theme = 'tet-chibi' as AppTheme,
}) => {
  if (!enabled || !isTetTheme(theme)) return null;
  const isChibi = theme === 'tet-chibi';

  return (
    <div
      aria-hidden="true"
      className="tet-petals-layer pointer-events-none fixed inset-0 z-[5] overflow-hidden"
    >
      {PETALS.map((p, idx) => {
        const effectiveType = !isChibi && p.type === 'lixi' ? (idx % 2 === 0 ? 'mai' : 'dao') : p.type;
        return (
          <span
            key={idx}
            className="tet-petal"
            style={
              {
                left: p.left,
                width: `${effectiveType === 'lixi' ? p.size : Math.min(p.size, 13)}px`,
                height: `${effectiveType === 'lixi' ? p.size + 4 : Math.min(p.size, 13)}px`,
                animationDelay: p.delay,
                animationDuration: p.duration,
                '--petal-drift': p.drift,
                '--petal-rot': p.rot,
              } as React.CSSProperties
            }
          >
            {effectiveType === 'lixi' ? (
              <svg viewBox="0 0 20 26" className="w-full h-full drop-shadow-[0_2px_3px_rgba(140,21,27,0.22)]">
                <rect x="1.5" y="1.5" width="17" height="23" rx="3" fill="#D1212A" fillOpacity="0.88" stroke="#F5CC65" strokeWidth="1.2" />
                <path d="M1.5 7.5 Q10 13 18.5 7.5" fill="none" stroke="#F5CC65" strokeWidth="1.1" />
                <circle cx="10" cy="11.5" r="2.6" fill="#F5CC65" />
                <circle cx="10" cy="11.5" r="1.2" fill="#C4222A" />
              </svg>
            ) : effectiveType === 'mai' ? (
              <svg viewBox="0 0 24 24" className="w-full h-full drop-shadow-[0_1px_2px_rgba(140,21,27,0.2)]">
                <path
                  d="M12 2.5C14.1 2.5 15.2 4.8 14.3 7.6C16.9 6.6 19.5 7.4 20.1 9.4C20.7 11.4 18.8 13.4 16.1 13.3C17.8 15.6 17.7 18.4 15.9 19.6C14.1 20.8 11.9 19.4 11.1 16.9C10.3 19.4 8.1 20.8 6.3 19.6C4.5 18.4 4.4 15.6 6.1 13.3C3.4 13.4 1.5 11.4 2.1 9.4C2.7 7.4 5.3 6.6 7.9 7.6C7 4.8 8.1 2.5 10.2 2.5C10.8 2.5 11.4 2.8 11.1 3.5C11.4 2.8 11.7 2.5 12 2.5Z"
                  fill="#F5C344"
                  fillOpacity="0.88"
                />
                <circle cx="12" cy="12" r="2.1" fill="#C9770C" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-full h-full drop-shadow-[0_1px_2px_rgba(140,21,27,0.16)]">
                <path
                  d="M12 3C15.5 3.5 17 7.2 15.2 11.5C18.5 10.5 21 12.6 20 15.5C19 18.4 15.2 19 12.8 16.2C12.8 19.5 9.8 21.5 7.3 19.8C4.8 18.1 4.6 14.3 7.6 12.5C4.5 11.2 3.5 8.1 5.4 6C7.3 3.9 10.4 4.6 12 7.2C12 4.9 11.4 3 12 3Z"
                  fill="#F59BAE"
                  fillOpacity="0.84"
                />
                <circle cx="12" cy="12" r="1.9" fill="#B81D46" />
              </svg>
            )}
          </span>
        );
      })}
    </div>
  );
};

interface TetBannerProps {
  theme: AppTheme;
  onDismiss: () => void;
}

export const TetBanner: React.FC<TetBannerProps> = ({ theme, onDismiss }) => {
  const info = useMemo(() => getTet2027Countdown(new Date()), []);
  const assets = getThemeAssets(theme);
  const isChibi = theme === 'tet-chibi';

  if (isChibi) {
    return (
      <section
        aria-label="Chào mừng Tết cổ truyền Việt Nam 2027"
        className="relative overflow-hidden rounded-2xl border border-[#E6B34A]/55 bg-[#8E161C] text-[#FFF8EE] shadow-[0_12px_28px_-14px_rgba(142,22,28,0.5)]"
      >
        {/* Full illustrated storybook Chibi scene */}
        <div className="relative aspect-[16/7.4] sm:aspect-[16/4.6] w-full overflow-hidden">
          <img
            src={assets.bannerUrl}
            alt="Các bạn nhỏ múa lân, pháo hoa và bao lì xì đón Tết Đinh Mùi 2027"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-[center_58%]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#5A0A10]/88 via-[#5A0A10]/20 to-[#4A080C]/25"
          />

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Ẩn thiệp Tết"
            title="Ẩn thiệp Tết"
            className="absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-xs text-[#FFF4DC] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>

          {/* Bottom info strip over measured scrim */}
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 px-3.5 pb-3 pt-6 sm:px-5 sm:pb-3.5">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl overflow-hidden shrink-0 border border-[#FFE194]/70 shadow-md bg-[#96161D]">
                <img
                  src={assets.emblemUrl}
                  alt="Bé dê Đinh Mùi 2027"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <h2 className="font-display text-base sm:text-xl font-bold text-[#FFE59A] tracking-tight leading-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
                    {info.headline}
                  </h2>
                  <span className="text-[11px] font-semibold text-[#FFF1DC]/95 tabular-nums whitespace-nowrap">
                    {info.lunarLabel}
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-[#FFF4E6]/92 leading-snug truncate">
                  {info.subtitle}
                </p>
              </div>
            </div>

            {info.phase === 'countdown' && (
              <div className="shrink-0 text-right pl-2.5 border-l border-[#FFE194]/40">
                <div className="text-[10px] font-medium text-[#FFE59A] leading-none whitespace-nowrap">
                  Còn đến Tết
                </div>
                <div className="mt-0.5 flex items-baseline justify-end gap-1 leading-none">
                  <span className="font-display text-xl sm:text-2xl font-bold text-white tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
                    {info.daysUntilTet}
                  </span>
                  <span className="text-[11px] font-semibold text-[#FFE59A]">ngày</span>
                </div>
                <div className="mt-0.5 text-[10px] text-[#FCE6D4]/85 tabular-nums whitespace-nowrap hidden sm:block">
                  Mùng 1 · 06/02/2027
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Chào mừng Tết cổ truyền Việt Nam 2027"
      className="relative overflow-hidden rounded-2xl border border-[#D4941A]/40 bg-[#6B1116] text-[#FFF7EA] shadow-[0_10px_28px_-12px_rgba(107,17,22,0.55)]"
    >
      <img
        src={assets.bannerUrl}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-95"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#4A080C]/88 via-[#5E0E13]/72 to-[#4A080C]/84"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#F5CC65]/75 to-transparent"
      />

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Ẩn thiệp Tết"
        title="Ẩn thiệp Tết"
        className="absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full bg-black/25 hover:bg-black/45 text-[#FFF2D6]/90 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>

      <div className="relative z-[1] flex items-center gap-3.5 sm:gap-5 px-4 py-3.5 sm:px-6 sm:py-4 pr-11">
        <div className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden shrink-0 border border-[#F5CC65]/55 shadow-md bg-[#7B1117]">
          <img
            src={assets.emblemUrl}
            alt="Biểu trưng năm Đinh Mùi 2027"
            referrerPolicy="no-referrer"
            className={`w-full h-full ${assets.emblemCropClass}`}
          />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#FFE39A] tracking-tight leading-tight">
              {info.headline}
            </h2>
            <span className="text-[11px] sm:text-xs font-medium text-[#FCE6D4]/90 tabular-nums whitespace-nowrap">
              {info.lunarLabel}
            </span>
          </div>
          <p className="mt-0.5 text-xs sm:text-[13px] text-[#FFF4E6]/88 leading-snug truncate sm:whitespace-normal">
            {info.subtitle}
          </p>
        </div>

        {info.phase === 'countdown' && (
          <div className="shrink-0 text-right border-l border-[#F5CC65]/30 pl-3.5 sm:pl-5">
            <div className="text-[10px] sm:text-[11px] font-medium text-[#F5CC65]/90 leading-none whitespace-nowrap">
              Đếm ngược Tết
            </div>
            <div className="mt-1 flex items-baseline justify-end gap-1 leading-none">
              <span className="font-display text-2xl sm:text-[28px] font-bold text-white tabular-nums">
                {info.daysUntilTet}
              </span>
              <span className="text-[11px] font-semibold text-[#FFE39A]">ngày</span>
            </div>
            <div className="mt-1 text-[10px] text-[#FCE6D4]/80 tabular-nums whitespace-nowrap hidden sm:block">
              Mùng 1 · 06/02/2027
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
