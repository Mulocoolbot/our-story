'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { RotateCw, Smartphone } from 'lucide-react';

type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: string) => Promise<void>;
};

async function requestLandscapeFullscreen(): Promise<void> {
  if (typeof document !== 'undefined') {
    try {
      if (
        !document.fullscreenElement &&
        typeof document.documentElement.requestFullscreen === 'function'
      ) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen rejections on browsers without support or gesture allowance (e.g. Safari iOS).
    }
  }

  if (typeof screen !== 'undefined') {
    try {
      const orientation = screen.orientation as
        | LockableOrientation
        | undefined;
      if (typeof orientation?.lock === 'function') {
        await orientation.lock('landscape');
      }
    } catch {
      // Ignore orientation lock rejections when unsupported or outside fullscreen.
    }
  }
}

function getTouchDeviceSnapshot(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  return window.matchMedia('(pointer: coarse)').matches;
}

function subscribeTouchDevice(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const mql = window.matchMedia('(pointer: coarse)');
  mql.addEventListener('change', onStoreChange);
  return () => {
    mql.removeEventListener('change', onStoreChange);
  };
}

function getPortraitMobileSnapshot(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
  return (
    isCoarsePointer &&
    window.innerHeight > window.innerWidth &&
    window.innerWidth < 1024
  );
}

function subscribePortraitMobile(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const mql = window.matchMedia('(pointer: coarse)');
  const visualViewport = window.visualViewport;
  const orientation =
    typeof screen !== 'undefined' ? screen.orientation : undefined;

  window.addEventListener('resize', onStoreChange, { passive: true });
  window.addEventListener('orientationchange', onStoreChange, { passive: true });
  mql.addEventListener('change', onStoreChange);
  visualViewport?.addEventListener('resize', onStoreChange, { passive: true });
  orientation?.addEventListener?.('change', onStoreChange);

  return () => {
    window.removeEventListener('resize', onStoreChange);
    window.removeEventListener('orientationchange', onStoreChange);
    mql.removeEventListener('change', onStoreChange);
    visualViewport?.removeEventListener('resize', onStoreChange);
    orientation?.removeEventListener?.('change', onStoreChange);
  };
}

function getServerSnapshot(): boolean {
  return false;
}

export function LandscapeLockGuard() {
  const isTouchDevice = useSyncExternalStore(
    subscribeTouchDevice,
    getTouchDeviceSnapshot,
    getServerSnapshot
  );
  const isPortraitMobile = useSyncExternalStore(
    subscribePortraitMobile,
    getPortraitMobileSnapshot,
    getServerSnapshot
  );

  useEffect(() => {
    if (!isTouchDevice) {
      return;
    }

    const handleFirstInteraction = () => {
      void requestLandscapeFullscreen();
    };

    window.addEventListener('pointerdown', handleFirstInteraction, {
      once: true,
      passive: true,
    });

    return () => {
      window.removeEventListener('pointerdown', handleFirstInteraction);
    };
  }, [isTouchDevice]);

  if (!isPortraitMobile) {
    return (
      <div
        data-landscape-guard="hidden"
        aria-hidden="true"
        className="hidden"
      />
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="landscape-guard-title"
      data-landscape-guard="visible"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0E0D0C]/95 px-6 text-center text-[#F4F2EE] touch-none pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] pl-[max(1.5rem,env(safe-area-inset-left))] pr-[max(1.5rem,env(safe-area-inset-right))]"
    >
      <div
        aria-hidden="true"
        className="mb-6 flex items-center justify-center gap-2 text-[#A68A64]"
      >
        <Smartphone className="h-7 w-7 -rotate-12" strokeWidth={1.25} />
        <RotateCw className="h-4 w-4" strokeWidth={1.35} />
      </div>

      <h2
        id="landscape-guard-title"
        className="font-serif text-2xl font-normal tracking-tight text-balance text-[#F4F2EE] sm:text-3xl"
      >
        ROTATE DEVICE TO LANDSCAPE
      </h2>

      <p className="mt-3 max-w-[38ch] font-mono text-[10px] uppercase tracking-[0.22em] leading-relaxed text-[#F4F2EE]/65 sm:text-[11px]">
        OUR STORY IS BEST EXPERIENCED HORIZONTALLY
      </p>

      <button
        type="button"
        onClick={() => void requestLandscapeFullscreen()}
        className="mt-8 min-h-[44px] inline-flex items-center justify-center border border-[#A68A64]/65 bg-transparent px-5 py-2.5 font-mono text-[10px] uppercase tracking-[0.2em] text-[#F4F2EE] transition-all duration-150 ease-out hover:border-[#A68A64] hover:text-[#A68A64] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
      >
        ENTER LANDSCAPE FULLSCREEN
      </button>
    </div>
  );
}
