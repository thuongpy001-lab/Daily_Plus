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
          <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#F5CC65]/70 to-transparent" />
          <svg
            viewBox="0 0 120 48"
            className={`absolute left-0 top-0 h-full w-auto ${isChibi ? 'opacity-[0.26]' : 'opacity-[0.18]'}`}
            fill="none"
          >
            <circle cx="14" cy="10" r="3" fill="#F5CC65" />
            <circle cx="24" cy="18" r="2.2" fill="#F5CC65" />
            <circle cx="8" cy="24" r="2" fill="#F59BAE" />
            <path d="M-4 4 C14 14, 30 10, 48 22" stroke="#F5CC65" strokeWidth="1" />
          </svg>
          <svg
            viewBox="0 0 120 48"
            className={`absolute right-0 top-0 h-full w-auto ${isChibi ? 'opacity-[0.26]' : 'opacity-[0.18]'}`}
            fill="none"
          >
            <circle cx="106" cy="12" r="3" fill="#F59BAE" />
            <circle cx="94" cy="22" r="2.2" fill="#F5CC65" />
            <circle cx="112" cy="28" r="2" fill="#F5CC65" />
            <path d="M124 6 C106 16, 92 14, 74 26" stroke="#F5CC65" strokeWidth="1" />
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
