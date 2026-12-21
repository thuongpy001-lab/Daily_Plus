import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Check } from 'lucide-react';
import { APP_LOGO_URL } from '../constants';

const STAGES = [
  { label: 'Khởi tạo', status: 'Đang mở ứng dụng...', progress: 38 },
  { label: 'Phiên', status: 'Đang kiểm tra đăng nhập...', progress: 72 },
  { label: 'Dữ liệu', status: 'Đang kết nối dữ liệu...', progress: 90 },
] as const;

export const PreLoginSplash: React.FC = () => {
  const [stageIndex, setStageIndex] = useState(0);
  const [isSlowNetwork, setIsSlowNetwork] = useState(false);

  useEffect(() => {
    const t1 = window.setTimeout(() => setStageIndex(1), 650);
    const t2 = window.setTimeout(() => setStageIndex(2), 2100);
    const t3 = window.setTimeout(() => setIsSlowNetwork(true), 5200);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, []);

  const current = STAGES[stageIndex];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#FAF8F5] flex flex-col items-center justify-center p-6 select-none overflow-hidden"
      role="status"
      aria-live="polite"
      aria-label="Đang mở ứng dụng Hũ Tài Chính"
    >
      {/* Subtle warm ambient glow behind logo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-72 h-72 rounded-full bg-gradient-to-tr from-[#E85627]/12 via-[#F79A2E]/10 to-transparent blur-3xl"
      />

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="relative flex flex-col items-center w-full max-w-[260px]"
      >
        {/* Pulsing halo rings + floating logo */}
        <div className="relative flex items-center justify-center mb-5">
          <span
            aria-hidden="true"
            className="absolute w-[76px] h-[76px] rounded-[24px] border-2 border-[#E85627]/35 animate-splash-ring"
          />
          <span
            aria-hidden="true"
            className="absolute w-[76px] h-[76px] rounded-[24px] border-2 border-[#F79A2E]/30 animate-splash-ring-delayed"
          />
          <img
            src={APP_LOGO_URL}
            alt="Hũ Tài Chính"
            className="relative w-[72px] h-[72px] rounded-[22px] shadow-lg shadow-[#E85627]/20 object-cover animate-splash-float"
            draggable={false}
          />
        </div>

        {/* Brand name */}
        <div className="flex items-center gap-1.5 mb-5">
          <span className="text-lg font-extrabold text-slate-900 tracking-tight">
            Hũ Tài Chính
          </span>
          <span className="px-1.5 py-[2px] rounded-[4px] bg-gradient-to-r from-[#E85627] to-[#F79A2E] text-white text-[9px] font-extrabold leading-none tracking-tight -mt-2">
            Plus
          </span>
        </div>

        {/* Smooth timeline progress bar */}
        <div className="w-full h-1.5 rounded-full bg-[#EFE6DF] overflow-hidden relative shadow-inner">
          <motion.div
            initial={{ width: '16%' }}
            animate={{ width: `${current.progress}%` }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="relative h-full rounded-full bg-gradient-to-r from-[#E85627] to-[#F79A2E] overflow-hidden"
          >
            <span
              aria-hidden="true"
              className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/55 to-transparent animate-splash-shimmer"
            />
          </motion.div>
        </div>

        {/* Step timeline indicators */}
        <div className="w-full flex items-center justify-between mt-3 px-0.5">
          {STAGES.map((stage, idx) => {
            const isDone = idx < stageIndex;
            const isActive = idx === stageIndex;
            return (
              <div key={stage.label} className="flex items-center gap-1 min-w-0">
                <span
                  className={`w-3.5 h-3.5 rounded-full flex items-center justify-center transition-all duration-300 shrink-0 ${
                    isDone
                      ? 'bg-[#E85627] text-white'
                      : isActive
                      ? 'bg-[#FFE6DB] ring-2 ring-[#E85627]/45'
                      : 'bg-slate-200'
                  }`}
                >
                  {isDone ? (
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  ) : isActive ? (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#E85627] animate-pulse" />
                  ) : null}
                </span>
                <span
                  className={`text-[10px] font-semibold transition-colors duration-300 whitespace-nowrap ${
                    isDone
                      ? 'text-[#C94218]'
                      : isActive
                      ? 'text-slate-700'
                      : 'text-slate-400'
                  }`}
                >
                  {stage.label}
                </span>
              </div>
            );
          })}
        </div>

        {/* Active status label */}
        <p className="mt-4 text-xs font-medium text-slate-500 text-center min-h-[18px]">
          {isSlowNetwork ? 'Kết nối hơi chậm, vui lòng đợi thêm chút...' : current.status}
        </p>
      </motion.div>
    </div>
  );
};
