import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { APP_LOGO_URL } from '../constants';

const PROGRESS_STEPS = [38, 72, 90] as const;

interface PreLoginSplashProps {
  isReady: boolean;
  onComplete: () => void;
}

export const PreLoginSplash: React.FC<PreLoginSplashProps> = ({ isReady, onComplete }) => {
  // 0..2 = active stages, 3 = complete (100%)
  const [stageIndex, setStageIndex] = useState(0);
  const [isExiting, setIsExiting] = useState(false);

  const isReadyRef = useRef(isReady);
  isReadyRef.current = isReady;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const timelineDoneRef = useRef(false);
  const finishingRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
  };

  const startFinishSequence = () => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    setStageIndex(3);

    // Ensure bar reaches 100% cleanly before fading into the app
    schedule(() => {
      setIsExiting(true);
      schedule(() => {
        onCompleteRef.current();
      }, 280);
    }, 360);
  };

  useEffect(() => {
    timelineDoneRef.current = false;
    finishingRef.current = false;
    schedule(() => setStageIndex(1), 520);
    schedule(() => setStageIndex(2), 1080);
    schedule(() => {
      timelineDoneRef.current = true;
      if (isReadyRef.current) {
        startFinishSequence();
      }
    }, 1680);

    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (isReady && timelineDoneRef.current) {
      startFinishSequence();
    }
  }, [isReady]);

  const isAllDone = stageIndex >= 3;
  const progress = isAllDone ? 100 : PROGRESS_STEPS[stageIndex];

  return (
    <motion.div
      initial={{ opacity: 1 }}
      animate={{ opacity: isExiting ? 0 : 1 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className={`fixed inset-0 z-[100] bg-[#FAF8F5] flex flex-col items-center justify-center p-6 select-none overflow-hidden ${
        isExiting ? 'pointer-events-none' : ''
      }`}
      role="status"
      aria-live="polite"
      aria-label="Đang mở ứng dụng Hũ Tài Chính"
    >
      {/* Ambient warm glow behind logo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-56 h-56 rounded-full bg-gradient-to-tr from-[#E85627]/12 via-[#F79A2E]/10 to-transparent blur-3xl"
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: isExiting ? 1.02 : 1 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="relative flex flex-col items-center"
      >
        {/* Logo with orbiting light streak around rounded-square border */}
        <div className="relative w-[92px] h-[92px] flex items-center justify-center">
          <svg
            aria-hidden="true"
            viewBox="0 0 92 92"
            className="absolute inset-0 w-full h-full overflow-visible"
          >
            <defs>
              <linearGradient id="splash-orbit-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#E85627" />
                <stop offset="55%" stopColor="#F79A2E" />
                <stop offset="100%" stopColor="#FFD580" />
              </linearGradient>
              <filter id="splash-orbit-glow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="2.4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Subtle base border track */}
            <rect
              x="4"
              y="4"
              width="84"
              height="84"
              rx="26"
              fill="none"
              stroke="#EFE6DF"
              strokeWidth="2.75"
            />

            {/* Soft glowing orbiting light streak */}
            {!isAllDone ? (
              <rect
                x="4"
                y="4"
                width="84"
                height="84"
                rx="26"
                fill="none"
                stroke="url(#splash-orbit-grad)"
                strokeWidth="3.25"
                strokeLinecap="round"
                pathLength="100"
                strokeDasharray="24 76"
                filter="url(#splash-orbit-glow)"
                className="animate-splash-orbit"
              />
            ) : (
              <rect
                x="4"
                y="4"
                width="84"
                height="84"
                rx="26"
                fill="none"
                stroke="url(#splash-orbit-grad)"
                strokeWidth="3.25"
                filter="url(#splash-orbit-glow)"
              />
            )}
          </svg>

          <img
            src={APP_LOGO_URL}
            alt="Hũ Tài Chính"
            className={`relative w-[72px] h-[72px] rounded-[22px] shadow-md shadow-[#E85627]/15 object-cover transition-transform duration-300 ${
              isAllDone ? 'scale-[1.03]' : ''
            }`}
            draggable={false}
          />
        </div>

        {/* Sleek timeline loading bar */}
        <div className="mt-6 w-[190px] h-1.5 rounded-full bg-[#EFE6DF] overflow-hidden relative shadow-inner">
          <motion.div
            initial={{ width: '8%' }}
            animate={{ width: `${progress}%` }}
            transition={{
              duration: isAllDone ? 0.3 : 0.48,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative h-full rounded-full bg-gradient-to-r from-[#E85627] to-[#F79A2E] overflow-hidden"
          >
            {!isAllDone && (
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/55 to-transparent animate-splash-shimmer"
              />
            )}
          </motion.div>
        </div>
      </motion.div>
    </motion.div>
  );
};
