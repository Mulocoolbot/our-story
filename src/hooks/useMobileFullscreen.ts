'use client';

import { useCallback, useSyncExternalStore } from 'react';

interface NavigatorStandalone extends Navigator {
  standalone?: boolean;
}

const FULLSCREEN_MEDIA_QUERIES = [
  '(pointer: coarse)',
  '(max-width: 767px)',
  '(display-mode: standalone)',
  '(display-mode: fullscreen)',
] as const;

function getCanFullscreenSnapshot(): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return false;
  }

  const root = document.documentElement;
  const supportsApi =
    typeof root.requestFullscreen === 'function' &&
    document.fullscreenEnabled !== false;
  if (!supportsApi) {
    return false;
  }

  const nav = window.navigator as NavigatorStandalone;
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    Boolean(nav.standalone);
  if (isStandalone) {
    return false;
  }

  return (
    window.matchMedia('(pointer: coarse)').matches ||
    window.matchMedia('(max-width: 767px)').matches
  );
}

function subscribeCanFullscreen(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const mediaQueryLists = FULLSCREEN_MEDIA_QUERIES.map((query) =>
    window.matchMedia(query)
  );

  for (const mql of mediaQueryLists) {
    mql.addEventListener('change', onStoreChange);
  }

  return () => {
    for (const mql of mediaQueryLists) {
      mql.removeEventListener('change', onStoreChange);
    }
  };
}

function getIsFullscreenSnapshot(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  return Boolean(document.fullscreenElement);
}

function subscribeIsFullscreen(onStoreChange: () => void): () => void {
  if (typeof document === 'undefined') {
    return () => {};
  }

  document.addEventListener('fullscreenchange', onStoreChange);
  document.addEventListener('fullscreenerror', onStoreChange);

  return () => {
    document.removeEventListener('fullscreenchange', onStoreChange);
    document.removeEventListener('fullscreenerror', onStoreChange);
  };
}

function getServerSnapshot(): boolean {
  return false;
}

export function useMobileFullscreen() {
  const canFullscreen = useSyncExternalStore(
    subscribeCanFullscreen,
    getCanFullscreenSnapshot,
    getServerSnapshot
  );
  const isFullscreen = useSyncExternalStore(
    subscribeIsFullscreen,
    getIsFullscreenSnapshot,
    getServerSnapshot
  );

  const toggleFullscreen = useCallback(async () => {
    if (typeof document === 'undefined') {
      return;
    }

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (typeof document.documentElement.requestFullscreen === 'function') {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen rejection when blocked by browser gesture/policy constraints.
    }
  }, []);

  return {
    canFullscreen,
    isFullscreen,
    toggleFullscreen,
  };
}
