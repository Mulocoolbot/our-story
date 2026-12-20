'use client';

import { useSyncExternalStore } from 'react';
import { RotateCw, Smartphone, X } from 'lucide-react';
import { isIOSDevice } from '@/lib/devicePlatform';
import { useMuseumStore } from '@/store/useMuseumStore';

function getIOSPortraitSnapshot(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  return isIOSDevice() && window.innerHeight > window.innerWidth;
}

function subscribeIOSPortrait(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const visualViewport = window.visualViewport;
  const orientation =
    typeof screen !== 'undefined' ? screen.orientation : undefined;

  window.addEventListener('resize', onStoreChange, { passive: true });
  window.addEventListener('orientationchange', onStoreChange, { passive: true });
  visualViewport?.addEventListener('resize', onStoreChange, { passive: true });
  orientation?.addEventListener?.('change', onStoreChange);

  return () => {
    window.removeEventListener('resize', onStoreChange);
    window.removeEventListener('orientationchange', onStoreChange);
    visualViewport?.removeEventListener('resize', onStoreChange);
    orientation?.removeEventListener?.('change', onStoreChange);
  };
}

function getServerSnapshot(): boolean {
  return false;
}

export function LandscapeLockGuard() {
  const iosFullscreenRequested = useMuseumStore(
    (state) => state.iosFullscreenRequested
  );
  const setIosFullscreenRequested = useMuseumStore(
    (state) => state.setIosFullscreenRequested
  );
  const isIOSPortrait = useSyncExternalStore(
    subscribeIOSPortrait,
    getIOSPortraitSnapshot,
    getServerSnapshot
  );

  const isVisible = iosFullscreenRequested && isIOSPortrait;

  if (!isVisible) {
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
      <button
        type="button"
        onClick={() => setIosFullscreenRequested(false)}
        aria-label="Cancel landscape fullscreen"
        className="fixed right-[max(1rem,env(safe-area-inset-right))] top-[max(1rem,env(safe-area-inset-top))] inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-[#F4F2EE]/75 transition-colors duration-150 hover:text-[#A68A64] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
      >
        <X className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
      </button>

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
    </div>
  );
}
