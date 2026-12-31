import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Calculator, Check, Copy, Delete, X } from 'lucide-react';
import { safeGetLocalStorage, safeSetLocalStorage } from '../utils/imageUtils';

export interface CalculatorState {
  expression: string;
  justEvaluated: boolean;
}

const CALC_STORAGE_KEY = 'qltc_quick_calc_v1';

export function loadCalculatorState(): CalculatorState {
  const raw = safeGetLocalStorage(CALC_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<CalculatorState>;
      if (typeof parsed.expression === 'string') {
        return {
          expression: parsed.expression.slice(0, 120),
          justEvaluated: Boolean(parsed.justEvaluated),
        };
      }
    } catch {
      // Ignore corrupt cache
    }
  }
  return { expression: '', justEvaluated: false };
}

export function saveCalculatorState(state: CalculatorState): void {
  try {
    safeSetLocalStorage(CALC_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage error
  }
}

const OPERATORS = new Set(['+', '-', '*', '/']);

function tokenize(expr: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (ch === ' ') {
      i += 1;
      continue;
    }
    if (
      (ch >= '0' && ch <= '9') ||
      ch === '.' ||
      (ch === '-' && (tokens.length === 0 || OPERATORS.has(tokens[tokens.length - 1])))
    ) {
      let num = ch;
      i += 1;
      while (i < expr.length && ((expr[i] >= '0' && expr[i] <= '9') || expr[i] === '.')) {
        num += expr[i];
        i += 1;
      }
      if (num === '-' || num === '.') return [];
      tokens.push(num);
      continue;
    }
    if (OPERATORS.has(ch) || ch === '%') {
      tokens.push(ch);
      i += 1;
      continue;
    }
    return [];
  }
  return tokens;
}

function evaluateExpression(rawExpr: string): number | null {
  const trimmed = rawExpr.trim();
  if (!trimmed) return null;

  // Strip trailing operators for live preview
  let expr = trimmed;
  while (expr.length > 0 && OPERATORS.has(expr[expr.length - 1])) {
    expr = expr.slice(0, -1);
  }
  if (!expr) return null;

  const rawTokens = tokenize(expr);
  if (rawTokens.length === 0) return null;

  // Resolve postfix '%' cleanly (e.g., 200*10% -> 200*0.1, 500+10% -> 500+50)
  const values: number[] = [];
  const ops: string[] = [];

  for (let i = 0; i < rawTokens.length; i += 1) {
    const tok = rawTokens[i];
    if (tok === '%') {
      if (values.length === 0) return null;
      const lastVal = values.pop()!;
      const prevOp = ops[ops.length - 1];
      if ((prevOp === '+' || prevOp === '-') && values.length > 0) {
        values.push((values[values.length - 1] * lastVal) / 100);
      } else {
        values.push(lastVal / 100);
      }
      continue;
    }
    if (OPERATORS.has(tok)) {
      ops.push(tok);
      continue;
    }
    const num = Number(tok);
    if (!Number.isFinite(num)) return null;
    values.push(num);
  }

  if (values.length === 0) return null;
  // Drop stray trailing operator if any
  const activeOps = ops.slice(0, Math.max(0, values.length - 1));

  // Pass 1: multiplication and division
  const addValues: number[] = [values[0]];
  const addOps: string[] = [];
  for (let i = 0; i < activeOps.length; i += 1) {
    const op = activeOps[i];
    const nextVal = values[i + 1];
    if (op === '*') {
      addValues[addValues.length - 1] *= nextVal;
    } else if (op === '/') {
      if (nextVal === 0) return null;
      addValues[addValues.length - 1] /= nextVal;
    } else {
      addOps.push(op);
      addValues.push(nextVal);
    }
  }

  // Pass 2: addition and subtraction
  let result = addValues[0];
  for (let i = 0; i < addOps.length; i += 1) {
    result = addOps[i] === '+' ? result + addValues[i + 1] : result - addValues[i + 1];
  }

  if (!Number.isFinite(result)) return null;
  // Round floating-point noise (e.g., 0.1 + 0.2 = 0.30000000000000004)
  return Math.round(result * 1e8) / 1e8;
}

function formatNumberVi(value: number): string {
  const abs = Math.abs(value);
  const rounded = Math.round(abs * 1e6) / 1e6;
  const parts = String(rounded).split('.');
  const intFormatted = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const sign = value < 0 && rounded !== 0 ? '-' : '';
  return parts.length > 1 ? `${sign}${intFormatted},${parts[1]}` : `${sign}${intFormatted}`;
}

function formatExpressionDisplay(expr: string): string {
  if (!expr) return '0';
  return expr
    .replace(/\d+(\.\d*)?/g, (num) => {
      const [intPart, decPart] = num.split('.');
      const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
      return decPart !== undefined ? `${formattedInt},${decPart}` : formattedInt;
    })
    .replace(/\*/g, ' × ')
    .replace(/\//g, ' ÷ ')
    .replace(/\+/g, ' + ')
    .replace(/-/g, ' − ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function getLastNumberSegment(expr: string): string {
  const match = expr.match(/(\d+(?:\.\d*)?)$/);
  return match ? match[1] : '';
}

interface CalculatorPopupProps {
  open: boolean;
  onClose: () => void;
  state: CalculatorState;
  onChangeState: (next: CalculatorState) => void;
}

export const CalculatorPopup: React.FC<CalculatorPopupProps> = ({
  open,
  onClose,
  state,
  onChangeState,
}) => {
  const [copied, setCopied] = useState(false);

  const previewResult = useMemo(() => evaluateExpression(state.expression), [state.expression]);
  const hasOperator = useMemo(
    () => /[+\-*/%]/.test(state.expression.replace(/^-/, '')),
    [state.expression]
  );

  const appendDigit = (digits: string) => {
    const base = state.justEvaluated ? '' : state.expression;
    if (base.length >= 100) return;

    const lastSeg = getLastNumberSegment(base);
    if (digits === '000' && (!lastSeg || lastSeg === '0')) {
      return;
    }
    if (lastSeg === '0' && !lastSeg.includes('.')) {
      if (digits === '0' || digits === '000') return;
      onChangeState({
        expression: base.slice(0, -1) + digits,
        justEvaluated: false,
      });
      return;
    }
    onChangeState({ expression: base + digits, justEvaluated: false });
  };

  const appendDecimal = () => {
    const base = state.justEvaluated ? '' : state.expression;
    const lastSeg = getLastNumberSegment(base);
    if (lastSeg.includes('.')) return;
    if (!lastSeg) {
      onChangeState({ expression: base + '0.', justEvaluated: false });
      return;
    }
    onChangeState({ expression: base + '.', justEvaluated: false });
  };

  const appendOperator = (op: '+' | '-' | '*' | '/') => {
    const cur = state.expression;
    if (!cur) {
      if (op === '-') {
        onChangeState({ expression: '-', justEvaluated: false });
      }
      return;
    }
    const last = cur[cur.length - 1];
    if (OPERATORS.has(last)) {
      if (cur === '-') return;
      onChangeState({ expression: cur.slice(0, -1) + op, justEvaluated: false });
      return;
    }
    if (last === '.') {
      onChangeState({ expression: cur.slice(0, -1) + op, justEvaluated: false });
      return;
    }
    onChangeState({ expression: cur + op, justEvaluated: false });
  };

  const appendPercent = () => {
    const cur = state.expression;
    if (!cur) return;
    const last = cur[cur.length - 1];
    if (OPERATORS.has(last) || last === '%' || last === '.') return;
    onChangeState({ expression: cur + '%', justEvaluated: false });
  };

  const handleBackspace = () => {
    if (!state.expression) return;
    if (state.justEvaluated) {
      onChangeState({ expression: '', justEvaluated: false });
      return;
    }
    onChangeState({ expression: state.expression.slice(0, -1), justEvaluated: false });
  };

  const handleClear = () => {
    onChangeState({ expression: '', justEvaluated: false });
  };

  const handleEquals = () => {
    const evaluated = evaluateExpression(state.expression);
    if (evaluated === null) return;
    onChangeState({ expression: String(evaluated), justEvaluated: true });
  };

  const handleCopy = async () => {
    const targetValue =
      previewResult !== null ? String(Math.round(previewResult * 100) / 100) : '';
    if (!targetValue) return;
    try {
      await navigator.clipboard.writeText(targetValue);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        appendDigit(e.key);
      } else if (e.key === '+' || e.key === '-' || e.key === '*' || e.key === '/') {
        e.preventDefault();
        appendOperator(e.key);
      } else if (e.key === '.' || e.key === ',') {
        e.preventDefault();
        appendDecimal();
      } else if (e.key === '%') {
        e.preventDefault();
        appendPercent();
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        handleEquals();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleClear();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const displayMain = formatExpressionDisplay(state.expression);
  const showPreview = hasOperator && previewResult !== null && !state.justEvaluated;

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-end pb-[calc(max(12px,env(safe-area-inset-bottom))+128px)] sm:pb-[140px] px-3 sm:px-6 pointer-events-none">
          {/* Transparent click-outside backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1.5px] pointer-events-auto"
          />

          {/* Popup body */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Máy tính nhanh"
            initial={{ opacity: 0, scale: 0.92, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 10 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="relative pointer-events-auto origin-bottom-right w-full max-w-[310px] rounded-2xl bg-white border border-slate-200/90 shadow-2xl shadow-slate-900/20 overflow-hidden select-none text-slate-900"
          >
            {/* Popup header */}
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-100 bg-slate-50/80">
              <span className="text-xs font-bold text-slate-700">Máy tính nhanh</span>
              <div className="flex items-center gap-1.5">
                {previewResult !== null && (
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-brand-soft hover:bg-[#FFE6DC] text-brand-deep cursor-pointer transition-colors"
                    title="Sao chép kết quả"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>Đã chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Sao chép</span>
                      </>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Đóng máy tính"
                  className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Display */}
            <div className="px-4 py-3.5 bg-[var(--canvas-bg)] text-right min-h-[82px] flex flex-col justify-end gap-1">
              <div
                className={`font-mono-num font-extrabold tracking-tight text-slate-900 break-all leading-tight ${
                  displayMain.length > 14 ? 'text-xl' : 'text-[26px]'
                }`}
              >
                {displayMain}
              </div>
              <div className="min-h-[20px] font-mono-num text-sm font-bold text-brand-primary">
                {showPreview && previewResult !== null ? `= ${formatNumberVi(previewResult)}` : ''}
              </div>
            </div>

            {/* Keypad */}
            <div className="p-2.5 grid grid-cols-4 gap-2 bg-white">
              {/* Row 1 */}
              <button
                type="button"
                onClick={handleClear}
                className="h-12 rounded-xl bg-rose-50 hover:bg-rose-100 active:scale-95 text-rose-600 text-sm font-extrabold cursor-pointer transition-all"
              >
                C
              </button>
              <button
                type="button"
                onClick={handleBackspace}
                aria-label="Xóa một ký tự"
                className="h-12 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 flex items-center justify-center cursor-pointer transition-all"
              >
                <Delete className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={appendPercent}
                className="h-12 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 text-base font-bold cursor-pointer transition-all"
              >
                %
              </button>
              <button
                type="button"
                onClick={() => appendOperator('/')}
                className="h-12 rounded-xl bg-brand-soft hover:bg-[#FFE4D9] active:scale-95 text-brand-primary-hover text-xl font-bold cursor-pointer transition-all"
              >
                ÷
              </button>

              {/* Row 2 */}
              {['7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => appendDigit(d)}
                  className="h-12 rounded-xl bg-slate-50 hover:bg-slate-100 active:scale-95 border border-slate-200/70 text-slate-900 font-mono-num text-lg font-bold cursor-pointer transition-all"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => appendOperator('*')}
                className="h-12 rounded-xl bg-brand-soft hover:bg-[#FFE4D9] active:scale-95 text-brand-primary-hover text-xl font-bold cursor-pointer transition-all"
              >
                ×
              </button>

              {/* Row 3 */}
              {['4', '5', '6'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => appendDigit(d)}
                  className="h-12 rounded-xl bg-slate-50 hover:bg-slate-100 active:scale-95 border border-slate-200/70 text-slate-900 font-mono-num text-lg font-bold cursor-pointer transition-all"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => appendOperator('-')}
                className="h-12 rounded-xl bg-brand-soft hover:bg-[#FFE4D9] active:scale-95 text-brand-primary-hover text-xl font-bold cursor-pointer transition-all"
              >
                −
              </button>

              {/* Row 4 */}
              {['1', '2', '3'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => appendDigit(d)}
                  className="h-12 rounded-xl bg-slate-50 hover:bg-slate-100 active:scale-95 border border-slate-200/70 text-slate-900 font-mono-num text-lg font-bold cursor-pointer transition-all"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => appendOperator('+')}
                className="h-12 rounded-xl bg-brand-soft hover:bg-[#FFE4D9] active:scale-95 text-brand-primary-hover text-xl font-bold cursor-pointer transition-all"
              >
                +
              </button>

              {/* Row 5 */}
              <button
                type="button"
                onClick={() => appendDigit('000')}
                className="h-12 rounded-xl bg-slate-50 hover:bg-slate-100 active:scale-95 border border-slate-200/70 text-slate-700 font-mono-num text-sm font-bold cursor-pointer transition-all"
              >
                000
              </button>
              <button
                type="button"
                onClick={() => appendDigit('0')}
                className="h-12 rounded-xl bg-slate-50 hover:bg-slate-100 active:scale-95 border border-slate-200/70 text-slate-900 font-mono-num text-lg font-bold cursor-pointer transition-all"
              >
                0
              </button>
              <button
                type="button"
                onClick={appendDecimal}
                className="h-12 rounded-xl bg-slate-50 hover:bg-slate-100 active:scale-95 border border-slate-200/70 text-slate-900 font-mono-num text-lg font-bold cursor-pointer transition-all"
              >
                ,
              </button>
              <button
                type="button"
                onClick={handleEquals}
                className="h-12 rounded-xl bg-gradient-to-r from-brand-primary to-brand-secondary hover:brightness-105 active:scale-95 text-white text-xl font-extrabold shadow-xs cursor-pointer transition-all"
              >
                =
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

interface FloatingCalculatorProps {
  visible: boolean;
}

export const FloatingCalculator: React.FC<FloatingCalculatorProps> = ({ visible }) => {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<CalculatorState>(() => loadCalculatorState());

  useEffect(() => {
    if (!visible && open) {
      setOpen(false);
    }
  }, [open, visible]);

  const handleChangeState = (next: CalculatorState) => {
    setState(next);
    saveCalculatorState(next);
  };

  const hasSavedValue = state.expression.trim().length > 0;

  return (
    <>
      <AnimatePresence>
        {visible && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.85 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={() => setOpen((prev) => !prev)}
            aria-label="Mở máy tính nhanh"
            aria-expanded={open}
            title="Máy tính nhanh"
            className={`fixed z-40 right-[max(14px,env(safe-area-inset-right))] bottom-[calc(max(12px,env(safe-area-inset-bottom))+68px)] sm:right-6 sm:bottom-20 w-12 h-12 rounded-2xl flex items-center justify-center cursor-pointer active:scale-95 transition-all select-none ${
              open
                ? 'bg-gradient-to-br from-brand-primary to-brand-secondary text-white border border-white/30 shadow-[0_10px_24px_-4px_rgba(232,86,39,0.45)]'
                : 'bg-white/80 hover:bg-white backdrop-blur-xl backdrop-saturate-150 text-brand-primary border border-white/90 ring-1 ring-slate-900/10 shadow-[0_10px_26px_-6px_rgba(15,23,42,0.22),0_4px_14px_rgba(232,86,39,0.14)]'
            }`}
          >
            {open ? <X className="w-5 h-5" /> : <Calculator className="w-5 h-5" />}
            {!open && hasSavedValue && (
              <span
                aria-hidden="true"
                className="absolute top-2 right-2 w-2 h-2 rounded-full bg-brand-primary ring-2 ring-white"
              />
            )}
          </motion.button>
        )}
      </AnimatePresence>

      <CalculatorPopup
        open={open && visible}
        onClose={() => setOpen(false)}
        state={state}
        onChangeState={handleChangeState}
      />
    </>
  );
};
