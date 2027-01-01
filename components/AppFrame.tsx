'use client';

import { useEffect } from 'react';
import { MotionConfig } from 'motion/react';
import { HubProvider } from '@/lib/store';
import { HubShell } from './HubShell';
import { ProductModals } from './ProductModals';
import { ShowroomLookupModal } from './ShowroomLookupModal';
import { ToastViewport } from './ToastViewport';
import { RouteProgressBar } from './RouteProgressBar';

function isBrowserExtensionError(event: ErrorEvent): boolean {
  const filename = event.filename || '';
  const stack = typeof event.error?.stack === 'string' ? event.error.stack : '';
  return (
    filename.startsWith('chrome-extension://') ||
    filename.startsWith('moz-extension://') ||
    filename.startsWith('safari-extension://') ||
    stack.includes('chrome-extension://') ||
    stack.includes('moz-extension://')
  );
}

export function AppFrame({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const handleWindowError = (event: ErrorEvent) => {
      if (isBrowserExtensionError(event)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    window.addEventListener('error', handleWindowError, true);
    return () => window.removeEventListener('error', handleWindowError, true);
  }, []);

  return (
    <MotionConfig
      reducedMotion="user"
      transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
    >
      <HubProvider>
        <RouteProgressBar />
        <HubShell>{children}</HubShell>
        <ProductModals />
        <ShowroomLookupModal />
        <ToastViewport />
      </HubProvider>
    </MotionConfig>
  );
}
