'use client';

import { useEffect } from 'react';
import dynamic from 'next/dynamic';
import { domAnimation, LazyMotion, MotionConfig } from 'motion/react';
import { HubProvider, useHubOverlay } from '@/lib/store';
import { HubShell } from './HubShell';
import { ToastViewport } from './ToastViewport';
import { RouteProgressBar } from './RouteProgressBar';
import { PwaInstallPrompt } from './PwaInstallPrompt';

const LazyProductModals = dynamic(
  () => import('./ProductModals').then((mod) => mod.ProductModals),
  { ssr: false }
);

const LazyShowroomLookupModal = dynamic(
  () => import('./ShowroomLookupModal').then((mod) => mod.ShowroomLookupModal),
  { ssr: false }
);

function HubOverlays() {
  const { addProductModalOpen, uploadModalOpen, visualSearchOpen } = useHubOverlay();
  const shouldMountProductModals = addProductModalOpen || uploadModalOpen;

  return (
    <>
      {shouldMountProductModals && <LazyProductModals />}
      {visualSearchOpen && <LazyShowroomLookupModal />}
    </>
  );
}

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
    <LazyMotion features={domAnimation} strict>
      <MotionConfig
        reducedMotion="user"
        transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
      >
        <HubProvider>
          <RouteProgressBar />
          <HubShell>{children}</HubShell>
          <HubOverlays />
          <PwaInstallPrompt />
          <ToastViewport />
        </HubProvider>
      </MotionConfig>
    </LazyMotion>
  );
}
