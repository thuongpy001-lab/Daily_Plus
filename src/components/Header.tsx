import React from 'react';
import { Wallet } from 'lucide-react';
import { BrandProfile } from '../types/hub';
import { PWAInstallButton } from './PWAInstallButton';

export type ActiveTab = 'allocate' | 'budget' | 'hub' | 'settings';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  brand: BrandProfile;
}

export const Header: React.FC<HeaderProps> = ({
  onSelectTab,
  brand,
}) => {
  return (
    <header className="relative sm:sticky sm:top-0 z-30 bg-slate-900/85 backdrop-blur-xl backdrop-saturate-150 text-slate-100 border-b border-white/10 shadow-sm">
      <div className="max-w-6xl mx-auto px-3 sm:px-6">
        <div className="flex items-center justify-between gap-3 h-12 sm:h-14">
          {/* Logo & Customizable Brand */}
          <button
            type="button"
            onClick={() => onSelectTab('allocate')}
            className="flex items-center gap-2.5 cursor-pointer select-none group min-w-0 text-left"
          >
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#E85627] to-[#F79A2E] text-white flex items-center justify-center font-bold shadow-xs group-hover:brightness-110 transition-all shrink-0 text-sm">
              {brand.avatarValue ? (
                <span>{brand.avatarValue}</span>
              ) : (
                <Wallet className="w-4 h-4" />
              )}
            </div>
            <span className="text-sm sm:text-base font-bold text-white tracking-tight whitespace-nowrap truncate">
              {brand.name || 'Quản Lý Tài Chính'}
            </span>
          </button>

          <PWAInstallButton />
        </div>
      </div>
    </header>
  );
};
