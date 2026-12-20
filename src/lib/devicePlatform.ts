type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: string) => Promise<void>;
  unlock?: () => void;
};

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }

  return (
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function isMobileTouchDevice(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  return window.matchMedia('(pointer: coarse)').matches;
}

export function supportsNativeLandscapeLock(): boolean {
  if (
    isIOSDevice() ||
    typeof document === 'undefined' ||
    typeof screen === 'undefined'
  ) {
    return false;
  }

  const orientation = screen.orientation as LockableOrientation | undefined;
  return (
    typeof document.documentElement.requestFullscreen === 'function' &&
    document.fullscreenEnabled !== false &&
    typeof orientation?.lock === 'function'
  );
}

export async function requestNativeLandscapeFullscreen(): Promise<void> {
  if (typeof document !== 'undefined') {
    try {
      if (
        !document.fullscreenElement &&
        typeof document.documentElement.requestFullscreen === 'function'
      ) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen rejections when blocked by browser policy or gesture constraints.
    }
  }

  if (typeof screen !== 'undefined') {
    try {
      const orientation = screen.orientation as LockableOrientation | undefined;
      if (typeof orientation?.lock === 'function') {
        await orientation.lock('landscape');
      }
    } catch {
      // Ignore orientation lock rejections when unsupported or outside fullscreen.
    }
  }
}

export function unlockScreenOrientation(): void {
  if (typeof screen === 'undefined') {
    return;
  }

  try {
    const orientation = screen.orientation as LockableOrientation | undefined;
    orientation?.unlock?.();
  } catch {
    // Ignore orientation unlock errors on unsupported browsers.
  }
}
