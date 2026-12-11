import { useEffect, useState } from 'react';
import {
  classifyAdaptiveViewport,
  type AdaptiveViewportInfo,
} from '../game/cerriaAdaptiveViewportRules';

function detectHasTouch(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse =
    typeof window.matchMedia === 'function' &&
    (window.matchMedia('(pointer: coarse)').matches ||
      window.matchMedia('(hover: none)').matches);
  const touchPoints =
    typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0;
  return Boolean(coarse || touchPoints || 'ontouchstart' in window);
}

function readViewportSize(): { width: number; height: number } {
  if (typeof window === 'undefined') {
    return { width: 1280, height: 720 };
  }
  const docEl = typeof document !== 'undefined' ? document.documentElement : null;
  const vv = window.visualViewport;
  const width = Math.round(
    vv?.width || docEl?.clientWidth || window.innerWidth || 1280,
  );
  const height = Math.round(
    vv?.height || docEl?.clientHeight || window.innerHeight || 720,
  );
  return { width, height };
}

export function useAdaptiveViewport(): AdaptiveViewportInfo {
  const [viewport, setViewport] = useState<AdaptiveViewportInfo>(() => {
    const { width, height } = readViewportSize();
    return classifyAdaptiveViewport(width, height, detectHasTouch());
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const syncDocumentAttrs = (next: AdaptiveViewportInfo) => {
      const root = document.documentElement;
      if (root) {
        root.dataset.device = next.device;
        root.dataset.orientation = next.orientation;
        root.dataset.hudDensity = next.hudDensity;
      }
    };

    const update = (forceTouch = false) => {
      const { width, height } = readViewportSize();
      setViewport((prev) => {
        const hasTouch = forceTouch || prev.hasTouch || detectHasTouch();
        const next = classifyAdaptiveViewport(width, height, hasTouch);
        if (
          prev.width === next.width &&
          prev.height === next.height &&
          prev.hasTouch === next.hasTouch &&
          prev.device === next.device &&
          prev.orientation === next.orientation
        ) {
          return prev;
        }
        syncDocumentAttrs(next);
        return next;
      });
    };

    syncDocumentAttrs(viewport);

    let rafId = 0;
    const settleTimers: number[] = [];

    const scheduleUpdate = (forceTouch = false) => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        update(forceTouch);
      });
    };

    const onResize = () => scheduleUpdate(false);
    const onOrientationChange = () => {
      scheduleUpdate(false);
      // Mobile browsers often update innerWidth/visualViewport 1-2 frames after orientationchange.
      for (const delayMs of [120, 280]) {
        const timerId = window.setTimeout(() => scheduleUpdate(false), delayMs);
        settleTimers.push(timerId);
      }
    };
    const onFirstTouch = () => update(true);

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onOrientationChange);
    window.visualViewport?.addEventListener('resize', onResize);
    window.addEventListener('touchstart', onFirstTouch, { passive: true });

    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      for (const timerId of settleTimers) {
        window.clearTimeout(timerId);
      }
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onOrientationChange);
      window.visualViewport?.removeEventListener('resize', onResize);
      window.removeEventListener('touchstart', onFirstTouch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return viewport;
}
