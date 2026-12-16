import React from 'react';
import { Calculator, History, FolderHeart, Settings } from 'lucide-react';
import { ActiveTab } from './Header';

interface BottomNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  historyCount: number;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  historyCount,
}) => {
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
      id: 'history',
      label: 'Lịch Sử',
      icon: <History className="w-[18px] h-[18px] shrink-0" />,
      badge: historyCount,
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
    <div className="fixed bottom-[max(12px,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-40 w-[min(calc(100vw-20px),320px)] sm:w-[344px] pointer-events-none">
      <nav
        aria-label="Menu nổi iPhone"
        className="pointer-events-auto w-full flex items-center gap-1.5 p-1.5 rounded-full bg-slate-900/90 backdrop-blur-xl border border-white/15 shadow-[0_14px_38px_-8px_rgba(15,23,42,0.55),0_2px_12px_rgba(232,86,39,0.2)]"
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
                  ? 'flex-1 min-w-0 gap-1.5 px-3 bg-gradient-to-r from-[#E85627] to-[#F79A2E] text-white shadow-[0_4px_14px_rgba(232,86,39,0.45)]'
                  : 'w-11 shrink-0 text-slate-300 hover:text-white hover:bg-white/10'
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
                        ? 'bg-slate-950/90 text-[#F79A2E]'
                        : 'bg-[#E85627] text-white'
                    }`}
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </div>
              {isActive && (
                <span className="text-xs font-bold tracking-tight leading-none">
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
