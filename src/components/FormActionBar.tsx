import React from 'react';
import { createPortal } from 'react-dom';
import { Check, Loader2, X } from 'lucide-react';

/**
 * Renders modal overlays directly under document.body so they escape
 * `<main className="relative z-10">` and Framer Motion transform stacking
 * contexts, staying strictly above Header (z-30) and BottomNav (z-40)
 * while remaining below DateTimePickerField (z-[60]).
 */
export const ModalPortal: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  if (typeof document === 'undefined') return null;
  return createPortal(children, document.body);
};

export type SaveButtonVariant = 'primary' | 'danger' | 'success';

interface FormActionBarProps {
  onCancel: () => void;
  cancelLabel?: string;
  saveLabel?: string;
  saveType?: 'submit' | 'button';
  /** Associates the submit button with a <form id="..."> when rendered in a pinned footer. */
  formId?: string;
  onSave?: () => void;
  saveVariant?: SaveButtonVariant;
  saveDisabled?: boolean;
  cancelDisabled?: boolean;
  loading?: boolean;
  /** Shows the standard top divider separating form fields from the pinned action row. */
  bordered?: boolean;
  className?: string;
}

const SAVE_VARIANT_CLASSES: Record<SaveButtonVariant, string> = {
  primary:
    'bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary-hover hover:to-brand-secondary-hover text-white shadow-xs',
  danger: 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs',
  success: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs',
};

/**
 * Design-system action bar used across ALL modals, sheets, and inline forms.
 * Always places Cancel (left, 50%) and Save/Confirm (right, 50%) in the exact
 * same bottom row so every screen shares identical muscle memory and alignment.
 */
export const FormActionBar: React.FC<FormActionBarProps> = ({
  onCancel,
  cancelLabel = 'Hủy',
  saveLabel = 'Lưu',
  saveType = 'submit',
  formId,
  onSave,
  saveVariant = 'primary',
  saveDisabled = false,
  cancelDisabled = false,
  loading = false,
  bordered = false,
  className = '',
}) => {
  return (
    <div
      className={`grid grid-cols-2 gap-2.5 shrink-0 ${
        bordered ? 'pt-3 border-t border-slate-100' : 'pt-1'
      } ${className}`}
    >
      <button
        type="button"
        onClick={onCancel}
        disabled={cancelDisabled || loading}
        className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
      >
        <X className="w-4 h-4 shrink-0 text-slate-500" />
        <span>{cancelLabel}</span>
      </button>
      <button
        type={saveType}
        form={saveType === 'submit' ? formId : undefined}
        onClick={saveType === 'button' ? onSave : undefined}
        disabled={saveDisabled || loading}
        className={`h-11 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap ${SAVE_VARIANT_CLASSES[saveVariant]}`}
      >
        {loading ? (
          <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
        ) : saveVariant !== 'danger' ? (
          <Check className="w-4 h-4 shrink-0 stroke-[2.5]" />
        ) : null}
        <span>{saveLabel}</span>
      </button>
    </div>
  );
};
