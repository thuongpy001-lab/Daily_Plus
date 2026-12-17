/**
 * Format a number to Vietnamese currency string with dot separators
 * e.g. 15000000 -> "15.000.000" or "15.000.000 ₫"
 */
export function formatCurrencyVND(amount: number | string, includeSuffix = true): string {
  const num = typeof amount === 'string' ? parseFloat(amount) || 0 : amount;
  const formatted = Math.round(num).toLocaleString('vi-VN');
  return includeSuffix ? `${formatted} ₫` : formatted;
}

/**
 * Format exact VND number without any rounding
 */
export function formatExactCurrencyVND(amount: number, includeSuffix = true): string {
  const safeNum = Number.isFinite(amount) ? amount : 0;
  const formatted = safeNum.toLocaleString('vi-VN', { maximumFractionDigits: 6 });
  return includeSuffix ? `${formatted} ₫` : formatted;
}

/**
 * Format a number to clean dot-separated string for inputs
 * e.g. "15000000" -> "15.000.000"
 */
export function formatInputNumber(value: string | number): string {
  if (value === '' || value === null || value === undefined) return '';
  // Remove all non-digit characters
  const cleanStr = String(value).replace(/\D/g, '');
  if (!cleanStr) return '';
  const num = parseInt(cleanStr, 10);
  if (isNaN(num)) return '';
  return num.toLocaleString('vi-VN');
}

/**
 * Parse a dot-formatted string into raw integer number
 * e.g. "15.000.000" -> 15000000
 */
export function parseFormattedNumber(value: string): number {
  if (!value) return 0;
  const cleanStr = String(value).replace(/\D/g, '');
  const num = parseInt(cleanStr, 10);
  return isNaN(num) ? 0 : num;
}

/**
 * Format timestamp to Vietnamese date-time string
 */
export function formatDateTimeVN(dateInput: Date | string | number): string {
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  
  const pad = (n: number) => n.toString().padStart(2, '0');
  const day = pad(d.getDate());
  const month = pad(d.getMonth() + 1);
  const year = d.getFullYear();
  const hours = pad(d.getHours());
  const minutes = pad(d.getMinutes());

  return `${hours}:${minutes} - ${day}/${month}/${year}`;
}

/**
 * Convert number to Vietnamese words for clear financial confirmation
 * e.g. 15000000 -> "Mười lăm triệu đồng"
 */
const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const UNITS = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];

function readGroup(group: string): string {
  let result = '';
  const num = parseInt(group, 10);
  if (num === 0) return '';

  const a = Math.floor(num / 100);
  const b = Math.floor((num % 100) / 10);
  const c = num % 10;

  if (a > 0 || group.length === 3) {
    result += DIGITS[a] + ' trăm ';
  }

  if (b === 0 && c !== 0) {
    if (a > 0 || group.length === 3) result += 'lẻ ';
    result += DIGITS[c];
  } else if (b === 1) {
    result += 'mười ';
    if (c === 1) result += 'một';
    else if (c === 5) result += 'lăm';
    else if (c !== 0) result += DIGITS[c];
  } else if (b > 1) {
    result += DIGITS[b] + ' mươi ';
    if (c === 1) result += 'mốt';
    else if (c === 5) result += 'lăm';
    else if (c !== 0) result += DIGITS[c];
  }

  return result.trim();
}

export function numberToVietnameseWords(amount: number): string {
  if (amount <= 0) return 'Không đồng';
  
  const str = Math.round(amount).toString();
  const groups: string[] = [];
  
  for (let i = str.length; i > 0; i -= 3) {
    groups.unshift(str.substring(Math.max(0, i - 3), i));
  }

  let result = '';
  for (let i = 0; i < groups.length; i++) {
    const groupRead = readGroup(groups[i]);
    if (groupRead !== '') {
      result += groupRead + ' ' + UNITS[groups.length - 1 - i] + ' ';
    }
  }

  result = result.trim().replace(/\s+/g, ' ');
  if (!result) return 'Không đồng';

  // Capitalize first letter
  const finalStr = result.charAt(0).toUpperCase() + result.slice(1) + ' đồng';
  return finalStr;
}
