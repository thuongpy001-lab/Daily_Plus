import React from 'react';
import { Calculator, WalletCards, FolderHeart, Settings } from 'lucide-react';
import { ActiveTab } from './Header';
import { AppTheme, isTetTheme } from '../utils/theme';

interface BottomNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  theme?: AppTheme;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  theme = 'tet-chibi' as AppTheme,
}) => {
  const isTet = isTetTheme(theme);

  const items: {
    id: ActiveTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: 'allocate',
      label: 'Chia Quỹ',
      icon: <Calculator className="w-[18px] h-[18px] shrink-0" />,
    },
    {
      id: 'budget',
      label: 'Ngân sách',
      icon: <WalletCards className="w-[18px] h-[18px] shrink-0" />,
    },
    {
      id: 'hub',
      label: 'Kho Cá Nhân',
      icon: <FolderHeart className="w-[18px] h-[18px] shrink-0" />,
    },
    {
      id: 'settings',
      label: 'Cài Đặt',
      icon: <Settings className="w-[18px] h-[18px] shrink-0" />,
    },
  ];

  return (
    <div className="fixed bottom-[max(12px,env(safe-area-inset-bottom))] left-[max(12px,env(safe-area-inset-left))] right-[max(12px,env(safe-area-inset-right))] sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-40 max-w-[500px] mx-auto sm:w-[404px] pointer-events-none">
      <nav
        aria-label="Menu điều hướng chính"
        className={`pointer-events-auto w-full flex items-center gap-1.5 p-1.5 rounded-full backdrop-blur-md backdrop-saturate-150 transition-colors ${
          isTet
            ? 'bg-[#FFF8EE]/84 bg-gradient-to-b from-[#FFFBF3]/92 via-[#FFF5E7]/82 to-[#FBEAD6]/78 border border-[#E2BA74]/65 ring-1 ring-[#96161D]/10 shadow-[0_14px_34px_-8px_rgba(95,13,18,0.22),0_4px_16px_rgba(196,34,42,0.12),inset_0_1px_1px_rgba(255,255,255,0.92)]'
            : 'bg-white/25 bg-gradient-to-b from-white/45 via-white/25 to-white/15 border border-white/65 ring-1 ring-slate-900/8 shadow-[0_14px_34px_-8px_rgba(15,23,42,0.2),0_4px_16px_rgba(232,86,39,0.1),inset_0_1px_1px_rgba(255,255,255,0.85)]'
        }`}
      >
        {items.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-label={item.label}
              title={item.label}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-row items-center justify-center h-11 rounded-full transition-colors duration-200 active:scale-95 cursor-pointer whitespace-nowrap select-none ${
                isActive
                  ? isTet
                    ? 'flex-[1.7] min-w-[130px] gap-1.5 px-3 bg-gradient-to-r from-brand-primary via-[#D02A2E] to-brand-secondary backdrop-blur-sm border border-[#FFE194]/50 text-white shadow-[0_6px_18px_rgba(184,29,36,0.34),inset_0_1px_0_rgba(255,244,210,0.48)]'
                    : 'flex-[1.7] min-w-[130px] gap-1.5 px-3 bg-gradient-to-r from-brand-primary/90 to-brand-secondary/90 backdrop-blur-sm border border-white/35 text-white shadow-[0_6px_18px_rgba(232,86,39,0.36),inset_0_1px_0_rgba(255,255,255,0.4)]'
                  : isTet
                  ? 'flex-1 min-w-[44px] text-[#5C2621] hover:text-brand-primary hover:bg-[#F5E0C7]/55'
                  : 'flex-1 min-w-[44px] text-slate-800 hover:text-brand-primary hover:bg-white/40'
              }`}
            >
              <div className="relative flex items-center justify-center shrink-0">
                {React.cloneElement(item.icon as React.ReactElement<{ className?: string }>, {
                  className: 'w-[18px] h-[18px] shrink-0',
                })}
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`absolute -top-1.5 -right-1.5 min-w-[15px] h-[15px] px-0.5 rounded-full text-[9px] font-bold font-mono-num flex items-center justify-center leading-none ${
                      isActive
                        ? 'bg-slate-900/90 text-brand-secondary'
                        : 'bg-brand-primary text-white shadow-xs'
                    }`}
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </div>
              {isActive && (
                <span className="text-xs font-bold tracking-tight leading-none truncate">
                  {item.label}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
};
