'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import {
  isIOSDevice,
  isMobileTouchDevice,
  requestNativeLandscapeFullscreen,
  supportsNativeLandscapeLock,
  unlockScreenOrientation,
} from '@/lib/devicePlatform';
import { useMuseumStore } from '@/store/useMuseumStore';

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

  const nav = window.navigator as NavigatorStandalone;
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    Boolean(nav.standalone);
  if (isStandalone) {
    return false;
  }

  const isMobileViewport =
    isMobileTouchDevice() || window.matchMedia('(max-width: 767px)').matches;
  if (!isMobileViewport) {
    return false;
  }

  if (isIOSDevice()) {
    return true;
  }

  return (
    typeof document.documentElement.requestFullscreen === 'function' &&
    document.fullscreenEnabled !== false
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

function subscribeNoop(): () => void {
  return () => {};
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
  const isNativeFullscreen = useSyncExternalStore(
    subscribeIsFullscreen,
    getIsFullscreenSnapshot,
    getServerSnapshot
  );
  const isIOS = useSyncExternalStore(
    subscribeNoop,
    isIOSDevice,
    getServerSnapshot
  );

  const iosFullscreenRequested = useMuseumStore(
    (state) => state.iosFullscreenRequested
  );
  const toggleIosFullscreenRequested = useMuseumStore(
    (state) => state.toggleIosFullscreenRequested
  );

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        unlockScreenOrientation();
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (typeof document === 'undefined') {
      return;
    }

    if (isIOSDevice()) {
      toggleIosFullscreenRequested();
      return;
    }

    if (supportsNativeLandscapeLock()) {
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
          unlockScreenOrientation();
        } else {
          await requestNativeLandscapeFullscreen();
        }
      } catch {
        // Ignore fullscreen rejection when blocked by browser gesture/policy constraints.
      }
      return;
    }

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (
        typeof document.documentElement.requestFullscreen === 'function'
      ) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen rejection when blocked by browser gesture/policy constraints.
    }
  }, [toggleIosFullscreenRequested]);

  const isFullscreen = isIOS ? iosFullscreenRequested : isNativeFullscreen;

  return {
    canFullscreen,
    isFullscreen,
    toggleFullscreen,
  };
}
