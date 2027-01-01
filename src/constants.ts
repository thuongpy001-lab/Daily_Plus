import { AppSettings, FundRule } from './types';

export const DEFAULT_FUNDS: FundRule[] = [
  {
    id: 'laptop',
    name: 'Tiết kiệm mua Laptop',
    percentage: 25,
    description: 'Tích lũy mua máy tính, công cụ làm việc & học tập',
    iconName: 'Laptop',
    colorClass: 'emerald',
    isQuickTransferTarget: false,
    storageLocation: 'ZaloPay',
  },
  {
    id: 'parents',
    name: 'Hỗ trợ bố mẹ',
    percentage: 15,
    description: 'Chuyển tiền phụng dưỡng, biếu gia đình hàng tháng',
    iconName: 'HeartHandshake',
    colorClass: 'rose',
    isQuickTransferTarget: false,
    storageLocation: 'MoMo (Bố mẹ)',
  },
  {
    id: 'essential',
    name: 'Chi tiêu thiết yếu',
    percentage: 35,
    description: 'Ăn uống, xăng xe, điện thoại, nhu yếu phẩm & sức khỏe',
    iconName: 'ShoppingCart',
    colorClass: 'amber',
    isQuickTransferTarget: false,
    storageLocation: 'BIDV',
  },
  {
    id: 'savings',
    name: 'Tích lũy dài hạn / dự phòng',
    percentage: 15,
    description: 'Quỹ khẩn cấp 3-6 tháng, gửi tiết kiệm sinh lời an toàn',
    iconName: 'PiggyBank',
    colorClass: 'indigo',
    isQuickTransferTarget: false,
    storageLocation: 'MoMo (Tích lũy)',
  },
  {
    id: 'entertainment',
    name: 'Vui chơi',
    percentage: 5,
    description: 'Gặp gỡ bạn bè, cafe, giải trí & thư giãn',
    iconName: 'Sparkles',
    colorClass: 'purple',
    isQuickTransferTarget: false,
    storageLocation: 'SHB',
  },
  {
    id: 'incidentals',
    name: 'Phát sinh',
    percentage: 5,
    description: 'Chi tiêu đột xuất, hiếu hỉ, sửa chữa & ngoài kế hoạch',
    iconName: 'Zap',
    colorClass: 'sky',
    isQuickTransferTarget: false,
    storageLocation: 'SHB',
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  houseRent: 2500000, // 2.500.000 VNĐ
  houseRentStorage: 'SHB',
  funds: DEFAULT_FUNDS,
};

export const APP_LOGO_URL = '/assets/aistudio/logo_app_019ea5c7.png';
export const DEFAULT_LOGIN_BG_URL = '/assets/aistudio/image_8437bb9b.png';
export const TET_BANNER_URL = '/assets/tet2027/tet-2027-banner.jpg';
export const TET_LOGIN_BG_URL = '/assets/tet2027/tet-2027-login-bg.jpg';
export const TET_EMBLEM_URL = '/assets/tet2027/tet-2027-emblem.jpg';
export const TET_CHIBI_BANNER_URL = '/assets/tet2027/tet-chibi-banner.jpg';
export const TET_CHIBI_LOGIN_BG_URL = '/assets/tet2027/tet-chibi-login-bg.jpg';
export const TET_CHIBI_EMBLEM_URL = '/assets/tet2027/tet-chibi-emblem.jpg';
export const TET_NORTH_BUDGET_BANNER_URL = '/assets/tet2027/tet-north-budget.jpg';
export const TET_NORTH_HUB_BANNER_URL = '/assets/tet2027/tet-north-hub.jpg';
export const TET_NORTH_SETTINGS_BANNER_URL = '/assets/tet2027/tet-north-settings.jpg';
export const TET_NORTH_HISTORY_BANNER_URL = '/assets/tet2027/tet-north-history.jpg';

export const STORAGE_KEYS = {
  SETTINGS: 'qltc_settings_v1',
  HISTORY: 'qltc_history_v1',
  CURRENT_INPUT: 'qltc_current_input_v1',
  BUDGET_SESSIONS: 'qltc_budget_sessions_v1',
  BUDGET_ACTIVE_SESSION: 'qltc_budget_active_session_v1',
  BUDGET_IMAGES: 'qltc_budget_images_v1',
  BUDGET_ENTRY_IMAGES: 'qltc_budget_entry_images_v1',
  GUEST_MODE: 'qltc_guest_mode_v1',
  LOGIN_BG: 'qltc_login_bg_v1',
  USER_AVATAR: 'qltc_user_avatar_v1',
  USER_DISPLAY_NAME: 'qltc_user_display_name_v1',
  MONTHLY_PRESETS: 'qltc_monthly_presets_v1',
  MONTHLY_COMPLETIONS: 'qltc_monthly_completions_v1',
  APP_THEME: 'qltc_app_theme_v1',
  TET_PETALS: 'qltc_tet_petals_v1',
  TET_BANNER_DISMISSED: 'qltc_tet_banner_dismissed_v1',
  DEBT_FUNDS: 'qltc_debt_funds_v1',
};
