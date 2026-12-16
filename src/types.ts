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
}

export interface AllocationRecord {
  id: string;
  timestamp: string; // ISO string
  formattedDate: string;
  totalIncome: number;
  houseRent: number;
  houseRentStorage?: string;
  remainingIncome: number;
  allocations: FundAllocationResult[];
  quickTransferTotal: number; // Hỗ trợ bố mẹ + Tích lũy dài hạn
  note?: string;
}

