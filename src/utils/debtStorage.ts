import { DebtFund } from '../types';
import { STORAGE_KEYS } from '../constants';

export function loadInitialDebtFunds(): DebtFund[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DEBT_FUNDS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is DebtFund => Boolean(item && typeof item === 'object' && typeof item.id === 'string'))
      .map((fund) => ({
        ...fund,
        title: typeof fund.title === 'string' && fund.title.trim() ? fund.title : 'Quỹ nợ',
        fundDate: typeof fund.fundDate === 'string' ? fund.fundDate : new Date().toISOString().slice(0, 10),
        entries: (Array.isArray(fund.entries) ? fund.entries : [])
          .filter((e) => e && typeof e === 'object' && typeof e.id === 'string')
          .map((e) => ({
            id: e.id,
            amount: Number.isFinite(Number(e.amount)) ? Math.max(0, Math.round(Number(e.amount))) : 0,
            ...(typeof e.detail === 'string' && e.detail.trim() ? { detail: e.detail.trim() } : {}),
            ...(e.paid ? { paid: true } : {}),
            createdAt: typeof e.createdAt === 'string' ? e.createdAt : new Date().toISOString(),
          })),
        createdAt: typeof fund.createdAt === 'string' ? fund.createdAt : new Date().toISOString(),
        updatedAt: typeof fund.updatedAt === 'string' ? fund.updatedAt : new Date().toISOString(),
      }));
  } catch {
    return [];
  }
}

export function persistDebtFunds(list: DebtFund[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEYS.DEBT_FUNDS, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function getDebtFundTotals(fund: DebtFund): {
  totalRecorded: number;
  totalPaid: number;
  totalRemaining: number;
  paidCount: number;
  unpaidCount: number;
} {
  let totalRecorded = 0;
  let totalPaid = 0;
  let paidCount = 0;
  let unpaidCount = 0;
  for (const entry of fund.entries) {
    const amt = Math.round(Number(entry.amount) || 0);
    if (amt <= 0) continue;
    totalRecorded += amt;
    if (entry.paid) {
      totalPaid += amt;
      paidCount += 1;
    } else {
      unpaidCount += 1;
    }
  }
  return {
    totalRecorded,
    totalPaid,
    totalRemaining: Math.max(0, totalRecorded - totalPaid),
    paidCount,
    unpaidCount,
  };
}
