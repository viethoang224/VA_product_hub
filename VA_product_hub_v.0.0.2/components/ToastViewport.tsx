'use client';

import { AnimatePresence, m } from 'motion/react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useHubToasts } from '@/lib/store';

export function ToastViewport() {
  const { toasts, dismissToast } = useHubToasts();

  return (
    <div
      aria-live="polite"
      className="fixed inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:right-5 sm:bottom-5 z-50 flex flex-col gap-2 sm:max-w-sm sm:w-full pointer-events-none"
    >
      <AnimatePresence>
        {toasts.map((toast) => {
          const icon =
            toast.tone === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : toast.tone === 'warning' ? (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            ) : toast.tone === 'error' ? (
              <AlertCircle className="w-4 h-4 text-error shrink-0" />
            ) : (
              <Info className="w-4 h-4 text-primary shrink-0" />
            );

          return (
            <m.div
              key={toast.id}
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="pointer-events-auto flex items-center gap-3 bg-surface border border-outline rounded-md px-4 py-3 text-on-surface shadow-sm"
            >
              {icon}
              <span className="text-[13px] leading-snug flex-1">{toast.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Đóng thông báo"
                className="text-on-surface-variant hover:text-on-surface p-0.5 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </m.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
