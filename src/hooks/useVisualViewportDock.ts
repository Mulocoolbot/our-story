'use client';

import { useSyncExternalStore } from 'react';

export interface VisualViewportDockState {
  isKeyboardOpen: boolean;
  topPx: number;
  maxHeightPx: number;
  viewportHeight: number;
}

const SERVER_SNAPSHOT: VisualViewportDockState = {
  isKeyboardOpen: false,
  topPx: 16,
  maxHeightPx: 720,
  viewportHeight: 720,
};

let cachedSnapshot: VisualViewportDockState = SERVER_SNAPSHOT;

function getDockSnapshot(): VisualViewportDockState {
  if (typeof window === 'undefined') {
    return SERVER_SNAPSHOT;
  }

  const vv = window.visualViewport;
  const vvHeight = vv ? vv.height : window.innerHeight;
  const vvOffsetTop = vv ? vv.offsetTop : 0;
  const isKeyboardOpen = Boolean(vv) && vvHeight < window.innerHeight * 0.78;
  const topPx = Math.max(8, Math.round(vvOffsetTop + 8));
  const maxHeightPx = Math.max(120, Math.round(vvHeight - 16));
  const viewportHeight = Math.round(vvHeight);

  if (
    cachedSnapshot.isKeyboardOpen === isKeyboardOpen &&
    cachedSnapshot.topPx === topPx &&
    cachedSnapshot.maxHeightPx === maxHeightPx &&
    cachedSnapshot.viewportHeight === viewportHeight
  ) {
    return cachedSnapshot;
  }

  cachedSnapshot = {
    isKeyboardOpen,
    topPx,
    maxHeightPx,
    viewportHeight,
  };
  return cachedSnapshot;
}

function getServerDockSnapshot(): VisualViewportDockState {
  return SERVER_SNAPSHOT;
}

function subscribeEnabled(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const vv = window.visualViewport;
  window.addEventListener('resize', onStoreChange, { passive: true });
  vv?.addEventListener('resize', onStoreChange, { passive: true });
  vv?.addEventListener('scroll', onStoreChange, { passive: true });

  return () => {
    window.removeEventListener('resize', onStoreChange);
    vv?.removeEventListener('resize', onStoreChange);
    vv?.removeEventListener('scroll', onStoreChange);
  };
}

function subscribeDisabled(): () => void {
  return () => {};
}

export function useVisualViewportDock(enabled: boolean): VisualViewportDockState {
  return useSyncExternalStore(
    enabled ? subscribeEnabled : subscribeDisabled,
    getDockSnapshot,
    getServerDockSnapshot
  );
}
