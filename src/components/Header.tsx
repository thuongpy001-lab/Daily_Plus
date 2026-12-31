import React from 'react';
import { BrandProfile } from '../types/hub';
import { APP_LOGO_URL } from '../constants';
import { AppTheme, getThemeAssets, isTetTheme } from '../utils/theme';
import { PWAInstallButton } from './PWAInstallButton';

export type ActiveTab = 'allocate' | 'budget' | 'hub' | 'settings';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  brand: BrandProfile;
  theme?: AppTheme;
}

export const Header: React.FC<HeaderProps> = ({
  onSelectTab,
  brand,
  theme = 'tet-chibi' as AppTheme,
}) => {
  const showEmoji = brand.avatarType === 'emoji' && Boolean(brand.avatarValue?.trim());
  const isTet = isTetTheme(theme);
  const isChibi = theme === 'tet-chibi';
  const assets = getThemeAssets(theme);

  return (
    <header
      className={`relative sm:sticky sm:top-0 z-30 text-slate-100 backdrop-blur-xl backdrop-saturate-150 transition-colors ${
        isChibi
          ? 'bg-gradient-to-r from-[#9E161D] via-[#C4222A] to-[#A6171E] border-b border-[#FAD46C]/45 shadow-[0_6px_22px_-8px_rgba(158,22,29,0.5)]'
          : isTet
          ? 'bg-gradient-to-r from-[#5F0D12] via-[#7A131A] to-[#630E14] border-b border-[#F2C45A]/35 shadow-[0_6px_22px_-8px_rgba(95,13,18,0.5)]'
          : 'bg-slate-900/85 border-b border-white/10 shadow-sm'
      }`}
    >
      {isTet && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#F5CC65]/75 to-transparent" />
          {/* Left: Nhánh hoa đào Nhật Tân */}
          <svg
            viewBox="0 0 150 56"
            className={`absolute left-0 top-0 h-full w-auto ${isChibi ? 'opacity-[0.34]' : 'opacity-[0.26]'}`}
            fill="none"
          >
            <path d="M-4 4 C18 16, 40 12, 68 28 C82 36, 98 34, 114 42" stroke="#F6C992" strokeWidth="1.35" strokeLinecap="round" />
            <path d="M28 14 C36 22, 42 32, 46 42" stroke="#F6C992" strokeWidth="1" strokeLinecap="round" />
            <g transform="translate(20 13)">
              <circle cx="0" cy="-4.5" r="3.2" fill="#F8A8BC" />
              <circle cx="4.3" cy="-1.4" r="3.2" fill="#F8A8BC" />
              <circle cx="2.7" cy="3.6" r="3.2" fill="#F8A8BC" />
              <circle cx="-2.7" cy="3.6" r="3.2" fill="#F8A8BC" />
              <circle cx="-4.3" cy="-1.4" r="3.2" fill="#F8A8BC" />
              <circle cx="0" cy="0" r="1.8" fill="#FFE082" />
            </g>
            <g transform="translate(56 21) scale(0.8)">
              <circle cx="0" cy="-4.5" r="3.2" fill="#FBC0CF" />
              <circle cx="4.3" cy="-1.4" r="3.2" fill="#FBC0CF" />
              <circle cx="2.7" cy="3.6" r="3.2" fill="#FBC0CF" />
              <circle cx="-2.7" cy="3.6" r="3.2" fill="#FBC0CF" />
              <circle cx="-4.3" cy="-1.4" r="3.2" fill="#FBC0CF" />
              <circle cx="0" cy="0" r="1.8" fill="#FFE082" />
            </g>
            <g transform="translate(45 40) scale(0.62)">
              <circle cx="0" cy="-4.5" r="3.2" fill="#F8A8BC" />
              <circle cx="4.3" cy="-1.4" r="3.2" fill="#F8A8BC" />
              <circle cx="2.7" cy="3.6" r="3.2" fill="#F8A8BC" />
              <circle cx="-2.7" cy="3.6" r="3.2" fill="#F8A8BC" />
              <circle cx="-4.3" cy="-1.4" r="3.2" fill="#F8A8BC" />
              <circle cx="0" cy="0" r="1.8" fill="#FFE082" />
            </g>
            <circle cx="88" cy="33" r="2.2" fill="#FBC0CF" />
            <circle cx="104" cy="38" r="1.8" fill="#F8A8BC" />
          </svg>
          {/* Right: Nhánh quất vàng cảnh */}
          <svg
            viewBox="0 0 150 56"
            className={`absolute right-0 top-0 h-full w-auto ${isChibi ? 'opacity-[0.34]' : 'opacity-[0.26]'}`}
            fill="none"
          >
            <path d="M154 6 C130 16, 108 14, 84 28 C70 36, 56 38, 42 44" stroke="#F6C992" strokeWidth="1.25" strokeLinecap="round" />
            <ellipse cx="122" cy="14" rx="5.5" ry="2.6" transform="rotate(-24 122 14)" fill="#5AA36B" />
            <ellipse cx="102" cy="24" rx="5.2" ry="2.5" transform="rotate(28 102 24)" fill="#4D945E" />
            <ellipse cx="78" cy="31" rx="4.6" ry="2.2" transform="rotate(-18 78 31)" fill="#5AA36B" />
            <circle cx="132" cy="21" r="4.6" fill="#F79B26" />
            <circle cx="130.6" cy="19.6" r="1.1" fill="#FFD98A" />
            <circle cx="114" cy="27" r="4.1" fill="#FFA82E" />
            <circle cx="112.8" cy="25.8" r="0.95" fill="#FFE29E" />
            <circle cx="94" cy="31" r="3.6" fill="#F79B26" />
            <circle cx="125" cy="36" r="3.2" fill="#F5B238" />
          </svg>
        </div>
      )}

      <div className="relative max-w-6xl mx-auto px-3 sm:px-6">
        <div className="flex items-center justify-between gap-3 h-12 sm:h-14">
          <button
            type="button"
            onClick={() => onSelectTab('allocate')}
            className="flex items-center gap-2.5 cursor-pointer select-none group min-w-0 text-left"
          >
            {showEmoji ? (
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-brand-primary to-brand-secondary text-white flex items-center justify-center font-bold shadow-xs group-hover:brightness-110 transition-all shrink-0 text-sm">
                <span>{brand.avatarValue}</span>
              </div>
            ) : isTet ? (
              <div className="w-8 h-8 rounded-xl overflow-hidden border border-[#FFE194]/65 shadow-xs group-hover:brightness-110 transition-all shrink-0 bg-[#96161D]">
                <img
                  src={assets.emblemUrl}
                  alt={brand.name || 'Hũ Tài Chính'}
                  referrerPolicy="no-referrer"
                  className={`w-full h-full ${assets.emblemCropClass}`}
                />
              </div>
            ) : (
              <img
                src={APP_LOGO_URL}
                alt={brand.name || 'Hũ Tài Chính'}
                className="w-8 h-8 rounded-xl object-cover shadow-xs group-hover:brightness-110 transition-all shrink-0"
              />
            )}
            <span
              className={`text-sm sm:text-base font-bold tracking-tight whitespace-nowrap truncate ${
                isTet ? 'text-[#FFE9B0]' : 'text-white'
              }`}
            >
              {brand.name || 'Hũ Tài Chính'}
            </span>
          </button>

          <PWAInstallButton />
        </div>
      </div>
    </header>
  );
};
