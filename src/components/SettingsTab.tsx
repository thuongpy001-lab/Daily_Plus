import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronRight,
  ChevronLeft,
  Sliders,
  ShieldCheck,
  Palette,
  Image as ImageIcon,
  Trash2,
  LogOut,
  Cloud,
  CloudUpload,
  Camera,
  RotateCcw,
  Save,
  AlertTriangle,
  CheckCircle2,
  ReceiptText,
  Percent,
  Lock,
  X,
  Upload,
  Loader2,
  CalendarClock,
} from 'lucide-react';
import { AppSettings, FundRule } from '../types';
import { HubData } from '../types/hub';
import { APP_LOGO_URL, DEFAULT_LOGIN_BG_URL, DEFAULT_SETTINGS } from '../constants';
import {
  formatInputNumber,
  numberToVietnameseWords,
  parseFormattedNumber,
} from '../utils/formatters';
import { compressImageFile, saveLoginBackgroundFromFile } from '../utils/imageUtils';
import { FundIcon } from './FundIcon';
import { PinModal } from './hub/PinModal';
import { AuthErrorKind, AuthErrorNotice } from './AuthErrorNotice';
import { MonthlyPresetsSettings } from './MonthlyPresetsSettings';
import { AppTheme, getThemeAssets, isTetTheme } from '../utils/theme';
import { useVoiceMoneyInput } from '../hooks/useVoiceMoneyInput';
import { AmountSuggestionBar, VoiceMoneyButton } from './MoneyAssistBar';

interface SettingsTabProps {
  settings: AppSettings;
  onSaveSettings: (newSettings: AppSettings) => void;
  hubData: HubData;
  onUpdateHubData: (updater: (prev: HubData) => HubData) => void;
  isSignedIn: boolean;
  isSyncing: boolean;
  isSigningIn: boolean;
  authError: string | null;
  authErrorKind: AuthErrorKind | null;
  isRecheckingDomain?: boolean;
  onRecheckDomain?: () => Promise<void>;
  userEmail: string;
  userPhotoUrl: string;
  customAvatarUrl: string;
  displayName: string;
  loginBgUrl: string;
  onUpdateProfile: (nextName: string, nextAvatarUrl?: string) => boolean;
  onChangeLoginBg: (nextUrl: string) => boolean;
  onGoogleSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  navigationRequest?: { view: 'monthlyPresets'; nonce: number } | null;
  appTheme?: AppTheme;
  onChangeAppTheme?: (theme: AppTheme) => void;
  tetPetalsEnabled?: boolean;
  onChangeTetPetalsEnabled?: (enabled: boolean) => void;
  tetBannerDismissed?: boolean;
  onChangeTetBannerDismissed?: (dismissed: boolean) => void;
}

type SubView = 'root' | 'defaults' | 'security' | 'trash' | 'monthlyPresets';
type ActiveModal =
  | null
  | 'profile'
  | 'brand'
  | 'loginBg'
  | 'logoutConfirm'
  | 'resetDefaultsConfirm'
  | 'emptyTrashConfirm';

const COMMON_STORAGE_OPTIONS = [
  'SHB',
  'MoMo (Bố mẹ)',
  'MoMo (Tích lũy)',
  'MoMo',
  'ZaloPay',
  'BIDV',
  'Techcombank',
  'Vietcombank',
  'MB Bank',
  'VPBank',
  'Tiền mặt',
];

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  onSaveSettings,
  hubData,
  onUpdateHubData,
  isSignedIn,
  isSyncing,
  isSigningIn,
  authError,
  authErrorKind,
  isRecheckingDomain = false,
  onRecheckDomain,
  userEmail,
  userPhotoUrl,
  customAvatarUrl,
  displayName,
  loginBgUrl,
  onUpdateProfile,
  onChangeLoginBg,
  onGoogleSignIn,
  onSignOut,
  navigationRequest,
  appTheme = 'tet-chibi' as AppTheme,
  onChangeAppTheme,
  tetPetalsEnabled = true,
  onChangeTetPetalsEnabled,
  tetBannerDismissed = false,
  onChangeTetBannerDismissed,
}) => {
  const activeThemeAssets = getThemeAssets(appTheme);
  const tetActive = isTetTheme(appTheme);
  const [subView, setSubView] = useState<SubView>(navigationRequest?.view || 'root');
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (navigationRequest?.view) {
      setSubView(navigationRequest.view);
    }
  }, [navigationRequest]);

  // Defaults sub-view state
  const [houseRentInput, setHouseRentInput] = useState<string>(
    formatInputNumber(settings.houseRent)
  );
  const [houseRentStorage, setHouseRentStorage] = useState<string>(
    settings.houseRentStorage || 'SHB'
  );
  const [funds, setFunds] = useState<FundRule[]>(settings.funds);
  const [rentError, setRentError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const rentVoice = useVoiceMoneyInput({
    exampleHint: '2 triệu 500',
    onAmount: (amt) => {
      setHouseRentInput(formatInputNumber(amt));
      setSaveSuccess(false);
      setRentError(null);
    },
  });

  // Sync defaults editor whenever settings change externally (e.g., from cloud sync)
  useEffect(() => {
    setHouseRentInput(formatInputNumber(settings.houseRent));
    setHouseRentStorage(settings.houseRentStorage || 'SHB');
    setFunds(settings.funds);
  }, [settings]);

  // PIN modal state
  const [pinDialog, setPinDialog] = useState<'set' | 'verify-change' | 'verify-off' | null>(null);

  // Profile modal draft state
  const [draftName, setDraftName] = useState(displayName);
  const [draftAvatar, setDraftAvatar] = useState(customAvatarUrl);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [isProcessingAvatar, setIsProcessingAvatar] = useState(false);
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  // Brand modal draft state
  const [draftBrandName, setDraftBrandName] = useState(hubData.brand.name);
  const [draftBrandMode, setDraftBrandMode] = useState<'logo' | 'emoji'>(
    hubData.brand.avatarType === 'emoji' && hubData.brand.avatarValue ? 'emoji' : 'logo'
  );
  const [draftBrandEmoji, setDraftBrandEmoji] = useState(hubData.brand.avatarValue || '💰');

  // Login background modal state
  const [bgError, setBgError] = useState<string | null>(null);
  const [isProcessingBg, setIsProcessingBg] = useState(false);
  const bgInputRef = useRef<HTMLInputElement | null>(null);

  // Sign out loading state
  const [isSigningOut, setIsSigningOut] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2400);
  };

  useEffect(() => {
    setAvatarLoadFailed(false);
  }, [customAvatarUrl, userPhotoUrl]);

  const resolvedAvatar = useMemo(() => {
    if (customAvatarUrl) return customAvatarUrl;
    if (userPhotoUrl && !avatarLoadFailed) return userPhotoUrl;
    return APP_LOGO_URL;
  }, [customAvatarUrl, userPhotoUrl, avatarLoadFailed]);

  const trashItems = useMemo(() => {
    return [
      ...hubData.notes
        .filter((x) => x.deletedAt)
        .map((x) => ({
          kind: 'notes' as const,
          id: x.id,
          title: x.title || 'Ghi chú',
          deletedAt: x.deletedAt!,
        })),
      ...hubData.deadlines
        .filter((x) => x.deletedAt)
        .map((x) => ({
          kind: 'deadlines' as const,
          id: x.id,
          title: x.title,
          deletedAt: x.deletedAt!,
        })),
      ...hubData.events
        .filter((x) => x.deletedAt)
        .map((x) => ({
          kind: 'events' as const,
          id: x.id,
          title: x.title,
          deletedAt: x.deletedAt!,
        })),
      ...hubData.reminders
        .filter((x) => x.deletedAt)
        .map((x) => ({
          kind: 'reminders' as const,
          id: x.id,
          title: x.title,
          deletedAt: x.deletedAt!,
        })),
      ...hubData.docs
        .filter((x) => x.deletedAt)
        .map((x) => ({
          kind: 'docs' as const,
          id: x.id,
          title: x.title,
          deletedAt: x.deletedAt!,
        })),
    ].sort((a, b) => b.deletedAt - a.deletedAt);
  }, [hubData]);

  const openProfileModal = () => {
    setDraftName(displayName);
    setDraftAvatar(customAvatarUrl);
    setProfileError(null);
    setActiveModal('profile');
  };

  const openBrandModal = () => {
    setDraftBrandName(hubData.brand.name || 'Hũ Tài Chính');
    const isEmoji = hubData.brand.avatarType === 'emoji' && Boolean(hubData.brand.avatarValue);
    setDraftBrandMode(isEmoji ? 'emoji' : 'logo');
    setDraftBrandEmoji(hubData.brand.avatarValue || '💰');
    setActiveModal('brand');
  };

  const openLoginBgModal = () => {
    setBgError(null);
    setActiveModal('loginBg');
  };

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProfileError(null);
    setIsProcessingAvatar(true);
    try {
      const cropped = await compressImageFile(file, 400, 0.78, true);
      setDraftAvatar(cropped);
    } catch {
      setProfileError('Không thể đọc tệp ảnh này.');
    } finally {
      setIsProcessingAvatar(false);
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftName.trim().slice(0, 80);
    if (!trimmed) {
      setProfileError('Vui lòng nhập tên hiển thị.');
      return;
    }
    const ok = onUpdateProfile(trimmed, draftAvatar);
    if (!ok) {
      setProfileError('Ảnh đại diện quá lớn so với bộ nhớ thiết bị.');
      return;
    }
    setActiveModal(null);
    showToast('Đã cập nhật hồ sơ');
  };

  const handleSaveBrand = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = draftBrandName.trim().slice(0, 80) || 'Hũ Tài Chính';
    const cleanedEmoji = Array.from(draftBrandEmoji.trim()).slice(0, 2).join('');
    const useEmoji = draftBrandMode === 'emoji' && Boolean(cleanedEmoji);
    onUpdateHubData((prev) => ({
      ...prev,
      brand: {
        name: cleanedName,
        avatarType: useEmoji ? 'emoji' : 'logo',
        avatarValue: useEmoji ? cleanedEmoji : '',
      },
    }));
    setActiveModal(null);
    showToast('Đã cập nhật tên & biểu tượng');
  };

  const handleBgSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBgError(null);
    setIsProcessingBg(true);
    try {
      const saved = await saveLoginBackgroundFromFile(file, onChangeLoginBg);
      if (!saved) {
        setBgError('Ảnh quá lớn so với bộ nhớ thiết bị. Vui lòng chọn ảnh nhẹ hơn.');
      } else {
        setActiveModal(null);
        showToast('Đã đổi ảnh nền đăng nhập');
      }
    } catch {
      setBgError('Không thể đọc tệp ảnh này.');
    } finally {
      setIsProcessingBg(false);
    }
  };

  const rawHouseRent = parseFormattedNumber(houseRentInput);
  const currentTotalPercent = funds.reduce((acc, f) => acc + (Number(f.percentage) || 0), 0);
  const isValid100Percent = currentTotalPercent === 100;
  const differenceFrom100 = 100 - currentTotalPercent;

  const handlePercentageChange = (id: string, newPercentageStr: string) => {
    const cleanNum = parseInt(newPercentageStr.replace(/\D/g, ''), 10);
    const newPercent = isNaN(cleanNum) ? 0 : Math.min(100, Math.max(0, cleanNum));
    setFunds((prev) => prev.map((f) => (f.id === id ? { ...f, percentage: newPercent } : f)));
    setSaveSuccess(false);
  };

  const handleStorageLocationChange = (id: string, newStorage: string) => {
    setFunds((prev) =>
      prev.map((f) => (f.id === id ? { ...f, storageLocation: newStorage } : f))
    );
    setSaveSuccess(false);
  };

  const handleSaveDefaults = (e: React.FormEvent) => {
    e.preventDefault();
    setRentError(null);
    if (!isValid100Percent) return;
    if (rawHouseRent <= 0) {
      setRentError('Vui lòng nhập tiền nhà hợp lệ lớn hơn 0 ₫.');
      return;
    }
    onSaveSettings({
      houseRent: rawHouseRent,
      houseRentStorage: houseRentStorage.trim() || 'SHB',
      funds,
    });
    setSaveSuccess(true);
    window.setTimeout(() => setSaveSuccess(false), 2600);
  };

  const confirmResetDefaults = () => {
    setHouseRentInput(formatInputNumber(DEFAULT_SETTINGS.houseRent));
    setHouseRentStorage(DEFAULT_SETTINGS.houseRentStorage || 'SHB');
    setFunds(DEFAULT_SETTINGS.funds);
    setRentError(null);
    onSaveSettings(DEFAULT_SETTINGS);
    setActiveModal(null);
    setSaveSuccess(true);
    window.setTimeout(() => setSaveSuccess(false), 2600);
  };

  const restoreTrashItem = (
    kind: 'notes' | 'deadlines' | 'events' | 'reminders' | 'docs',
    id: string
  ) => {
    onUpdateHubData((prev) => ({
      ...prev,
      [kind]: prev[kind].map((item) =>
        item.id === id ? { ...item, deletedAt: undefined } : item
      ),
    }));
  };

  const permanentDeleteTrashItem = (
    kind: 'notes' | 'deadlines' | 'events' | 'reminders' | 'docs',
    id: string
  ) => {
    onUpdateHubData((prev) => ({
      ...prev,
      [kind]: prev[kind].filter((item) => item.id !== id),
    }));
  };

  const confirmEmptyTrash = () => {
    onUpdateHubData((prev) => ({
      ...prev,
      notes: prev.notes.filter((x) => !x.deletedAt),
      deadlines: prev.deadlines.filter((x) => !x.deletedAt),
      events: prev.events.filter((x) => !x.deletedAt),
      reminders: prev.reminders.filter((x) => !x.deletedAt),
      docs: prev.docs.filter((x) => !x.deletedAt),
    }));
    setActiveModal(null);
    showToast('Đã dọn sạch thùng rác');
  };

  const confirmSignOut = async () => {
    setIsSigningOut(true);
    try {
      await onSignOut();
      setActiveModal(null);
    } finally {
      setIsSigningOut(false);
    }
  };

  const navigateSubView = (next: SubView) => {
    setSubView(next);
    setRentError(null);
    setSaveSuccess(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="max-w-xl mx-auto">
      <AnimatePresence mode="wait">
        {subView === 'root' && (
          <motion.div
            key="settings-root"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.16 }}
            className="space-y-3.5"
          >
            {/* 1. Profile Card */}
            <button
              type="button"
              onClick={openProfileModal}
              className="w-full bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 flex items-center gap-3.5 hover:border-brand-border active:scale-[0.995] transition-all cursor-pointer text-left"
            >
              <img
                src={resolvedAvatar}
                alt={displayName}
                onError={() => {
                  if (!customAvatarUrl && userPhotoUrl) setAvatarLoadFailed(true);
                }}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-full object-cover ring-2 ring-brand-border bg-slate-100 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-[17px] font-bold text-brand-primary truncate leading-snug">
                  {displayName || 'Người dùng'}
                </div>
                <div className="text-xs text-slate-500 mt-0.5 truncate">
                  {isSignedIn && userEmail ? userEmail : 'Khách'}
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
            </button>

            {/* 2. Sync Banner Card */}
            {isSignedIn ? (
              <div className="rounded-2xl p-4 bg-gradient-to-r from-[#241B17] via-[#2F211B] to-[#3B271D] text-white shadow-sm border border-brand-primary/25 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[15px] font-bold tracking-tight">Tài khoản Google</div>
                  <div className="text-xs text-amber-100/80 mt-0.5">
                    {isSyncing ? 'Đang đồng bộ...' : 'Dữ liệu tự động đồng bộ'}
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-brand-secondary shrink-0">
                  {isSyncing ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Cloud className="w-5 h-5" />
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl p-4 bg-gradient-to-r from-brand-primary via-[#EF6D25] to-brand-secondary text-white shadow-sm flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[15px] font-bold tracking-tight">Đồng bộ dữ liệu</div>
                  <div className="text-xs text-white/90 mt-0.5 leading-snug">
                    Đăng nhập Google để lưu sang máy khác
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void onGoogleSignIn()}
                  disabled={isSigningIn}
                  className="px-3.5 h-9 rounded-xl bg-white/20 hover:bg-white/30 active:scale-95 backdrop-blur-xs border border-white/35 text-white text-xs font-bold shrink-0 inline-flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60"
                >
                  {isSigningIn ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CloudUpload className="w-3.5 h-3.5" />
                  )}
                  <span>{isSigningIn ? 'Đang mở...' : 'Đăng nhập'}</span>
                </button>
              </div>
            )}

            {authError && !isSignedIn && (
              <AuthErrorNotice
                message={authError}
                kind={authErrorKind}
                variant="light"
                isRechecking={isRecheckingDomain}
                onRecheckDomain={onRecheckDomain}
              />
            )}

            {/* 3. Two-Column Quick Action Row */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => navigateSubView('defaults')}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-xs px-4 py-3.5 flex items-center gap-2.5 hover:border-brand-border active:scale-[0.985] transition-all cursor-pointer text-left"
              >
                <Sliders className="w-5 h-5 text-brand-primary shrink-0" />
                <span className="text-sm font-bold text-slate-900">Mặc định</span>
              </button>

              <button
                type="button"
                onClick={() => navigateSubView('security')}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-xs px-4 py-3.5 flex items-center gap-2.5 hover:border-brand-border active:scale-[0.985] transition-all cursor-pointer text-left"
              >
                <ShieldCheck className="w-5 h-5 text-brand-primary shrink-0" />
                <span className="text-sm font-bold text-slate-900">Bảo mật</span>
              </button>
            </div>

            {/* 3b. Theme Switcher Card (Tết Chibi / Tết Sơn Mài / Mặc định) */}
            {onChangeAppTheme && (
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[15px] font-bold text-slate-900">
                    Giao diện ứng dụng
                  </span>
                  <span className="text-[11px] font-medium text-slate-500">
                    {appTheme === 'tet-chibi'
                      ? 'Tết Chibi 2027'
                      : appTheme === 'tet2027'
                      ? 'Tết Sơn Mài 2027'
                      : 'Mặc định (Cam)'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: 'tet-chibi' as AppTheme,
                        label: 'Tết Chibi',
                        sub: 'Múa lân · Lì xì',
                        img: '/assets/tet2027/tet-chibi-emblem.jpg',
                        swatch: 'from-[#C4222A] to-[#E0A31A]',
                        crop: 'object-cover',
                      },
                      {
                        id: 'tet2027' as AppTheme,
                        label: 'Sơn Mài',
                        sub: 'Đỏ · Vàng mai',
                        img: '/assets/tet2027/tet-2027-emblem.jpg',
                        swatch: 'from-[#7A131A] to-[#D4941A]',
                        crop: 'object-cover scale-[1.24]',
                      },
                      {
                        id: 'classic' as AppTheme,
                        label: 'Mặc định',
                        sub: 'Cam hiện đại',
                        img: APP_LOGO_URL,
                        swatch: 'from-[#E85627] to-[#F79A2E]',
                        crop: 'object-cover',
                      },
                    ]
                  ).map((opt) => {
                    const selected = appTheme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onChangeAppTheme(opt.id);
                          showToast(`Đã chuyển sang giao diện ${opt.label}`);
                        }}
                        aria-pressed={selected}
                        className={`relative rounded-xl border p-2 text-left transition-all cursor-pointer flex flex-col gap-2 active:scale-[0.98] ${
                          selected
                            ? 'border-brand-primary bg-brand-soft ring-1 ring-brand-primary/30'
                            : 'border-slate-200 bg-slate-50/70 hover:bg-white hover:border-brand-border'
                        }`}
                      >
                        <div className="relative h-11 w-full rounded-lg overflow-hidden bg-slate-900/5">
                          <img
                            src={opt.img}
                            alt={opt.label}
                            referrerPolicy="no-referrer"
                            className={`w-full h-full ${opt.crop}`}
                          />
                          <div
                            className={`absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r ${opt.swatch}`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div
                            className={`text-xs font-bold leading-tight truncate ${
                              selected ? 'text-brand-deep' : 'text-slate-800'
                            }`}
                          >
                            {opt.label}
                          </div>
                          <div className="text-[10px] text-slate-500 leading-tight truncate mt-0.5">
                            {opt.sub}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {tetActive && (
                  <div className="pt-2 border-t border-slate-100 space-y-2.5">
                    {onChangeTetPetalsEnabled && (
                      <button
                        type="button"
                        onClick={() => onChangeTetPetalsEnabled(!tetPetalsEnabled)}
                        className="w-full flex items-center justify-between gap-3 py-1 cursor-pointer text-left"
                      >
                        <div>
                          <div className="text-xs font-semibold text-slate-800">
                            {appTheme === 'tet-chibi'
                              ? 'Hoa mai, đào & bao lì xì bay'
                              : 'Cánh hoa mai & đào rơi nhẹ'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Tự tắt nếu bật giảm chuyển động
                          </div>
                        </div>
                        <span
                          aria-hidden="true"
                          className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                            tetPetalsEnabled ? 'bg-brand-primary' : 'bg-slate-200'
                          }`}
                        >
                          <span
                            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                              tetPetalsEnabled ? 'translate-x-5' : 'translate-x-0.5'
                            }`}
                          />
                        </span>
                      </button>
                    )}

                    {onChangeTetBannerDismissed && (
                      <button
                        type="button"
                        onClick={() => onChangeTetBannerDismissed(!tetBannerDismissed)}
                        className="w-full flex items-center justify-between gap-3 py-1 cursor-pointer text-left"
                      >
                        <div>
                          <div className="text-xs font-semibold text-slate-800">
                            Thiệp Tết vui nhộn trên mọi màn hình
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Bánh chưng, cây đào, cây quất &amp; đếm ngược Tết
                          </div>
                        </div>
                        <span
                          aria-hidden="true"
                          className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                            !tetBannerDismissed ? 'bg-brand-primary' : 'bg-slate-200'
                          }`}
                        >
                          <span
                            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                              !tetBannerDismissed ? 'translate-x-5' : 'translate-x-0.5'
                            }`}
                          />
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 4. Grouped App Settings Card */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="px-4 pt-4 pb-2 text-[15px] font-bold text-slate-900">
                Cài đặt ứng dụng
              </div>

              <div className="divide-y divide-slate-100">
                <button
                  type="button"
                  onClick={openBrandModal}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 active:bg-slate-100/80 transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Palette className="w-5 h-5 text-slate-600 shrink-0" />
                    <span className="text-sm font-medium text-slate-800 truncate">
                      Tên &amp; biểu tượng app
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={openLoginBgModal}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 active:bg-slate-100/80 transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ImageIcon className="w-5 h-5 text-slate-600 shrink-0" />
                    <span className="text-sm font-medium text-slate-800 truncate">
                      Ảnh nền đăng nhập
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => navigateSubView('monthlyPresets')}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 active:bg-slate-100/80 transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CalendarClock className="w-5 h-5 text-slate-600 shrink-0" />
                    <span className="text-sm font-medium text-slate-800 truncate">
                      Mẫu nhắc nhở hàng tháng
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => navigateSubView('trash')}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 active:bg-slate-100/80 transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Trash2 className="w-5 h-5 text-slate-600 shrink-0" />
                    <span className="text-sm font-medium text-slate-800 truncate">
                      Thùng rác 30 ngày
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {trashItems.length > 0 && (
                      <span className="text-xs font-bold text-slate-400 font-mono-num">
                        {trashItems.length}
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </button>
              </div>
            </div>

            {/* 5. Sign Out Button */}
            <button
              type="button"
              onClick={() => setActiveModal('logoutConfirm')}
              className="w-full h-12 rounded-2xl bg-white hover:bg-rose-50 active:scale-[0.99] border border-rose-200 text-rose-600 font-bold text-sm flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Đăng xuất</span>
            </button>
          </motion.div>
        )}

        {/* LEVEL 2: Fund Defaults */}
        {subView === 'defaults' && (
          <motion.div
            key="settings-defaults"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 14 }}
            transition={{ duration: 0.16 }}
            className="space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => navigateSubView('root')}
                className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-800 hover:text-brand-primary transition-colors cursor-pointer py-1"
              >
                <ChevronLeft className="w-5 h-5" />
                <span>Cài đặt quỹ mặc định</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveModal('resetDefaultsConfirm')}
                className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Mặc định gốc</span>
              </button>
            </div>

            <form
              onSubmit={handleSaveDefaults}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-5"
            >
              {/* House Rent */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
                <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                  <ReceiptText className="w-4 h-4 text-brand-primary" />
                  <span>Tiền nhà cố định</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-7">
                    <label
                      htmlFor="house-rent-setting"
                      className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1"
                    >
                      Số tiền (VNĐ)
                    </label>
                    <div className="relative">
                      <input
                        id="house-rent-setting"
                        type="text"
                        inputMode="numeric"
                        value={houseRentInput}
                        onChange={(e) => {
                          setHouseRentInput(formatInputNumber(e.target.value));
                          setSaveSuccess(false);
                          setRentError(null);
                          rentVoice.clearFeedback();
                        }}
                        className="w-full pl-3.5 pr-16 py-2 bg-white border border-slate-300 rounded-xl text-base font-bold text-slate-900 font-mono-num focus:border-brand-primary focus:outline-none"
                        placeholder="2.500.000"
                      />
                      <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-400">₫</span>
                        <VoiceMoneyButton voice={rentVoice} size="sm" />
                      </div>
                    </div>
                    <AmountSuggestionBar
                      value={houseRentInput}
                      voice={rentVoice}
                      exampleHint="2 triệu 500"
                      onSelect={(amt) => {
                        setHouseRentInput(formatInputNumber(amt));
                        setSaveSuccess(false);
                        setRentError(null);
                      }}
                    />
                    {rawHouseRent > 0 && (
                      <div className="mt-1 text-[11px] text-brand-primary font-medium">
                        {numberToVietnameseWords(rawHouseRent)}
                      </div>
                    )}
                    {rentError && (
                      <div className="mt-1 text-[11px] text-rose-600 font-semibold">
                        {rentError}
                      </div>
                    )}
                  </div>

                  <div className="sm:col-span-5">
                    <label
                      htmlFor="house-rent-storage"
                      className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1"
                    >
                      Nơi lưu trữ
                    </label>
                    <input
                      id="house-rent-storage"
                      type="text"
                      list="storage-options"
                      value={houseRentStorage}
                      onChange={(e) => {
                        setHouseRentStorage(e.target.value);
                        setSaveSuccess(false);
                      }}
                      placeholder="SHB"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-900 focus:border-brand-primary focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Percentage Allocation */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                    <Percent className="w-4 h-4 text-brand-secondary" />
                    <span>Tỷ lệ {funds.length} quỹ</span>
                  </div>

                  <span
                    className={`px-2.5 py-0.5 rounded-lg text-xs font-bold font-mono-num inline-flex items-center gap-1.5 ${
                      isValid100Percent
                        ? 'bg-brand-soft text-brand-deep border border-brand-border'
                        : 'bg-rose-100 text-rose-800 border border-rose-300'
                    }`}
                  >
                    {isValid100Percent ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-brand-primary" />
                        <span>Tổng 100%</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                        <span>
                          {currentTotalPercent}% (
                          {differenceFrom100 > 0
                            ? `thiếu ${differenceFrom100}%`
                            : `thừa ${Math.abs(differenceFrom100)}%`}
                          )
                        </span>
                      </>
                    )}
                  </span>
                </div>

                <datalist id="storage-options">
                  {COMMON_STORAGE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt} />
                  ))}
                </datalist>

                <div className="space-y-2">
                  {funds.map((fund) => (
                    <div
                      key={fund.id}
                      className="bg-slate-50/70 border border-slate-200 rounded-xl p-3 flex flex-col gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            fund.id === 'laptop'
                              ? 'bg-[#FFF8EB] text-[#D97706]'
                              : fund.id === 'parents'
                              ? 'bg-brand-soft text-brand-primary'
                              : fund.id === 'essential'
                              ? 'bg-amber-100 text-amber-700'
                              : fund.id === 'savings'
                              ? 'bg-orange-100 text-brand-deep'
                              : fund.id === 'incidentals'
                              ? 'bg-sky-100 text-sky-700'
                              : 'bg-purple-100 text-purple-700'
                          }`}
                        >
                          <FundIcon name={fund.iconName} className="w-4 h-4" />
                        </div>
                        <div className="font-bold text-slate-900 text-xs truncate">
                          {fund.name}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          list="storage-options"
                          value={fund.storageLocation || ''}
                          onChange={(e) => handleStorageLocationChange(fund.id, e.target.value)}
                          placeholder="Nơi lưu trữ"
                          className="flex-1 min-w-0 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:border-brand-primary focus:outline-none"
                        />
                        <div className="relative w-20 shrink-0">
                          <input
                            type="text"
                            inputMode="numeric"
                            value={fund.percentage}
                            onChange={(e) => handlePercentageChange(fund.id, e.target.value)}
                            className="w-full pl-2 pr-6 py-1.5 bg-white border border-slate-200 rounded-lg text-right font-bold text-slate-900 font-mono-num text-xs focus:border-brand-primary focus:outline-none"
                          />
                          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                            %
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {saveSuccess && (
                  <div className="p-3 bg-brand-soft border border-brand-border rounded-xl text-brand-deep text-xs flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="w-4 h-4 text-brand-primary shrink-0" />
                    <span>Đã lưu cài đặt mặc định.</span>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={!isValid100Percent}
                className={`w-full h-11 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all ${
                  isValid100Percent
                    ? 'bg-gradient-to-r from-brand-primary to-brand-secondary text-white cursor-pointer shadow-xs'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Save className="w-4 h-4" />
                <span>Lưu cài đặt</span>
              </button>
            </form>
          </motion.div>
        )}

        {/* LEVEL 2: Security */}
        {subView === 'security' && (
          <motion.div
            key="settings-security"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 14 }}
            transition={{ duration: 0.16 }}
            className="space-y-3.5"
          >
            <button
              type="button"
              onClick={() => navigateSubView('root')}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-800 hover:text-brand-primary transition-colors cursor-pointer py-1"
            >
              <ChevronLeft className="w-5 h-5" />
              <span>Bảo mật</span>
            </button>

            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-brand-soft text-brand-primary flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-slate-900">
                    Khóa PIN ghi chú riêng tư
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {hubData.pinHash
                      ? 'Đang bật mã PIN 4 số.'
                      : 'Chưa đặt mã PIN bảo vệ ghi chú.'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {hubData.pinHash ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setPinDialog('verify-change')}
                      className="flex-1 h-10 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                    >
                      Đổi mã PIN
                    </button>
                    <button
                      type="button"
                      onClick={() => setPinDialog('verify-off')}
                      className="flex-1 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-xs font-bold cursor-pointer"
                    >
                      Tắt mã PIN
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPinDialog('set')}
                    className="w-full h-11 rounded-xl bg-gradient-to-r from-brand-primary to-brand-secondary text-white text-sm font-bold cursor-pointer"
                  >
                    Đặt mã PIN 4 số
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* LEVEL 2: Monthly Reminder Presets */}
        {subView === 'monthlyPresets' && (
          <motion.div
            key="settings-monthly-presets"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 14 }}
            transition={{ duration: 0.16 }}
          >
            <MonthlyPresetsSettings onBack={() => navigateSubView('root')} />
          </motion.div>
        )}

        {/* LEVEL 2: Trash */}
        {subView === 'trash' && (
          <motion.div
            key="settings-trash"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 14 }}
            transition={{ duration: 0.16 }}
            className="space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => navigateSubView('root')}
                className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-800 hover:text-brand-primary transition-colors cursor-pointer py-1"
              >
                <ChevronLeft className="w-5 h-5" />
                <span>Thùng rác 30 ngày ({trashItems.length})</span>
              </button>

              {trashItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveModal('emptyTrashConfirm')}
                  className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-xs font-bold cursor-pointer"
                >
                  Dọn sạch
                </button>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-3.5 space-y-2">
              {trashItems.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Thùng rác đang trống.
                </div>
              ) : (
                trashItems.map((item) => {
                  const daysLeft = Math.max(
                    1,
                    30 - Math.floor((Date.now() - item.deletedAt) / (1000 * 60 * 60 * 24))
                  );
                  return (
                    <div
                      key={`${item.kind}-${item.id}`}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800 truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Còn {daysLeft} ngày
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => restoreTrashItem(item.kind, item.id)}
                          className="px-2.5 py-1.5 bg-brand-soft text-brand-primary rounded-lg font-bold text-xs cursor-pointer"
                        >
                          Khôi phục
                        </button>
                        <button
                          type="button"
                          onClick={() => permanentDeleteTrashItem(item.kind, item.id)}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                          aria-label="Xóa vĩnh viễn"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hidden file inputs */}
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleAvatarSelected(e)}
        className="hidden"
      />
      <input
        ref={bgInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleBgSelected(e)}
        className="hidden"
      />

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-lg whitespace-nowrap"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Sheet Modals */}
      <AnimatePresence>
        {activeModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => {
              if (!isSigningOut && !isProcessingAvatar && !isProcessingBg) {
                setActiveModal(null);
              }
            }}
          >
            <motion.div
              initial={{ y: 50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 50, opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl space-y-4"
            >
              {/* Modal: Profile */}
              {activeModal === 'profile' && (
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-slate-900">Hồ sơ cá nhân</h2>
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-col items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      disabled={isProcessingAvatar}
                      className="relative group cursor-pointer"
                    >
                      <img
                        src={draftAvatar || (userPhotoUrl && !avatarLoadFailed ? userPhotoUrl : APP_LOGO_URL)}
                        alt="Ảnh đại diện"
                        referrerPolicy="no-referrer"
                        className="w-20 h-20 rounded-full object-cover ring-2 ring-brand-border bg-slate-100"
                      />
                      <span className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-brand-primary text-white flex items-center justify-center ring-2 ring-white shadow-xs">
                        {isProcessingAvatar ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Camera className="w-3.5 h-3.5" />
                        )}
                      </span>
                    </button>

                    {draftAvatar && (
                      <button
                        type="button"
                        onClick={() => setDraftAvatar('')}
                        className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        Dùng ảnh mặc định
                      </button>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="profile-display-name"
                      className="block text-xs font-bold text-slate-700 mb-1.5"
                    >
                      Tên hiển thị
                    </label>
                    <input
                      id="profile-display-name"
                      type="text"
                      maxLength={80}
                      value={draftName}
                      onChange={(e) => {
                        setDraftName(e.target.value);
                        setProfileError(null);
                      }}
                      placeholder="Nhập tên của bạn..."
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:bg-white focus:border-brand-primary focus:outline-none"
                    />
                  </div>

                  {profileError && (
                    <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                      {profileError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isProcessingAvatar}
                    className="w-full h-11 rounded-xl bg-gradient-to-r from-brand-primary to-brand-secondary text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                  >
                    Lưu thay đổi
                  </button>
                </form>
              )}

              {/* Modal: Brand */}
              {activeModal === 'brand' && (
                <form onSubmit={handleSaveBrand} className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-slate-900">
                      Tên &amp; biểu tượng app
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDraftBrandMode('logo')}
                      className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                        draftBrandMode === 'logo'
                          ? 'bg-brand-soft border-brand-primary text-brand-deep'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      <img
                        src={APP_LOGO_URL}
                        alt=""
                        className="w-5 h-5 rounded-md object-cover"
                      />
                      <span>Logo ứng dụng</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDraftBrandMode('emoji')}
                      className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                        draftBrandMode === 'emoji'
                          ? 'bg-brand-soft border-brand-primary text-brand-deep'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      <span className="text-base leading-none">{draftBrandEmoji || '💰'}</span>
                      <span>Biểu tượng Emoji</span>
                    </button>
                  </div>

                  {draftBrandMode === 'emoji' && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Emoji
                      </label>
                      <input
                        type="text"
                        maxLength={4}
                        value={draftBrandEmoji}
                        onChange={(e) => setDraftBrandEmoji(e.target.value)}
                        placeholder="💰"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-base text-center font-semibold focus:bg-white focus:border-brand-primary focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Tên ứng dụng
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={draftBrandName}
                      onChange={(e) => setDraftBrandName(e.target.value)}
                      placeholder="Hũ Tài Chính"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:bg-white focus:border-brand-primary focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full h-11 rounded-xl bg-gradient-to-r from-brand-primary to-brand-secondary text-white text-sm font-bold cursor-pointer"
                  >
                    Áp dụng
                  </button>
                </form>
              )}

              {/* Modal: Login Background */}
              {activeModal === 'loginBg' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">Ảnh nền đăng nhập</h2>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Tự động căn chuẩn tỷ lệ 390×844
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      disabled={isProcessingBg}
                      className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="w-32 aspect-[390/844] mx-auto rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 relative shadow-inner">
                    <img
                      src={loginBgUrl || activeThemeAssets.loginBgUrl || DEFAULT_LOGIN_BG_URL}
                      alt="Xem trước ảnh nền"
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover ${
                        appTheme === 'tet-chibi' && !loginBgUrl ? 'object-top' : 'object-center'
                      }`}
                    />
                    <div
                      className={`absolute inset-x-0 bottom-0 h-[55%] rounded-tl-[20px] pointer-events-none ${
                        tetActive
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
                      onClick={() => bgInputRef.current?.click()}
                      disabled={isProcessingBg}
                      className="w-full h-11 rounded-xl bg-gradient-to-r from-brand-primary to-brand-secondary text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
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

                    {loginBgUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          onChangeLoginBg('');
                          setActiveModal(null);
                          showToast('Đã khôi phục ảnh nền mặc định');
                        }}
                        disabled={isProcessingBg}
                        className="w-full h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Khôi phục ảnh mặc định</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Modal: Logout Confirm */}
              {activeModal === 'logoutConfirm' && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <h2 className="text-base font-bold text-slate-900">Đăng xuất?</h2>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      {isSignedIn
                        ? 'Bạn sẽ quay lại màn hình đăng nhập. Dữ liệu đã đồng bộ vẫn được lưu an toàn trong tài khoản Google.'
                        : 'Bạn sẽ quay lại màn hình đăng nhập. Dữ liệu hiện tại trên thiết bị này vẫn được giữ nguyên.'}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      disabled={isSigningOut}
                      className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={() => void confirmSignOut()}
                      disabled={isSigningOut}
                      className="h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {isSigningOut && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Modal: Reset Defaults Confirm */}
              {activeModal === 'resetDefaultsConfirm' && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <h2 className="text-base font-bold text-slate-900">
                      Khôi phục mặc định gốc?
                    </h2>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Tiền nhà và tỷ lệ 6 quỹ sẽ được đặt lại theo cấu hình ban đầu.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={confirmResetDefaults}
                      className="h-11 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-bold cursor-pointer"
                    >
                      Khôi phục
                    </button>
                  </div>
                </div>
              )}

              {/* Modal: Empty Trash Confirm */}
              {activeModal === 'emptyTrashConfirm' && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <h2 className="text-base font-bold text-slate-900">Dọn sạch thùng rác?</h2>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Tất cả {trashItems.length} mục trong thùng rác sẽ bị xóa vĩnh viễn và không
                      thể khôi phục.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={confirmEmptyTrash}
                      className="h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold cursor-pointer"
                    >
                      Xóa tất cả
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* PIN Modal */}
      {pinDialog && (
        <PinModal
          title={
            pinDialog === 'set'
              ? 'Đặt mã PIN 4 số'
              : pinDialog === 'verify-change'
              ? 'Xác nhận PIN hiện tại'
              : 'Xác nhận tắt mã PIN'
          }
          onConfirm={(entered) => {
            if (pinDialog === 'set') {
              onUpdateHubData((prev) => ({ ...prev, pinHash: entered }));
              setPinDialog(null);
              showToast('Đã lưu mã PIN');
              return true;
            }
            if (entered !== hubData.pinHash) return false;
            if (pinDialog === 'verify-change') {
              setPinDialog('set');
              return true;
            }
            onUpdateHubData((prev) => ({ ...prev, pinHash: null }));
            setPinDialog(null);
            showToast('Đã tắt mã PIN');
            return true;
          }}
          onClose={() => setPinDialog(null)}
        />
      )}
    </div>
  );
};
