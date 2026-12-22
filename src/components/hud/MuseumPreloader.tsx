'use client';

import { useEffect, useRef, useState } from 'react';
import { DefaultLoadingManager } from 'three';

type PreloaderPhase = 'loading' | 'holding' | 'fading' | 'done';

const SAFETY_FALLBACK_MS = 2600;
const HOLD_AT_100_MS = 220;
const FADE_OUT_MS = 650;

function formatProgressPercent(value: number): string {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return `${String(clamped).padStart(2, '0')}%`;
}

export function MuseumPreloader() {
  const [phase, setPhase] = useState<PreloaderPhase>('loading');
  const [displayPercent, setDisplayPercent] = useState(0);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    let currentProgress = 0;
    let targetProgress = 0;
    let hasSeenRealLoad = false;
    let isComplete = false;
    let lastDisplayed = 0;
    let finishing = false;

    let rafId: number | null = null;
    let fallbackTimerId: number | null = null;
    let holdTimerId: number | null = null;
    let fadeTimerId: number | null = null;

    const mountTime = performance.now();
    let lastFrameTime = mountTime;

    const prevOnStart = DefaultLoadingManager.onStart;
    const prevOnProgress = DefaultLoadingManager.onProgress;
    const prevOnLoad = DefaultLoadingManager.onLoad;
    const prevOnError = DefaultLoadingManager.onError;

    const updateTargetFromRatio = (loaded: number, total: number) => {
      if (total <= 0) {
        return;
      }
      const ratio = Math.min(100, (loaded / total) * 100);
      if (loaded >= total) {
        targetProgress = 100;
        isComplete = true;
      } else {
        targetProgress = Math.max(targetProgress, Math.min(99, ratio));
      }
    };

    const handleStart = (url: string, loaded: number, total: number) => {
      hasSeenRealLoad = true;
      updateTargetFromRatio(loaded, total);
      prevOnStart?.(url, loaded, total);
    };

    const handleProgress = (url: string, loaded: number, total: number) => {
      hasSeenRealLoad = true;
      updateTargetFromRatio(loaded, total);
      prevOnProgress?.(url, loaded, total);
    };

    const handleLoad = () => {
      hasSeenRealLoad = true;
      isComplete = true;
      targetProgress = 100;
      prevOnLoad?.();
    };

    const handleError = (url: string) => {
      prevOnError?.(url);
    };

    DefaultLoadingManager.onStart = handleStart;
    DefaultLoadingManager.onProgress = handleProgress;
    DefaultLoadingManager.onLoad = handleLoad;
    DefaultLoadingManager.onError = handleError;

    const triggerFinishSequence = () => {
      if (finishing || cancelled) {
        return;
      }
      finishing = true;

      if (fallbackTimerId !== null) {
        window.clearTimeout(fallbackTimerId);
        fallbackTimerId = null;
      }

      if (barRef.current) {
        barRef.current.style.transform = 'scaleX(1)';
      }
      if (lastDisplayed !== 100) {
        lastDisplayed = 100;
        setDisplayPercent(100);
      }

      setPhase('holding');
      holdTimerId = window.setTimeout(() => {
        if (cancelled) {
          return;
        }
        setPhase('fading');
        fadeTimerId = window.setTimeout(() => {
          if (cancelled) {
            return;
          }
          setPhase('done');
        }, FADE_OUT_MS);
      }, HOLD_AT_100_MS);
    };

    const tick = (now: number) => {
      if (cancelled || finishing) {
        return;
      }

      const dt = Math.min(0.1, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;
      const elapsed = now - mountTime;

      if (!hasSeenRealLoad && !isComplete) {
        const baseline = 24 * (1 - Math.exp(-elapsed / 900));
        targetProgress = Math.max(targetProgress, baseline);
      }

      const rate = isComplete ? 8.5 : 6.0;
      const expStep = (targetProgress - currentProgress) * (1 - Math.exp(-dt * rate));
      const step = isComplete ? Math.max(expStep, 45 * dt) : expStep;
      currentProgress = Math.min(targetProgress, currentProgress + step);

      if (isComplete && currentProgress >= 99.6) {
        currentProgress = 100;
      }

      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${currentProgress / 100})`;
      }

      const rounded = Math.round(currentProgress);
      if (rounded !== lastDisplayed) {
        lastDisplayed = rounded;
        setDisplayPercent(rounded);
      }

      if (isComplete && currentProgress >= 100) {
        rafId = null;
        triggerFinishSequence();
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    fallbackTimerId = window.setTimeout(() => {
      fallbackTimerId = null;
      isComplete = true;
      targetProgress = 100;
    }, SAFETY_FALLBACK_MS);

    rafId = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      if (fallbackTimerId !== null) {
        window.clearTimeout(fallbackTimerId);
      }
      if (holdTimerId !== null) {
        window.clearTimeout(holdTimerId);
      }
      if (fadeTimerId !== null) {
        window.clearTimeout(fadeTimerId);
      }

      if (DefaultLoadingManager.onStart === handleStart) {
        DefaultLoadingManager.onStart = prevOnStart;
      }
      if (DefaultLoadingManager.onProgress === handleProgress) {
        DefaultLoadingManager.onProgress = prevOnProgress;
      }
      if (DefaultLoadingManager.onLoad === handleLoad) {
        DefaultLoadingManager.onLoad = prevOnLoad;
      }
      if (DefaultLoadingManager.onError === handleError) {
        DefaultLoadingManager.onError = prevOnError;
      }
    };
  }, []);

  if (phase === 'done') {
    return (
      <div
        data-preloader-state="done"
        aria-hidden="true"
        className="pointer-events-none hidden"
      />
    );
  }

  const isFading = phase === 'fading';

  return (
    <div
      data-preloader-state="loading"
      role="status"
      aria-live="polite"
      aria-label="Loading museum exhibition"
      className={`fixed inset-0 z-[90] flex flex-col items-center justify-center bg-[#0E0D0C] px-6 text-center select-none transition-opacity duration-[650ms] ease-out pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] pl-[max(1.5rem,env(safe-area-inset-left))] pr-[max(1.5rem,env(safe-area-inset-right))] ${
        isFading
          ? 'pointer-events-none opacity-0'
          : 'pointer-events-auto opacity-100'
      }`}
    >
      <div className="flex flex-col items-center">
        <h1 className="font-serif text-4xl font-normal tracking-tight text-[#F4F2EE] sm:text-5xl">
          Our Story
        </h1>
        <p className="font-calligraphy mt-2 text-2xl font-normal tracking-wide text-[#C8A97E] sm:text-3xl">
          Mulo &amp; Windy
        </p>

        <div
          role="progressbar"
          aria-label="Asset loading progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={displayPercent}
          className="mt-8 h-px w-[180px] overflow-hidden bg-[#F4F2EE]/14"
        >
          <div
            ref={barRef}
            className="h-full w-full origin-left bg-[#A68A64]"
            style={{ transform: 'scaleX(0)' }}
          />
        </div>

        <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.24em] tabular-nums text-[#F4F2EE]/70">
          {formatProgressPercent(displayPercent)}
        </p>
      </div>
    </div>
  );
}
