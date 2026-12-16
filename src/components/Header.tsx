import React from 'react';
import { Wallet, Bell, Send } from 'lucide-react';
import { BrandProfile } from '../types/hub';

export type ActiveTab = 'allocate' | 'history' | 'hub' | 'settings';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  brand: BrandProfile;
  unreadNotifCount: number;
  quickDropCount: number;
  onOpenQuickDrop: () => void;
  onOpenNotifications: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onSelectTab,
  brand,
  unreadNotifCount,
  quickDropCount,
  onOpenQuickDrop,
  onOpenNotifications,
}) => {
  return (
    <header className="relative sm:sticky sm:top-0 z-30 bg-slate-900 text-slate-100 border-b border-slate-800 shadow-sm">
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

          {/* Compact Utility Actions (Trạm Quăng Nhanh & Chuông) */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenQuickDrop}
              aria-label="Trạm quăng nhanh"
              title="Trạm quăng nhanh (Chữ, Link, Ảnh)"
              className="relative min-w-[40px] h-9 px-2.5 rounded-full bg-slate-800/90 hover:bg-slate-700/80 border border-slate-700/80 text-slate-200 flex items-center justify-center gap-1.5 text-xs font-semibold transition-all active:scale-95 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-[#F79A2E] shrink-0" />
              <span className="hidden sm:inline">Quăng nhanh</span>
              {quickDropCount > 0 && (
                <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#E85627] text-white font-mono text-[9px] font-bold flex items-center justify-center leading-none">
                  {quickDropCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label="Chuông thông báo"
              title="Chuông thông báo"
              className="relative w-9 h-9 rounded-full bg-slate-800/90 hover:bg-slate-700/80 border border-slate-700/80 text-slate-200 flex items-center justify-center transition-all active:scale-95 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#E85627] text-white font-mono text-[9px] font-bold flex items-center justify-center leading-none ring-2 ring-slate-900">
                  {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
