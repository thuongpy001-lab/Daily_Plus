import * as XLSX from 'xlsx';
import { AllocationRecord } from '../types';

/**
 * Export history records to Excel (.xlsx) file
 */
export function exportRecordsToExcel(records: AllocationRecord[], filenamePrefix = 'Lich_Su_Chia_Quy_Tai_Chinh'): void {
  if (!records || records.length === 0) {
    throw new Error('Chưa có dữ liệu lịch sử để xuất Excel.');
  }

  // Transform records into rows matching the required columns
  const dataRows = records.map((rec, index) => {
    // Extract fund values by ID or name
    const laptop = rec.allocations.find((f) => f.fundId === 'laptop' || f.name.includes('Laptop'))?.amount || 0;
    const parents = rec.allocations.find((f) => f.fundId === 'parents' || f.name.includes('bố mẹ'))?.amount || 0;
    const essential = rec.allocations.find((f) => f.fundId === 'essential' || f.name.includes('thiết yếu'))?.amount || 0;
    const savings = rec.allocations.find((f) => f.fundId === 'savings' || f.name.includes('Tích lũy'))?.amount || 0;
    const entertainment = rec.allocations.find((f) => f.fundId === 'entertainment' || f.name.includes('Vui chơi'))?.amount || 0;
    const incidentals = rec.allocations.find((f) => f.fundId === 'incidentals' || f.name.includes('Phát sinh'))?.amount || 0;

    // Any other custom funds
    const otherFunds = rec.allocations
      .filter((f) => !['laptop', 'parents', 'essential', 'savings', 'entertainment', 'incidentals'].includes(f.fundId))
      .map((f) => `${f.name} (${f.storageLocation || 'Khác'}): ${f.amount.toLocaleString('vi-VN')}đ`)
      .join('; ');

    const totalSHB =
      ((rec.houseRentStorage || 'SHB').toUpperCase() === 'SHB' ? rec.houseRent : 0) +
      rec.allocations
        .filter((f) => (f.storageLocation || '').toUpperCase() === 'SHB')
        .reduce((sum, f) => sum + f.amount, 0);
    const totalZaloPay = laptop;
    const totalBIDV = essential;

    return {
      'STT': index + 1,
      'Ngày giờ': rec.formattedDate,
      'Tổng thu nhập (VNĐ)': rec.totalIncome,
      'Tiền nhà [SHB] (VNĐ)': rec.houseRent,
      'Thu nhập còn lại (VNĐ)': rec.remainingIncome,
      'Tiết kiệm mua Laptop [ZaloPay] (VNĐ)': laptop,
      'Hỗ trợ bố mẹ [MoMo (Bố mẹ)] (VNĐ)': parents,
      'Chi tiêu thiết yếu [BIDV] (VNĐ)': essential,
      'Tích lũy dài hạn / dự phòng [MoMo (Tích lũy)] (VNĐ)': savings,
      'Vui chơi (VNĐ)': entertainment,
      'Phát sinh (VNĐ)': incidentals,
      'Chuyển MoMo - Bố mẹ (VNĐ)': parents,
      'Chuyển MoMo - Tích lũy (VNĐ)': savings,
      'Tổng nạp SHB (VNĐ)': totalSHB,
      'Tổng nạp BIDV (Thiết yếu) (VNĐ)': totalBIDV,
      'Tổng nạp ZaloPay (Mua Laptop) (VNĐ)': totalZaloPay,
      'Ghi chú': rec.note || (otherFunds ? `Quỹ khác: ${otherFunds}` : ''),
    };
  });

  // Create worksheet
  const worksheet = XLSX.utils.json_to_sheet(dataRows);

  // Auto-fit column widths
  const columnKeys = Object.keys(dataRows[0] || {});
  const colWidths = columnKeys.map((key) => {
    let maxLength = key.length;
    dataRows.forEach((row) => {
      const val = row[key as keyof typeof row];
      const strVal = typeof val === 'number' ? val.toLocaleString('vi-VN') : String(val || '');
      if (strVal.length > maxLength) {
        maxLength = strVal.length;
      }
    });
    return { wch: Math.max(maxLength + 3, 12) };
  });

  worksheet['!cols'] = colWidths;

  // Create workbook
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Lịch Sử Chia Quỹ');

  // Generate file name with current date timestamp
  const now = new Date();
  const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  const filename = `${filenamePrefix}_${dateStr}.xlsx`;

  // Write and trigger browser download
  XLSX.writeFile(workbook, filename);
}

/**
 * Export a single allocation calculation to Excel
 */
export function exportSingleRecordToExcel(record: AllocationRecord): void {
  exportRecordsToExcel([record], `Phan_Bo_Thu_Nhap_${record.totalIncome}`);
}
