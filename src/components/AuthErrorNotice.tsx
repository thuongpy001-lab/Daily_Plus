import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { FIREBASE_AUTH_SETTINGS_URL } from '../firebase';

export type AuthErrorKind = 'generic' | 'unauthorized-domain' | 'ios-standalone';

interface AuthErrorNoticeProps {
  message: string | null;
  kind: AuthErrorKind | null;
  variant: 'dark' | 'light';
  isRechecking?: boolean;
  onRecheckDomain?: () => Promise<void>;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export const AuthErrorNotice: React.FC<AuthErrorNoticeProps> = ({
  message,
  kind,
  variant,
  isRechecking = false,
  onRecheckDomain,
}) => {
  const [copied, setCopied] = useState(false);

  if (!message) return null;

  const isDark = variant === 'dark';
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';

  const handleCopy = async (value: string) => {
    const ok = await copyText(value);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const containerCls = isDark
    ? 'px-3.5 py-3 rounded-xl bg-rose-500/20 border border-rose-400/35 text-rose-100 text-xs space-y-2 leading-relaxed'
    : 'px-3.5 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs space-y-2 leading-relaxed';

  const chipCls = isDark
    ? 'flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-black/35 border border-white/15'
    : 'flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-rose-200';

  const btnCls = isDark
    ? 'inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/15 hover:bg-white/25 text-white font-semibold text-[11px] shrink-0 cursor-pointer transition-colors'
    : 'inline-flex items-center gap-1 px-2 py-1 rounded-md bg-rose-100 hover:bg-rose-200 text-rose-800 font-semibold text-[11px] shrink-0 cursor-pointer transition-colors';

  const linkCls = isDark
    ? 'inline-flex items-center gap-1 font-bold underline text-[#F7C600] hover:text-amber-200'
    : 'inline-flex items-center gap-1 font-bold underline text-brand-deep hover:text-brand-primary';

  if (kind === 'unauthorized-domain' && hostname) {
    return (
      <div className={containerCls}>
        <p className="font-semibold">{message}</p>
        <div className={chipCls}>
          <span className="font-mono text-[11px] truncate select-all">{hostname}</span>
          <button
            type="button"
            onClick={() => void handleCopy(hostname)}
            className={btnCls}
          >
            {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Đã chép' : 'Sao chép'}</span>
          </button>
        </div>
        <p className={isDark ? 'text-[11px] text-rose-100/85' : 'text-[11px] text-rose-700'}>
          Thêm tên miền trên vào <strong>Authentication → Settings → Authorized domains</strong>{' '}
          trong Firebase Console rồi thử lại.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-0.5">
          <a
            href={FIREBASE_AUTH_SETTINGS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={linkCls}
          >
            <span>Mở Firebase Console</span>
            <ExternalLink className="w-3 h-3" />
          </a>
          {onRecheckDomain && (
            <button
              type="button"
              onClick={() => void onRecheckDomain()}
              disabled={isRechecking}
              className={btnCls}
            >
              {isRechecking ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <RefreshCw className="w-3 h-3" />
              )}
              <span>Kiểm tra lại</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (kind === 'ios-standalone') {
    return (
      <div className={containerCls}>
        <p className="font-medium">{message}</p>
        {currentUrl && (
          <button
            type="button"
            onClick={() => void handleCopy(currentUrl)}
            className={btnCls}
          >
            {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Đã sao chép đường dẫn' : 'Sao chép đường dẫn để mở bằng Safari'}</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={containerCls}>
      <p className="font-medium">{message}</p>
    </div>
  );
};
