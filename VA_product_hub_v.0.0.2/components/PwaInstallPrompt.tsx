'use client';

import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'va-pwa-banner-dismissed-at';
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
export const PWA_INSTALL_TRIGGER_EVENT = 'va-open-pwa-install';

export function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    nav.standalone === true
  );
}

function detectIosDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isIosUa = /iPad|iPhone|iPod/i.test(ua);
  const isIpadOs =
    window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1;
  return isIosUa || isIpadOs;
}

export function triggerPwaInstallGuide() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(PWA_INSTALL_TRIGGER_EVENT));
  }
}

export function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [standalone, setStandalone] = useState(true);
  const [bannerVisible, setBannerVisible] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [installing, setInstalling] = useState(false);

  // Register Service Worker cleanly for PWA installability & fast static caching
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const alreadyStandalone = isRunningStandalone();
    setStandalone(alreadyStandalone);

    const ios = detectIosDevice();
    setIsIos(ios);

    const isSecure =
      window.location.protocol === 'https:' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1';

    if ('serviceWorker' in navigator && isSecure) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // ignore registration errors in unsupported environments
      });
    }

    if (alreadyStandalone) return;

    const dismissedRecently = (() => {
      try {
        const raw = window.localStorage.getItem(DISMISS_KEY);
        if (!raw) return false;
        return Date.now() - Number(raw) < DISMISS_COOLDOWN_MS;
      } catch {
        return false;
      }
    })();

    // On iOS Safari, show a gentle install banner if not dismissed recently
    if (ios && !dismissedRecently) {
      const timer = window.setTimeout(() => setBannerVisible(true), 2400);
      return () => window.clearTimeout(timer);
    }
  }, []);

  // Capture Android / Samsung Internet / Edge / Chrome install prompt
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      setDeferredPrompt(promptEvent);

      if (isRunningStandalone()) return;
      try {
        const raw = window.localStorage.getItem(DISMISS_KEY);
        if (raw && Date.now() - Number(raw) < DISMISS_COOLDOWN_MS) return;
      } catch {
        // ignore
      }
      setBannerVisible(true);
    };

    const handleInstalled = () => {
      setStandalone(true);
      setDeferredPrompt(null);
      setBannerVisible(false);
      setGuideOpen(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const handleDismissBanner = useCallback(() => {
    setBannerVisible(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore
    }
  }, []);

  const handleInstallAction = useCallback(async () => {
    if (deferredPrompt) {
      setInstalling(true);
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setBannerVisible(false);
          setDeferredPrompt(null);
        }
      } catch {
        setGuideOpen(true);
      } finally {
        setInstalling(false);
      }
      return;
    }

    // Fallback (iOS Safari, Samsung Internet without prompt event, or Firefox)
    setBannerVisible(false);
    setGuideOpen(true);
  }, [deferredPrompt]);

  // Allow manual trigger from sidebar menu button anytime
  useEffect(() => {
    const onManualTrigger = () => {
      void handleInstallAction();
    };
    window.addEventListener(PWA_INSTALL_TRIGGER_EVENT, onManualTrigger);
    return () => window.removeEventListener(PWA_INSTALL_TRIGGER_EVENT, onManualTrigger);
  }, [handleInstallAction]);

  if (standalone) return null;

  return (
    <>
      {/* Subtle Bottom Install Banner */}
      <AnimatePresence>
        {bannerVisible && (
          <m.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.18 }}
            role="region"
            aria-label="Cài đặt ứng dụng Van Anh Interior & Design"
            className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:left-5 sm:bottom-5 z-40 sm:w-[360px] bg-sidebar text-white border border-white/15 rounded-lg shadow-xl p-3.5 flex items-center gap-3 print:hidden"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/icon-192.png"
              alt="Van Anh Interior & Design"
              className="w-10 h-10 rounded-lg shrink-0 border border-white/15"
            />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-display font-bold leading-tight truncate">
                Cài đặt Van Anh App
              </div>
              <p className="text-[11px] text-sidebar-muted leading-snug mt-0.5 line-clamp-2">
                {isIos
                  ? 'Thêm Van Anh vào màn hình chính iPhone để mở toàn màn hình như app.'
                  : 'Thêm Van Anh vào màn hình chính để mở nhanh 1 chạm như ứng dụng.'}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={installing}
                onClick={() => void handleInstallAction()}
                className="h-8 px-2.5 rounded-md bg-primary text-on-primary text-[12px] font-semibold hover:bg-sky-700 transition-colors inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                {installing ? 'Đang mở...' : 'Cài app'}
              </button>
              <button
                type="button"
                onClick={handleDismissBanner}
                aria-label="Để sau"
                className="w-7 h-7 rounded-md flex items-center justify-center text-sidebar-muted hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </m.div>
        )}
      </AnimatePresence>

      {/* Step-by-Step Guide Modal (iPhone / iPad Safari & fallback browsers) */}
      <AnimatePresence>
        {guideOpen && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setGuideOpen(false)}
            className="fixed inset-0 z-50 bg-sidebar/60 flex items-end sm:items-center justify-center p-2.5 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          >
            <m.div
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md max-h-[90dvh] flex flex-col bg-surface rounded-lg border border-outline-variant shadow-xl overflow-hidden"
            >
              <div className="px-4 py-3.5 border-b border-outline-variant bg-surface-container-low flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/icons/icon-192.png"
                    alt="Van Anh Interior & Design"
                    className="w-8 h-8 rounded-md shrink-0"
                  />
                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-[15px] text-on-surface truncate">
                      Thêm Van Anh vào Màn hình chính
                    </h3>
                    <p className="text-[11px] text-on-surface-variant truncate">
                      Sử dụng toàn màn hình như ứng dụng điện thoại
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  aria-label="Đóng hướng dẫn"
                  className="p-1.5 rounded-md text-on-surface-variant hover:bg-surface-container"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3 overflow-y-auto overscroll-contain text-[13px] text-on-surface">
                {isIos ? (
                  <>
                    <div className="flex items-start gap-3 p-3 rounded-md bg-surface-container-low border border-outline-variant">
                      <span className="w-6 h-6 rounded-full bg-primary text-on-primary font-mono text-[12px] font-bold flex items-center justify-center shrink-0">
                        1
                      </span>
                      <div className="space-y-1">
                        <div className="font-semibold flex items-center gap-1.5">
                          <span>Bấm biểu tượng Chia sẻ trên Safari</span>
                          <Share className="w-4 h-4 text-primary shrink-0" />
                        </div>
                        <p className="text-[12px] text-on-surface-variant">
                          Nằm ở thanh công cụ phía dưới (iPhone) hoặc góc trên phải (iPad).
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 p-3 rounded-md bg-surface-container-low border border-outline-variant">
                      <span className="w-6 h-6 rounded-full bg-primary text-on-primary font-mono text-[12px] font-bold flex items-center justify-center shrink-0">
                        2
                      </span>
                      <div className="space-y-1">
                        <div className="font-semibold flex items-center gap-1.5">
                          <span>Chọn &ldquo;Thêm vào MH chính&rdquo;</span>
                          <PlusSquare className="w-4 h-4 text-primary shrink-0" />
                        </div>
                        <p className="text-[12px] text-on-surface-variant">
                          Cuộn xuống menu chia sẻ, chọn <strong>Thêm vào MH chính (Add to Home Screen)</strong> rồi bấm <strong>Thêm</strong> ở góc trên phải.
                        </p>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-start gap-3 p-3 rounded-md bg-surface-container-low border border-outline-variant">
                      <span className="w-6 h-6 rounded-full bg-primary text-on-primary font-mono text-[12px] font-bold flex items-center justify-center shrink-0">
                        1
                      </span>
                      <div className="space-y-1">
                        <div className="font-semibold flex items-center gap-1.5">
                          <span>Mở menu trình duyệt (⋮ hoặc ≡)</span>
                          <Smartphone className="w-4 h-4 text-primary shrink-0" />
                        </div>
                        <p className="text-[12px] text-on-surface-variant">
                          Trên Chrome / Samsung Internet (Galaxy Z Flip, Android), chạm biểu tượng menu ở góc màn hình.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 p-3 rounded-md bg-surface-container-low border border-outline-variant">
                      <span className="w-6 h-6 rounded-full bg-primary text-on-primary font-mono text-[12px] font-bold flex items-center justify-center shrink-0">
                        2
                      </span>
                      <div className="space-y-1">
                        <div className="font-semibold flex items-center gap-1.5">
                          <span>Chọn &ldquo;Cài đặt ứng dụng&rdquo; / &ldquo;Thêm vào MH chính&rdquo;</span>
                          <Download className="w-4 h-4 text-primary shrink-0" />
                        </div>
                        <p className="text-[12px] text-on-surface-variant">
                          Xác nhận <strong>Cài đặt</strong> — biểu tượng <strong>Van Anh</strong> sẽ xuất hiện ngay trên màn hình chính điện thoại.
                        </p>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="px-4 py-3 border-t border-outline-variant bg-surface-container-low flex justify-end">
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  className="h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary"
                >
                  Đã hiểu
                </button>
              </div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </>
  );
}
