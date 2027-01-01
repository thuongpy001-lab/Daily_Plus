export interface FundRule {
  id: string;
  name: string;
  percentage: number;
  description: string;
  iconName: string;
  colorClass: string;
  isQuickTransferTarget?: boolean;
  storageLocation?: string; // e.g. "SHB", "MoMo", "ZaloPay", "BIDV"
}

export interface AppSettings {
  houseRent: number;
  houseRentStorage?: string; // e.g. "SHB"
  funds: FundRule[];
}

export interface FundAllocationResult {
  fundId: string;
  name: string;
  percentage: number;
  amount: number;
  description: string;
  isQuickTransferTarget: boolean;
  iconName: string;
  colorClass: string;
  storageLocation?: string; // e.g. "SHB", "MoMo", "ZaloPay", "BIDV"
  transferred?: boolean; // Checked off when user has transferred this fund
}

export interface AllocationRecord {
  id: string;
  timestamp: string; // ISO string
  formattedDate: string;
  totalIncome: number;
  houseRent: number;
  houseRentStorage?: string;
  houseRentTransferred?: boolean; // Checked off when user has transferred house rent
  remainingIncome: number;
  allocations: FundAllocationResult[];
  quickTransferTotal: number; // Hỗ trợ bố mẹ + Tích lũy dài hạn
  note?: string;
}

export interface BudgetEntry {
  id: string;
  amount: number; // Exact integer VND, required > 0
  detail?: string; // Optional note
  createdAt: string; // ISO string
  image?: string; // Local-only compressed JPEG data URL (not synced to Firestore)
}

export interface BudgetSession {
  id: string;
  title?: string;
  sessionDate: string; // YYYY-MM-DD used for Month/Year filtering
  budgetAmount: number; // Số tiền chi tiêu hạn mức
  entries: BudgetEntry[];
  images?: string[]; // Compressed data URLs of attached photos
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
}

export interface DebtEntry {
  id: string;
  amount: number; // Exact integer VND, required > 0
  detail?: string; // Nội dung khoản nợ
  paid?: boolean; // Đã trả hay chưa
  createdAt: string; // ISO string
}

export interface DebtFund {
  id: string;
  title: string; // Tên quỹ nợ
  fundDate: string; // YYYY-MM-DD
  note?: string; // Ghi chú ngắn
  entries: DebtEntry[];
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
}
