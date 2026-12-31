import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import {
  TET_NORTH_BUDGET_BANNER_URL,
  TET_NORTH_HISTORY_BANNER_URL,
  TET_NORTH_HUB_BANNER_URL,
  TET_NORTH_SETTINGS_BANNER_URL,
} from '../constants';
import { AppTheme, getTet2027Countdown, getThemeAssets, isTetTheme } from '../utils/theme';

interface TetBlossomPetalsProps {
  enabled: boolean;
  theme?: AppTheme;
}

const PETALS = [
  { left: '4%', delay: '0s', duration: '15s', size: 13, type: 'dao', drift: '26px', rot: '210deg' },
  { left: '15%', delay: '-5s', duration: '17s', size: 13, type: 'dao', drift: '-20px', rot: '-185deg' },
  { left: '26%', delay: '-9s', duration: '19s', size: 15, type: 'lixi', drift: '16px', rot: '22deg' },
  { left: '39%', delay: '-3s', duration: '18s', size: 12, type: 'dao', drift: '-26px', rot: '200deg' },
  { left: '53%', delay: '-11s', duration: '16s', size: 11, type: 'mai', drift: '22px', rot: '-230deg' },
  { left: '66%', delay: '-7s', duration: '18s', size: 14, type: 'dao', drift: '-18px', rot: '195deg' },
  { left: '78%', delay: '-2s', duration: '20s', size: 15, type: 'lixi', drift: '-16px', rot: '-24deg' },
  { left: '90%', delay: '-8s', duration: '16s', size: 12, type: 'dao', drift: '-22px', rot: '240deg' },
] as const;

/** Custom crisp inline SVG for square green Northern Vietnamese bánh chưng */
const BanhChungMark: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <rect x="3" y="6" width="26" height="20" rx="3.5" fill="#2E7D4A" stroke="#1E5631" strokeWidth="1.2" />
    <path d="M3 16H29M11 6V26M21 6V26" stroke="#EED9A2" strokeWidth="2.1" />
    <path d="M16 6V26" stroke="#D9BF7C" strokeWidth="1" opacity="0.65" />
    <rect x="4.5" y="7.5" width="23" height="17" rx="2.5" fill="none" stroke="#53A86E" strokeWidth="0.7" opacity="0.55" />
  </svg>
);

/** Custom crisp inline SVG for Northern Vietnamese Nhật Tân pink peach blossom */
const HoaDaoMark: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <g transform="translate(16 16)">
      <circle cx="0" cy="-6.8" r="4.8" fill="#F48FB1" />
      <circle cx="6.5" cy="-2.1" r="4.8" fill="#F8A8C2" />
      <circle cx="4" cy="5.5" r="4.8" fill="#F48FB1" />
      <circle cx="-4" cy="5.5" r="4.8" fill="#F8A8C2" />
      <circle cx="-6.5" cy="-2.1" r="4.8" fill="#F48FB1" />
      <circle cx="0" cy="0" r="3" fill="#B81D46" />
      <circle cx="-1.5" cy="-1.2" r="0.9" fill="#FFE082" />
      <circle cx="1.6" cy="-1" r="0.9" fill="#FFE082" />
      <circle cx="0" cy="1.8" r="0.9" fill="#FFE082" />
    </g>
  </svg>
);

/** Custom crisp inline SVG for Northern Vietnamese miniature kumquat (quất vàng) */
const CayQuatMark: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <ellipse cx="11" cy="10" rx="5.5" ry="2.8" transform="rotate(-32 11 10)" fill="#2E7D4A" />
    <ellipse cx="21" cy="9.5" rx="5" ry="2.6" transform="rotate(28 21 9.5)" fill="#3F915B" />
    <path d="M16 10 V14" stroke="#6D4C2F" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="16" cy="20" r="8.2" fill="#F2911B" />
    <circle cx="13.5" cy="17.2" r="2.1" fill="#FFD27A" opacity="0.72" />
    <circle cx="16" cy="20" r="8.2" fill="none" stroke="#C96A0A" strokeWidth="0.9" opacity="0.5" />
  </svg>
);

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
        const effectiveType =
          !isChibi && p.type === 'lixi' ? (idx % 2 === 0 ? 'dao' : 'mai') : p.type;
        return (
          <span
            key={idx}
            className="tet-petal"
            style={
              {
                left: p.left,
                width: `${effectiveType === 'lixi' ? p.size : Math.min(p.size, 14)}px`,
                height: `${effectiveType === 'lixi' ? p.size + 4 : Math.min(p.size, 14)}px`,
                animationDelay: p.delay,
                animationDuration: p.duration,
                '--petal-drift': p.drift,
                '--petal-rot': p.rot,
              } as React.CSSProperties
            }
          >
            {effectiveType === 'lixi' ? (
              <svg viewBox="0 0 20 26" className="w-full h-full drop-shadow-[0_2px_3px_rgba(140,21,27,0.22)]">
                <rect x="1.5" y="1.5" width="17" height="23" rx="3" fill="#D1212A" fillOpacity="0.86" stroke="#F5CC65" strokeWidth="1.2" />
                <path d="M1.5 7.5 Q10 13 18.5 7.5" fill="none" stroke="#F5CC65" strokeWidth="1.1" />
                <circle cx="10" cy="11.5" r="2.6" fill="#F5CC65" />
                <circle cx="10" cy="11.5" r="1.2" fill="#C4222A" />
              </svg>
            ) : effectiveType === 'mai' ? (
              <svg viewBox="0 0 24 24" className="w-full h-full drop-shadow-[0_1px_2px_rgba(140,21,27,0.18)]">
                <path
                  d="M12 2.5C14.1 2.5 15.2 4.8 14.3 7.6C16.9 6.6 19.5 7.4 20.1 9.4C20.7 11.4 18.8 13.4 16.1 13.3C17.8 15.6 17.7 18.4 15.9 19.6C14.1 20.8 11.9 19.4 11.1 16.9C10.3 19.4 8.1 20.8 6.3 19.6C4.5 18.4 4.4 15.6 6.1 13.3C3.4 13.4 1.5 11.4 2.1 9.4C2.7 7.4 5.3 6.6 7.9 7.6C7 4.8 8.1 2.5 10.2 2.5C10.8 2.5 11.4 2.8 11.1 3.5C11.4 2.8 11.7 2.5 12 2.5Z"
                  fill="#F5C344"
                  fillOpacity="0.86"
                />
                <circle cx="12" cy="12" r="2.1" fill="#C9770C" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-full h-full drop-shadow-[0_1px_2px_rgba(184,29,70,0.16)]">
                <path
                  d="M12 3C15.5 3.5 17 7.2 15.2 11.5C18.5 10.5 21 12.6 20 15.5C19 18.4 15.2 19 12.8 16.2C12.8 19.5 9.8 21.5 7.3 19.8C4.8 18.1 4.6 14.3 7.6 12.5C4.5 11.2 3.5 8.1 5.4 6C7.3 3.9 10.4 4.6 12 7.2C12 4.9 11.4 3 12 3Z"
                  fill="#F48FB1"
                  fillOpacity="0.88"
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

/** Subtle fixed Northern Vietnamese corner branches (cây đào top-left, cây quất bottom-right) behind page cards */
export const TetCornerMotifs: React.FC<{ theme?: AppTheme }> = ({
  theme = 'tet-chibi' as AppTheme,
}) => {
  if (!isTetTheme(theme)) return null;
  const isChibi = theme === 'tet-chibi';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[1] overflow-hidden"
    >
      {/* Top-left arching Nhật Tân pink peach blossom branch */}
      <svg
        viewBox="0 0 260 220"
        className={`absolute -left-4 top-12 sm:top-14 w-36 sm:w-56 md:w-64 h-auto ${
          isChibi ? 'opacity-[0.26] sm:opacity-[0.34]' : 'opacity-[0.2] sm:opacity-[0.28]'
        }`}
        fill="none"
      >
        <path d="M-8 18 C44 48, 86 28, 148 72 C176 92, 198 86, 224 108" stroke="#6E3B2B" strokeWidth="4.2" strokeLinecap="round" />
        <path d="M72 44 C82 78, 98 106, 128 134" stroke="#6E3B2B" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M126 60 C142 36, 162 24, 186 18" stroke="#6E3B2B" strokeWidth="2" strokeLinecap="round" />
        {/* Hoa đào blossoms */}
        {[
          { x: 46, y: 36, s: 1.05 },
          { x: 96, y: 48, s: 0.92 },
          { x: 146, y: 72, s: 1.1 },
          { x: 178, y: 22, s: 0.85 },
          { x: 118, y: 122, s: 0.88 },
          { x: 204, y: 98, s: 0.78 },
          { x: 84, y: 92, s: 0.7 },
        ].map((f, i) => (
          <g key={i} transform={`translate(${f.x} ${f.y}) scale(${f.s})`}>
            <circle cx="0" cy="-7" r="5.2" fill="#F48FB1" />
            <circle cx="6.7" cy="-2.2" r="5.2" fill="#F9B4CA" />
            <circle cx="4.1" cy="5.7" r="5.2" fill="#F48FB1" />
            <circle cx="-4.1" cy="5.7" r="5.2" fill="#F9B4CA" />
            <circle cx="-6.7" cy="-2.2" r="5.2" fill="#F48FB1" />
            <circle cx="0" cy="0" r="2.8" fill="#AD1457" />
            <circle cx="-1" cy="-1" r="0.9" fill="#FFE082" />
            <circle cx="1.2" cy="0.8" r="0.9" fill="#FFE082" />
          </g>
        ))}
        {/* Small buds */}
        <circle cx="222" cy="108" r="3.4" fill="#EC407A" />
        <circle cx="162" cy="34" r="3" fill="#F48FB1" />
        <ellipse cx="62" cy="28" rx="6" ry="2.8" transform="rotate(-35 62 28)" fill="#4D945E" />
        <ellipse cx="160" cy="60" rx="6" ry="2.6" transform="rotate(24 160 60)" fill="#3F8550" />
      </svg>

      {/* Bottom-right lush miniature Northern Vietnamese kumquat sprig (cây quất) */}
      <svg
        viewBox="0 0 220 220"
        className={`hidden sm:block absolute -right-4 bottom-8 w-44 md:w-56 h-auto ${
          isChibi ? 'opacity-[0.28]' : 'opacity-[0.22]'
        }`}
        fill="none"
      >
        <path d="M226 196 C188 172, 162 152, 134 114 C118 92, 102 82, 86 68" stroke="#5E3A24" strokeWidth="4" strokeLinecap="round" />
        <path d="M168 158 C132 162, 104 164, 78 156" stroke="#5E3A24" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M148 134 C156 106, 174 84, 198 68" stroke="#5E3A24" strokeWidth="2.2" strokeLinecap="round" />
        {/* Deep green citrus leaves */}
        <ellipse cx="176" cy="116" rx="14" ry="6.2" transform="rotate(-32 176 116)" fill="#2E7D4A" />
        <ellipse cx="122" cy="96" rx="13" ry="5.8" transform="rotate(24 122 96)" fill="#3D8F58" />
        <ellipse cx="102" cy="144" rx="12.5" ry="5.5" transform="rotate(-18 102 144)" fill="#2E7D4A" />
        <ellipse cx="152" cy="176" rx="12" ry="5.4" transform="rotate(14 152 176)" fill="#3D8F58" />
        <ellipse cx="192" cy="88" rx="11" ry="5" transform="rotate(-48 192 88)" fill="#256B3E" />
        {/* Bright orange-gold kumquats */}
        {[
          { x: 148, y: 122, r: 10 },
          { x: 124, y: 148, r: 9.2 },
          { x: 178, y: 146, r: 10.5 },
          { x: 162, y: 84, r: 8.8 },
          { x: 96, y: 112, r: 8.4 },
          { x: 196, y: 116, r: 8.6 },
        ].map((q, i) => (
          <g key={i}>
            <circle cx={q.x} cy={q.y} r={q.r} fill="#F2911B" />
            <circle cx={q.x - q.r * 0.28} cy={q.y - q.r * 0.28} r={q.r * 0.25} fill="#FFD580" opacity="0.72" />
          </g>
        ))}
      </svg>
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

export type TetSectionVariant = 'budget' | 'hub' | 'settings' | 'history';

const SECTION_META: Record<
  TetSectionVariant,
  {
    imageUrl: string;
    imgClass: string;
    alt: string;
    title: string;
    subtitle: string;
  }
> = {
  budget: {
    imageUrl: TET_NORTH_BUDGET_BANNER_URL,
    imgClass: 'object-cover object-[center_40%] scale-[1.09]',
    alt: 'Bánh chưng xanh trên mâm sơn mài, cành đào Nhật Tân và cây quất cảnh Tết miền Bắc',
    title: 'Sắm Tết Đủ Đầy',
    subtitle: 'Bánh chưng xanh · Đào Nhật Tân · Quất vàng đón lộc',
  },
  hub: {
    imageUrl: TET_NORTH_HUB_BANNER_URL,
    imgClass: 'object-cover object-[center_50%]',
    alt: 'Góc nhà đón Tết với cây đào, bánh chưng, ấm trà và cây quất',
    title: 'Tết Đến Rồi, Vui Thôi!',
    subtitle: 'Ghi chú xinh xẻo · Chẳng lo quên việc đón xuân',
  },
  settings: {
    imageUrl: TET_NORTH_SETTINGS_BANNER_URL,
    imgClass: 'object-cover object-[center_46%]',
    alt: 'Sân nhà ngày Tết với cây đào, cây quất và mẹt bánh chưng xanh',
    title: 'Tết Này Ví Dày, Cười Cả Năm',
    subtitle: 'Bánh chưng, đào thắm, quất vàng · Chỉnh theo ý mình',
  },
  history: {
    imageUrl: TET_NORTH_HISTORY_BANNER_URL,
    imgClass: 'object-cover object-[center_58%]',
    alt: 'Cành hoa đào phai, cặp bánh chưng và chậu quất Tết',
    title: 'Sổ Xuân Đinh Mùi',
    subtitle: 'Lưu giữ từng khoản chia quỹ an khang đầu năm',
  },
};

interface TetSectionBannerProps {
  variant: TetSectionVariant;
  theme: AppTheme;
  onDismiss: () => void;
}

export const TetSectionBanner: React.FC<TetSectionBannerProps> = ({
  variant,
  theme,
  onDismiss,
}) => {
  const info = useMemo(() => getTet2027Countdown(new Date()), []);
  if (!isTetTheme(theme)) return null;
  const meta = SECTION_META[variant];

  return (
    <section
      aria-label={meta.title}
      className="relative overflow-hidden rounded-2xl border border-[#E6B34A]/50 bg-gradient-to-br from-[#6B1116] via-[#8E161C] to-[#2E5E3E] text-[#FFF8EE] shadow-[0_10px_24px_-14px_rgba(107,17,22,0.5)]"
    >
      <div className="relative h-[112px] sm:h-[136px] w-full overflow-hidden">
        {/* Background illustration with CSS gradient fallback behind it */}
        <img
          src={meta.imageUrl}
          alt={meta.alt}
          referrerPolicy="no-referrer"
          className={`w-full h-full ${meta.imgClass}`}
        />
        {/* Measured contrast scrim so foreground copy stays crystal clear */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#4A080D]/90 via-[#4A080D]/32 to-[#3A060A]/14"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#FFE194]/70 to-transparent"
        />

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Ẩn thiệp Tết"
          title="Ẩn thiệp Tết"
          className="absolute top-2 right-2 z-10 w-8 h-8 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-xs text-[#FFF4DC] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>

        {/* Bottom text band */}
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 px-3.5 pb-2.5 pt-5 sm:px-5 sm:pb-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <div className="flex items-center -space-x-1 shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
                <HoaDaoMark className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                <BanhChungMark className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                <CayQuatMark className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
              </div>
              <h2 className="font-display text-base sm:text-xl font-bold text-[#FFE69F] tracking-tight leading-tight truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
                {meta.title}
              </h2>
            </div>
            <p className="mt-0.5 text-[11px] sm:text-xs text-[#FFF3E1]/92 leading-snug truncate">
              {meta.subtitle}
            </p>
          </div>

          <div className="shrink-0 text-right pl-2.5 border-l border-[#FFE194]/40">
            <div className="text-[11px] font-semibold text-[#FFE69F] tabular-nums whitespace-nowrap">
              {info.lunarLabel}
            </div>
            {info.phase === 'countdown' ? (
              <div className="text-[10px] sm:text-[11px] text-[#FFF3E1]/90 tabular-nums whitespace-nowrap">
                Còn <span className="font-bold text-white">{info.daysUntilTet}</span> ngày đến Tết
              </div>
            ) : (
              <div className="text-[10px] sm:text-[11px] text-[#FFF3E1]/90 whitespace-nowrap">
                {info.headline}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

/** Quiet editorial Northern Vietnamese Tet footer note rendered gently above the bottom dock */
export const TetFooterBlessing: React.FC<{ theme?: AppTheme }> = ({
  theme = 'tet-chibi' as AppTheme,
}) => {
  if (!isTetTheme(theme)) return null;

  return (
    <footer className="pt-6 pb-2 text-center select-none">
      <div className="inline-flex items-center justify-center gap-2.5 max-w-full">
        <span aria-hidden="true" className="h-px w-8 bg-gradient-to-r from-transparent to-[#D4941A]/50" />
        <div className="flex items-center gap-1.5 shrink-0">
          <HoaDaoMark className="w-4 h-4" />
          <BanhChungMark className="w-4 h-4" />
          <CayQuatMark className="w-4 h-4" />
        </div>
        <span aria-hidden="true" className="h-px w-8 bg-gradient-to-l from-transparent to-[#D4941A]/50" />
      </div>
      <p className="mt-1.5 text-[11px] sm:text-xs font-medium text-[#7B4B44]">
        Xuân Đinh Mùi 2027 · Bánh chưng, hoa đào, quất vàng · Tiền vào đầy túi
      </p>
    </footer>
  );
};
