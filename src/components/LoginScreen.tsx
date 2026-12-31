import React, { useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ImagePlus, X, Loader2, RotateCcw, Upload } from 'lucide-react';
import { APP_LOGO_URL } from '../constants';
import { saveLoginBackgroundFromFile } from '../utils/imageUtils';
import { AppTheme, getThemeAssets, isTetTheme } from '../utils/theme';
import { AuthErrorKind, AuthErrorNotice } from './AuthErrorNotice';

interface LoginScreenProps {
  loginBgUrl: string;
  onChangeLoginBg: (nextUrl: string) => boolean;
  onGoogleSignIn: () => Promise<void>;
  onEnterGuest: () => void;
  isSigningIn: boolean;
  errorMessage: string | null;
  errorKind: AuthErrorKind | null;
  isRecheckingDomain?: boolean;
  onRecheckDomain?: () => Promise<void>;
  theme?: AppTheme;
}

const GoogleGIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45c-.28 1.48-1.12 2.74-2.38 3.58v2.98h3.85c2.25-2.07 3.57-5.13 3.57-8.59z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.85-2.98c-1.07.72-2.44 1.15-4.08 1.15-3.14 0-5.8-2.12-6.75-4.97H1.27v3.08C3.24 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.25 14.29c-.24-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.63H1.27C.46 8.24 0 10.07 0 12s.46 3.76 1.27 5.37l3.98-3.08z"
    />
    <path
      fill="#EA4335"
      d="M12 4.74c1.76 0 3.34.61 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.24 2.7 1.27 6.63l3.98 3.08c.95-2.85 3.61-4.97 6.75-4.97z"
    />
  </svg>
);

export const LoginScreen: React.FC<LoginScreenProps> = ({
  loginBgUrl,
  onChangeLoginBg,
  onGoogleSignIn,
  onEnterGuest,
  isSigningIn,
  errorMessage,
  errorKind,
  isRecheckingDomain = false,
  onRecheckDomain,
  theme = 'tet-chibi' as AppTheme,
}) => {
  const isTet = isTetTheme(theme);
  const isChibi = theme === 'tet-chibi';
  const assets = getThemeAssets(theme);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showBgSheet, setShowBgSheet] = useState(false);
  const [bgError, setBgError] = useState<string | null>(null);
  const [isProcessingBg, setIsProcessingBg] = useState(false);

  const hasCustomBg = Boolean(loginBgUrl);
  const activeBg = hasCustomBg ? loginBgUrl : assets.loginBgUrl;

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBgError(null);
    setIsProcessingBg(true);
    try {
      const saved = await saveLoginBackgroundFromFile(file, onChangeLoginBg);
      if (!saved) {
        setBgError('Ảnh quá lớn so với bộ nhớ trình duyệt. Vui lòng chọn ảnh nhẹ hơn.');
      } else {
        setShowBgSheet(false);
      }
    } catch {
      setBgError('Không thể đọc ảnh này. Vui lòng thử ảnh khác.');
    } finally {
      setIsProcessingBg(false);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 overflow-hidden flex items-center justify-center select-none ${
        isTet ? 'bg-[#260609]' : 'bg-[#0e0e10]'
      }`}
    >
      <img
        src={activeBg}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="hidden sm:block absolute inset-0 w-full h-full object-cover object-center blur-3xl scale-110 opacity-45"
        draggable={false}
      />

      <div
        className={`relative w-full h-full sm:w-auto sm:h-[min(94dvh,844px)] sm:aspect-[390/844] sm:rounded-[36px] sm:overflow-hidden sm:shadow-2xl flex flex-col justify-end overflow-hidden ${
          isTet ? 'sm:border sm:border-[#F5CC65]/25 bg-[#3B080D]' : 'sm:border sm:border-white/15 bg-[#121213]'
        }`}
      >
        <div className="absolute inset-0 overflow-hidden">
          <img
            src={activeBg}
            alt=""
            referrerPolicy="no-referrer"
            className={`w-full h-full object-cover ${isChibi && !hasCustomBg ? 'object-top' : 'object-center'}`}
            draggable={false}
          />
          <div
            className={`absolute inset-0 ${
              isTet
                ? 'bg-gradient-to-b from-[#2A0508]/15 via-transparent to-[#1E0406]/55'
                : 'bg-gradient-to-b from-black/35 via-black/5 to-black/30'
            }`}
          />
        </div>

        {/* Top-right floating controls */}
        <div className="absolute top-0 right-0 z-20 flex items-center gap-2.5 pr-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <button
            type="button"
            onClick={() => {
              setBgError(null);
              setShowBgSheet(true);
            }}
            aria-label="Đổi ảnh nền"
            className="w-10 h-10 rounded-full bg-black/35 hover:bg-black/55 active:scale-95 backdrop-blur-md border border-white/25 text-white flex items-center justify-center transition-all cursor-pointer"
          >
            <ImagePlus className="w-[18px] h-[18px]" />
          </button>
          <button
            type="button"
            onClick={onEnterGuest}
            disabled={isSigningIn}
            aria-label="Vào ứng dụng ngay"
            className="w-10 h-10 rounded-full bg-black/35 hover:bg-black/55 active:scale-95 backdrop-blur-md border border-white/25 text-white flex items-center justify-center transition-all cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Asymmetrical frosted bottom sheet */}
        <motion.div
          initial={{ y: 40, opacity: 0.85 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className={`relative z-10 w-full ${isChibi ? 'h-[47%] min-h-[365px]' : 'h-[62%] min-h-[400px]'} rounded-tl-[48px] rounded-tr-none backdrop-blur-xl px-6 pt-7 pb-[max(1.75rem,env(safe-area-inset-bottom))] flex flex-col justify-between overflow-hidden overflow-y-auto ${
            isTet
              ? 'bg-gradient-to-b from-[#6C1218]/74 via-[#44090E]/88 to-[#1F0406]/96 border-t border-[#F5CC65]/40'
              : 'bg-gradient-to-b from-[#6e6b69]/72 via-[#3a3837]/84 to-[#141415]/96 border-t border-white/15'
          }`}
        >
          {isSigningIn && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-white/10 overflow-hidden"
            >
              <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-brand-primary via-brand-secondary to-[#F7D373] animate-splash-bar-sweep" />
            </div>
          )}

          <div>
            <div className="flex items-center gap-2.5">
              {isTet ? (
                <div className="w-8 h-8 rounded-lg overflow-hidden border border-[#F5CC65]/60 shrink-0 bg-[#96161D]">
                  <img
                    src={assets.emblemUrl}
                    alt="Hũ Tài Chính"
                    referrerPolicy="no-referrer"
                    className={`w-full h-full ${assets.emblemCropClass}`}
                  />
                </div>
              ) : (
                <img
                  src={APP_LOGO_URL}
                  alt="Hũ Tài Chính"
                  className="w-7 h-7 rounded-lg object-cover shadow-xs shrink-0"
                />
              )}
              <span
                className={`font-bold text-[15px] tracking-tight ${
                  isTet ? 'text-[#FFE9B0]' : 'text-white'
                }`}
              >
                Hũ Tài Chính
              </span>
            </div>

            {isTet ? (
              <div className="mt-4 mb-5">
                <p className="text-xs font-medium text-[#F5CC65] tracking-wide">
                  Tết cổ truyền Việt Nam
                </p>
                <h1 className="mt-1 font-display text-[26px] font-bold text-white leading-[1.2] tracking-tight">
                  Xuân Đinh Mùi 2027
                </h1>
                <p className="mt-1.5 text-[13px] text-[#FCE6D4]/88 leading-relaxed">
                  Đăng nhập để đồng bộ quỹ thu nhập, ngân sách và nhắc nhở lịch Âm mọi lúc.
                </p>
              </div>
            ) : (
              <h1 className="mt-7 mb-7 text-[23px] font-bold text-white leading-[1.32] tracking-tight">
                Đăng nhập ngay để trải nghiệm
                <br />
                nhiều tiện ích
              </h1>
            )}
          </div>

          <div>
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => void onGoogleSignIn()}
                disabled={isSigningIn}
                className={`w-full h-[52px] rounded-2xl active:scale-[0.99] font-bold text-[15px] px-4 flex items-center justify-center gap-2.5 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                  isTet
                    ? 'bg-gradient-to-r from-[#F5CC65] to-[#E2AD3B] hover:brightness-105 text-[#3B0A0E] shadow-[0_8px_22px_-8px_rgba(245,204,101,0.5)]'
                    : 'bg-[#232325]/95 hover:bg-[#2c2c30] border border-white/10 text-[#F7C600]'
                }`}
              >
                {isSigningIn ? (
                  <>
                    <Loader2 className={`w-5 h-5 animate-spin ${isTet ? 'text-[#3B0A0E]' : 'text-[#F7C600]'}`} />
                    <span>Đang đăng nhập...</span>
                  </>
                ) : (
                  <>
                    <span>Đăng nhập bằng Google</span>
                    <GoogleGIcon className="w-[22px] h-[22px] shrink-0" />
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onEnterGuest}
                disabled={isSigningIn}
                className={`w-full h-[52px] rounded-2xl active:scale-[0.99] font-bold text-[15px] px-4 flex items-center justify-center transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                  isTet
                    ? 'bg-[#2D070A]/80 hover:bg-[#3F0B0F] border border-[#F5CC65]/35 text-[#FFE9B0]'
                    : 'bg-[#232325]/95 hover:bg-[#2c2c30] border border-white/10 text-[#F7C600]'
                }`}
              >
                Trải nghiệm ngay
              </button>
            </div>

            {errorMessage && (
              <div className="mt-4">
                <AuthErrorNotice
                  message={errorMessage}
                  kind={errorKind}
                  variant="dark"
                  isRechecking={isRecheckingDomain}
                  onRecheckDomain={onRecheckDomain}
                />
              </div>
            )}
          </div>
        </motion.div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleFileSelected(e)}
        className="hidden"
      />

      <AnimatePresence>
        {showBgSheet && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => !isProcessingBg && setShowBgSheet(false)}
          >
            <motion.div
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Ảnh nền đăng nhập</h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Tự động căn chuẩn tỷ lệ 390×844
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBgSheet(false)}
                  disabled={isProcessingBg}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="w-32 aspect-[390/844] mx-auto rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 relative shadow-inner">
                <img
                  src={activeBg}
                  alt="Xem trước ảnh nền"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
                <div
                  className={`absolute inset-x-0 bottom-0 h-[48%] rounded-tl-[20px] pointer-events-none ${
                    isTet
                      ? 'bg-gradient-to-b from-[#6C1218]/78 via-[#44090E]/88 to-[#1F0406]/96 border-t border-[#F5CC65]/35'
                      : 'bg-gradient-to-b from-[#6e6b69]/70 via-[#3a3837]/82 to-[#141415]/95 border-t border-white/20'
                  }`}
                />
              </div>

              {bgError && (
                <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {bgError}
                </div>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isProcessingBg}
                  className="w-full h-11 rounded-xl bg-gradient-to-r from-brand-primary to-brand-secondary text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isProcessingBg ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang xử lý ảnh...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      <span>Chọn ảnh từ thiết bị</span>
                    </>
                  )}
                </button>

                {hasCustomBg && (
                  <button
                    type="button"
                    onClick={() => {
                      onChangeLoginBg('');
                      setBgError(null);
                      setShowBgSheet(false);
                    }}
                    disabled={isProcessingBg}
                    className="w-full h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Khôi phục ảnh mặc định</span>
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
