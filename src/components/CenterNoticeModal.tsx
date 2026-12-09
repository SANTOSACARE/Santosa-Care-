import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CENTER_NOTICE_EVENT,
  type CenterNoticePayload,
  type CenterNoticeVariant,
} from '../utils/centerNotice.ts';

const VARIANT_META: Record<
  CenterNoticeVariant,
  {
    defaultTitle: string;
    iconBg: string;
    iconColor: string;
    border: string;
    barBg: string;
    btnBg: string;
  }
> = {
  success: {
    defaultTitle: 'Berhasil Disimpan',
    iconBg: 'bg-emerald-100 dark:bg-emerald-950/70',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
    border: 'border-emerald-200 dark:border-emerald-800/70',
    barBg: 'bg-emerald-500',
    btnBg: 'bg-emerald-600 hover:bg-emerald-700 text-white',
  },
  info: {
    defaultTitle: 'Informasi',
    iconBg: 'bg-sky-100 dark:bg-sky-950/70',
    iconColor: 'text-sky-600 dark:text-sky-400',
    border: 'border-sky-200 dark:border-sky-800/70',
    barBg: 'bg-sky-500',
    btnBg: 'bg-sky-600 hover:bg-sky-700 text-white',
  },
  error: {
    defaultTitle: 'Terjadi Kesalahan',
    iconBg: 'bg-red-100 dark:bg-red-950/70',
    iconColor: 'text-red-600 dark:text-red-400',
    border: 'border-red-200 dark:border-red-800/70',
    barBg: 'bg-red-500',
    btnBg: 'bg-red-600 hover:bg-red-700 text-white',
  },
};

export function CenterNoticeModal() {
  const [notice, setNotice] = useState<CenterNoticePayload | null>(null);
  const [closing, setClosing] = useState(false);

  const dismissNow = useCallback(() => {
    setClosing(true);
    window.setTimeout(() => {
      setNotice(null);
      setClosing(false);
    }, 180);
  }, []);

  useEffect(() => {
    const handleNotice = (event: Event) => {
      const custom = event as CustomEvent<CenterNoticePayload>;
      if (custom.detail?.message) {
        setClosing(false);
        setNotice(custom.detail);
      }
    };
    window.addEventListener(CENTER_NOTICE_EVENT, handleNotice);
    return () => window.removeEventListener(CENTER_NOTICE_EVENT, handleNotice);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const duration = notice.durationMs > 0 ? notice.durationMs : 2400;
    const closeTimer = window.setTimeout(() => {
      setClosing(true);
    }, Math.max(400, duration - 180));
    const removeTimer = window.setTimeout(() => {
      setNotice(null);
      setClosing(false);
    }, duration);

    return () => {
      window.clearTimeout(closeTimer);
      window.clearTimeout(removeTimer);
    };
  }, [notice]);

  useEffect(() => {
    if (!notice) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        dismissNow();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [notice, dismissNow]);

  if (!notice || typeof document === 'undefined') return null;

  const variant: CenterNoticeVariant = notice.variant || 'success';
  const meta = VARIANT_META[variant];
  const title = notice.title || meta.defaultTitle;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="center-notice-title"
      className={`fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px] transition-opacity duration-200 no-print ${
        closing ? 'opacity-0' : 'opacity-100'
      }`}
      onClick={dismissNow}
    >
      <div
        key={notice.id}
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-sm overflow-hidden rounded-2xl border ${meta.border} bg-white dark:bg-slate-900 shadow-2xl p-6 text-center space-y-4 transition-all duration-200 ${
          closing ? 'opacity-0 scale-95' : 'animate-center-notice-pop'
        }`}
      >
        <button
          type="button"
          onClick={dismissNow}
          aria-label="Tutup notifikasi"
          className="absolute top-3 right-3 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex justify-center">
          <div className={`w-14 h-14 rounded-full ${meta.iconBg} flex items-center justify-center`}>
            {variant === 'success' ? (
              <CheckCircle2 className={`w-8 h-8 ${meta.iconColor}`} />
            ) : variant === 'error' ? (
              <AlertCircle className={`w-8 h-8 ${meta.iconColor}`} />
            ) : (
              <Info className={`w-8 h-8 ${meta.iconColor}`} />
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <h3
            id="center-notice-title"
            className="font-display text-base font-bold text-slate-900 dark:text-white"
          >
            {title}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {notice.message}
          </p>
        </div>

        <div className="pt-1">
          <button
            type="button"
            autoFocus
            onClick={dismissNow}
            className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer ${meta.btnBg}`}
          >
            OK
          </button>
        </div>

        <div className="absolute bottom-0 inset-x-0 h-1 bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div className={`h-full w-full ${meta.barBg} animate-center-notice-bar`} />
        </div>
      </div>
    </div>,
    document.body,
  );
}
