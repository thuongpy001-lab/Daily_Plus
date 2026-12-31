/**
 * Parses spoken Vietnamese currency expressions into an integer VND amount.
 * Examples:
 * - "15 triệu" -> 15000000
 * - "mười lăm triệu năm trăm nghìn" -> 15500000
 * - "15 triệu rưỡi" -> 15500000
 * - "hai mươi lăm triệu" -> 25000000
 * - "12 phẩy 5 triệu" -> 12500000
 * - "15 triệu 350" -> 15350000
 * - "lương tháng này 18 triệu 200 nghìn" -> 18200000
 */

const DIGIT_WORDS: Record<string, number> = {
  'không': 0,
  'linh': 0,
  'lẻ': 0,
  'một': 1,
  'mốt': 1,
  'hai': 2,
  'ba': 3,
  'bốn': 4,
  'tư': 4,
  'năm': 5,
  'lăm': 5,
  'nhăm': 5,
  'sáu': 6,
  'bảy': 7,
  'bẩy': 7,
  'tám': 8,
  'chín': 9,
};

const TENS_CONTINUATION_WORDS = new Set(['mốt', 'tư', 'lăm', 'nhăm']);

const SCALE_WORDS: Record<string, number> = {
  'tỷ': 1_000_000_000,
  'tỉ': 1_000_000_000,
  'triệu': 1_000_000,
  'củ': 1_000_000,
  'nghìn': 1_000,
  'ngàn': 1_000,
  'k': 1_000,
};

export function parseVietnameseSpokenNumber(transcript: string): number | null {
  if (!transcript || !transcript.trim()) return null;

  let text = transcript
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim();

  // Remove currency words
  text = text.replace(/\b(vnđ|vnd|đồng|đ)\b/gi, ' ');

  // Normalize shorthand suffixes attached to numbers: "15tr", "500k", "2tỷ"
  text = text
    .replace(/(\d+(?:[.,]\d+)?)\s*(tr|triệu)\b/gi, '$1 triệu ')
    .replace(/(\d+(?:[.,]\d+)?)\s*(tỷ|tỉ)\b/gi, '$1 tỷ ')
    .replace(/(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn)\b/gi, '$1 nghìn ');

  // Collapse spaces and normalize "phẩy" / "chấm" when used as decimal separator
  text = text.replace(/\s+(phẩy|chấm)\s+/gi, '.');

  // Check if the entire expression is a pure formatted integer like "15.000.000" or "15 000 000" or "15000000"
  const pureMatch = text.trim().match(/^(\d{1,3}(?:[.,\s]\d{3})+|\d+)$/);
  if (pureMatch) {
    const num = parseInt(pureMatch[1].replace(/[.,\s]/g, ''), 10);
    return isNaN(num) || num <= 0 ? null : num;
  }

  // Strip thousand-separator dots/commas (e.g. "15.000.000" -> "15000000"), while keeping decimals like "15.5" or "15,5"
  text = text.replace(/\b(\d{1,3}(?:[.,]\d{3})+)\b/g, (m) => m.replace(/[.,]/g, ''));
  text = text.replace(/(\d+),(\d{1,2})\b/g, '$1.$2');

  // Tokenize
  const rawTokens = text
    .replace(/[^\p{L}\p{N}.]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);

  // Convert word-decimals like "mười lăm.năm" or "15.năm" if "phẩy" joined two words
  const tokens: string[] = [];
  for (const tok of rawTokens) {
    if (tok.includes('.') && !/^\d+(\.\d+)?$/.test(tok)) {
      const parts = tok.split('.');
      if (parts.length === 2 && DIGIT_WORDS[parts[1]] !== undefined) {
        const leftNum = DIGIT_WORDS[parts[0]] !== undefined ? DIGIT_WORDS[parts[0]] : parseFloat(parts[0]);
        if (!isNaN(leftNum)) {
          tokens.push(`${leftNum}.${DIGIT_WORDS[parts[1]]}`);
          continue;
        }
      }
      tokens.push(...parts.filter(Boolean));
    } else {
      tokens.push(tok);
    }
  }

  let total = 0;
  let group = 0;
  let hasAnyNumber = false;
  let lastScale = 0;
  let lastSubUnit = 0; // tracks 'trăm' (100) or 'chục'/'mười' (10) within current group
  let prevTokenWasDigit = false;
  let prevTokenWasZero = false;
  let prevDigitValue = 0;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];

    // Numeric token (integer or decimal like 15 or 15.5)
    if (/^\d+(\.\d+)?$/.test(tok)) {
      const val = parseFloat(tok);
      hasAnyNumber = true;
      group += val;
      prevTokenWasDigit = Number.isInteger(val) && val >= 1 && val <= 9;
      prevTokenWasZero = val === 0;
      prevDigitValue = val;
      continue;
    }

    // Digit word ("một", "hai", ...)
    if (DIGIT_WORDS[tok] !== undefined) {
      const val = DIGIT_WORDS[tok];
      hasAnyNumber = true;

      if (prevTokenWasDigit && TENS_CONTINUATION_WORDS.has(tok) && prevDigitValue >= 2 && prevDigitValue <= 9) {
        // e.g. "hai lăm" -> 25, "ba tư" -> 34
        group = group - prevDigitValue + prevDigitValue * 10 + val;
        prevTokenWasDigit = false;
        prevTokenWasZero = false;
      } else {
        group += val;
        prevTokenWasDigit = val >= 1 && val <= 9;
        prevTokenWasZero = val === 0;
        prevDigitValue = val;
      }
      continue;
    }

    // "mười" -> 10
    if (tok === 'mười') {
      hasAnyNumber = true;
      group += 10;
      lastSubUnit = 10;
      prevTokenWasDigit = false;
      prevTokenWasZero = false;
      continue;
    }

    // "mươi" / "chục" -> multiply previous digit by 10
    if (tok === 'mươi' || tok === 'chục') {
      hasAnyNumber = true;
      if (prevTokenWasDigit) {
        group = group - prevDigitValue + prevDigitValue * 10;
      } else if (group === 0 && !prevTokenWasZero) {
        group = 10;
      }
      lastSubUnit = 10;
      prevTokenWasDigit = false;
      prevTokenWasZero = false;
      continue;
    }

    // "trăm" -> multiply previous digit by 100
    if (tok === 'trăm') {
      hasAnyNumber = true;
      if (prevTokenWasDigit) {
        group = group - prevDigitValue + prevDigitValue * 100;
      } else if (group === 0 && !prevTokenWasZero) {
        group = 100;
      }
      lastSubUnit = 100;
      prevTokenWasDigit = false;
      prevTokenWasZero = false;
      continue;
    }

    // "rưỡi" / "rưởi" -> add half of the most recent scale or sub-unit
    if (tok === 'rưỡi' || tok === 'rưởi') {
      hasAnyNumber = true;
      if (group === 0 && lastScale > 0) {
        total += lastScale / 2;
      } else if (lastSubUnit > 0) {
        group += lastSubUnit / 2;
      } else if (group > 0) {
        group += 0.5;
      }
      prevTokenWasDigit = false;
      prevTokenWasZero = false;
      continue;
    }

    // Scale words ("tỷ", "triệu", "nghìn")
    if (SCALE_WORDS[tok] !== undefined) {
      const scale = SCALE_WORDS[tok];
      hasAnyNumber = true;
      const multiplier = group > 0 ? group : 1;
      total += multiplier * scale;
      group = 0;
      lastScale = scale;
      lastSubUnit = 0;
      prevTokenWasDigit = false;
      prevTokenWasZero = false;
      continue;
    }

    // Unknown filler word (e.g., "lương", "tháng", "này", "khoảng"): reset digit-pair state
    prevTokenWasDigit = false;
    prevTokenWasZero = false;
  }

  if (!hasAnyNumber) return null;

  // Handle trailing shorthand after a scale:
  // e.g. "15 triệu 5" -> 15_500_000, "15 triệu 500" -> 15_500_000, "1 tỷ 2" -> 1_200_000_000
  if (group > 0 && lastScale >= 1000 && lastSubUnit === 0) {
    if (group < 10) {
      total += group * (lastScale / 10);
    } else if (group < 100 && lastScale >= 10000) {
      total += group * (lastScale / 100);
    } else if (group < 1000 && lastScale >= 1_000_000) {
      total += group * (lastScale / 1000);
    } else {
      total += group;
    }
  } else {
    total += group;
  }

  const finalAmount = Math.round(total);
  return finalAmount > 0 ? finalAmount : null;
}

/**
 * Generates compact quick-pick VND suggestions from a typed number.
 * Examples:
 * - "4" -> [4000, 40000, 400000, 4000000]
 * - "45" -> [45000, 450000, 4500000, 45000000]
 * - "150" -> [150000, 1500000, 15000000, 150000000]
 * - "4.000" -> [40000, 400000, 4000000, 40000000]
 */
export function getAmountSuggestions(
  rawInput: string | number,
  options?: { maxCount?: number; maxValue?: number }
): number[] {
  const maxCount = options?.maxCount ?? 4;
  const maxValue = options?.maxValue ?? 500_000_000;

  const digits =
    typeof rawInput === 'number'
      ? Number.isFinite(rawInput) && rawInput > 0
        ? String(Math.floor(rawInput))
        : ''
      : String(rawInput || '').replace(/[^\d]/g, '');

  if (!digits) return [];
  const base = parseInt(digits, 10);
  if (!Number.isFinite(base) || base <= 0 || base >= maxValue) return [];

  const results: number[] = [];
  let candidate = base < 1000 ? base * 1000 : base * 10;

  // Skip values that would just match a weird sub-1000 number
  while (candidate < 1000 && candidate <= maxValue) {
    candidate *= 10;
  }

  while (results.length < maxCount && candidate <= maxValue) {
    if (candidate > base) {
      results.push(candidate);
    }
    candidate *= 10;
  }

  return results;
}

