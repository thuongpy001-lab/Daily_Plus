import { FundRule, FundAllocationResult } from '../types';

/**
 * Calculates fund allocations with mathematical precision using the Largest Remainder Method (Hare-Niemeyer).
 * Guarantees that the sum of all allocated amounts EXACTLY equals remainingIncome with 0 dong discrepancy.
 */
export function calculateExactAllocations(
  remainingIncome: number,
  funds: FundRule[]
): FundAllocationResult[] {
  if (remainingIncome <= 0 || funds.length === 0) {
    return funds.map((fund) => ({
      fundId: fund.id,
      name: fund.name,
      percentage: fund.percentage,
      amount: 0,
      description: fund.description,
      isQuickTransferTarget: !!fund.isQuickTransferTarget,
      iconName: fund.iconName,
      colorClass: fund.colorClass,
      storageLocation: fund.storageLocation || 'Khác',
    }));
  }

  // Calculate raw theoretical amount and floor integer amount
  const fundEntries = funds.map((fund, index) => {
    const rawAmount = (remainingIncome * fund.percentage) / 100;
    const floorAmount = Math.floor(rawAmount);
    const remainder = rawAmount - floorAmount;

    return {
      fund,
      index,
      floorAmount,
      remainder,
      finalAmount: floorAmount,
    };
  });

  // Calculate the total allocated by floors
  const allocatedFloorSum = fundEntries.reduce((acc, curr) => acc + curr.floorAmount, 0);
  const remainingDifference = remainingIncome - allocatedFloorSum; // Guaranteed integer: 0 <= remainingDifference < funds.length

  // Sort by highest remainder descending (if equal, prefer higher percentage or first declared)
  const sortedByRemainder = [...fundEntries].sort((a, b) => {
    if (b.remainder !== a.remainder) {
      return b.remainder - a.remainder;
    }
    if (b.fund.percentage !== a.fund.percentage) {
      return b.fund.percentage - a.fund.percentage;
    }
    return a.index - b.index;
  });

  // Distribute the exact remainder dongs (+1 dong to top funds with highest remainders)
  for (let i = 0; i < remainingDifference; i++) {
    const entryToIncrement = sortedByRemainder[i];
    fundEntries[entryToIncrement.index].finalAmount += 1;
  }

  return fundEntries.map((entry) => ({
    fundId: entry.fund.id,
    name: entry.fund.name,
    percentage: entry.fund.percentage,
    amount: entry.finalAmount,
    description: entry.fund.description,
    isQuickTransferTarget: !!entry.fund.isQuickTransferTarget,
    iconName: entry.fund.iconName,
    colorClass: entry.fund.colorClass,
    storageLocation: entry.fund.storageLocation || 'Khác',
  }));
}
