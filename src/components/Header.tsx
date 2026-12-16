import React from 'react';
import {
  Calculator,
  History,
  Sliders,
  Wallet,
  Receipt,
  Sparkles,
  TrendingUp,
} from 'lucide-react';

export type ActiveTab = 'allocate' | 'history' | 'settings';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  historyCount: number;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  historyCount,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-slate-900 text-slate-100 border-b border-slate-800 shadow-md">
      <div className="max-w-6xl mx-auto px-3 sm:px-6">
        <div className="flex items-center justify-between h-14 sm:h-16">
          {/* Logo & Brand */}
          <div
            onClick={() => onSelectTab('allocate')}
            className="flex items-center gap-2.5 cursor-pointer select-none group"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-gradient-to-br from-[#E85627] to-[#F79A2E] text-white flex items-center justify-center font-bold shadow-xs group-hover:brightness-110 transition-all">
              <Wallet className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div>
              <div className="text-sm sm:text-base font-bold text-white tracking-tight flex items-center gap-1.5">
                <span>Quản Lý Tài Chính</span>
                <span className="text-[10px] uppercase font-mono bg-[#F79A2E]/15 text-[#F79A2E] border border-[#F79A2E]/40 font-semibold px-1.5 py-0.2 rounded">
                  5 Quỹ
                </span>
              </div>
              <p className="text-[10px] text-slate-400 font-medium hidden sm:block">
                Hệ thống phân bổ thu nhập & chuyển khoản nhanh
              </p>
            </div>
          </div>

          {/* Navigation Tabs - High Density compact style */}
          <nav className="flex items-center gap-1 bg-slate-800/80 p-1 rounded-lg border border-slate-700/70">
            <button
              type="button"
              onClick={() => onSelectTab('allocate')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'allocate'
                  ? 'bg-gradient-to-r from-[#E85627] to-[#F79A2E] text-white shadow-xs'
                  : 'text-slate-300 hover:text-white hover:bg-slate-700/60'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>Chia Quỹ</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('history')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-md text-xs font-semibold transition-all relative cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-gradient-to-r from-[#E85627] to-[#F79A2E] text-white shadow-xs'
                  : 'text-slate-300 hover:text-white hover:bg-slate-700/60'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Lịch Sử</span>
              {historyCount > 0 && (
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full font-bold ${
                    activeTab === 'history'
                      ? 'bg-slate-950/80 text-[#F79A2E]'
                      : 'bg-slate-700 text-slate-200'
                  }`}
                >
                  {historyCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('settings')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-gradient-to-r from-[#E85627] to-[#F79A2E] text-white shadow-xs'
                  : 'text-slate-300 hover:text-white hover:bg-slate-700/60'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Cài Đặt</span>
            </button>
          </nav>
        </div>
      </div>
    </header>
  );
};
