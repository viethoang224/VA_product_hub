'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

function RouteProgressBarInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  // Start progress bar immediately when user clicks an internal navigation link
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;

      try {
        const nextUrl = new URL(anchor.href, window.location.href);
        if (nextUrl.origin !== window.location.origin) return;
        const sameRoute =
          nextUrl.pathname === window.location.pathname &&
          nextUrl.search === window.location.search;
        if (sameRoute) return;

        clearTimers();
        setVisible(true);
        setProgress(24);
        timersRef.current.push(
          window.setTimeout(() => setProgress(62), 60),
          window.setTimeout(() => setProgress(84), 220),
          // Safety auto-complete if navigation is intercepted/aborted
          window.setTimeout(() => {
            setProgress(100);
            timersRef.current.push(window.setTimeout(() => setVisible(false), 160));
          }, 2600)
        );
      } catch {
        // ignore invalid href
      }
    };

    document.addEventListener('click', handleClick, true);
    return () => {
      document.removeEventListener('click', handleClick, true);
      clearTimers();
    };
  }, [clearTimers]);

  // Complete progress bar cleanly when pathname/searchParams update
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const prevRouteRef = useRef(routeKey);

  useEffect(() => {
    if (prevRouteRef.current === routeKey) return;
    prevRouteRef.current = routeKey;
    clearTimers();
    const finishTimer = window.setTimeout(() => {
      setProgress(100);
      const hideTimer = window.setTimeout(() => {
        setVisible(false);
        setProgress(0);
      }, 150);
      timersRef.current.push(hideTimer);
    }, 0);
    timersRef.current.push(finishTimer);
    return () => clearTimers();
  }, [routeKey, clearTimers]);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 h-[2px] z-50 pointer-events-none bg-transparent print:hidden"
    >
      <div
        className="h-full bg-primary transition-[transform,opacity] duration-150 ease-out origin-left"
        style={{
          transform: `scaleX(${Math.max(0.05, progress / 100)})`,
          opacity: progress >= 100 ? 0 : 1,
        }}
      />
    </div>
  );
}

export function RouteProgressBar() {
  return (
    <Suspense fallback={null}>
      <RouteProgressBarInner />
    </Suspense>
  );
}
