'use client';

import { useCallback, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import Lenis from 'lenis';
import { EntryOverlay } from '@/components/hud/EntryOverlay';
import { InspectDrawer } from '@/components/hud/InspectDrawer';
import { MuseumHUD } from '@/components/hud/MuseumHUD';
import { audioManager } from '@/lib/audioManager';
import { useMuseumStore } from '@/store/useMuseumStore';

const MuseumCanvas = dynamic(
  () =>
    import('@/components/canvas/MuseumCanvas').then((mod) => mod.MuseumCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="fixed inset-0 z-0 flex items-center justify-center bg-[#0E0D0C]">
        <span className="font-mono text-xs uppercase tracking-[0.22em] text-[#F4F2EE]/70">
          Preparing Exhibition Space
        </span>
      </div>
    ),
  }
);

function resetScrollAndCursorState() {
  document.documentElement.classList.remove(
    'lenis',
    'lenis-smooth',
    'lenis-stopped',
    'lenis-scrolling'
  );
  document.documentElement.style.overflow = '';
  document.body.style.overflow = '';
  document.body.style.cursor = 'auto';
}

export default function HomePage() {
  const hasEntered = useMuseumStore((state) => state.hasEntered);
  const inspectedExhibitId = useMuseumStore(
    (state) => state.inspectedExhibitId
  );
  const setScrollProgress = useMuseumStore((state) => state.setScrollProgress);
  const setInspectedExhibitId = useMuseumStore(
    (state) => state.setInspectedExhibitId
  );

  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    if (!hasEntered) return;

    resetScrollAndCursorState();

    const lenis = new Lenis({
      lerp: 0.08,
      smoothWheel: true,
      syncTouch: true,
      touchMultiplier: 1.4,
    });

    lenisRef.current = lenis;

    lenis.on('scroll', ({ progress }: { progress: number }) => {
      if (useMuseumStore.getState().inspectedExhibitId !== null) return;
      setScrollProgress(progress);
    });

    const initialProgress = useMuseumStore.getState().scrollProgress;
    if (initialProgress > 0) {
      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight
      );
      if (maxScroll > 0) {
        lenis.scrollTo(initialProgress * maxScroll, { immediate: true });
      }
    }

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(raf);
    };

    rafId = window.requestAnimationFrame(raf);

    return () => {
      window.cancelAnimationFrame(rafId);
      lenis.start();
      lenis.destroy();
      lenisRef.current = null;
      resetScrollAndCursorState();
    };
  }, [hasEntered, setScrollProgress]);

  useEffect(() => {
    return () => {
      setInspectedExhibitId(null);
      audioManager.pauseForRouteLeave();
      resetScrollAndCursorState();
    };
  }, [setInspectedExhibitId]);

  useEffect(() => {
    const lenis = lenisRef.current;
    if (!lenis) return;

    if (inspectedExhibitId) {
      lenis.stop();
    } else {
      lenis.start();
    }
  }, [inspectedExhibitId]);

  const handleNavigateToProgress = useCallback(
    (targetProgress: number) => {
      const clamped = Math.min(1, Math.max(0, targetProgress));
      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight
      );
      const targetY = clamped * maxScroll;

      if (lenisRef.current) {
        lenisRef.current.scrollTo(targetY);
      } else {
        window.scrollTo({ top: targetY, behavior: 'smooth' });
      }
      setScrollProgress(clamped);
    },
    [setScrollProgress]
  );

  return (
    <main className="relative min-h-screen bg-[#0E0D0C] text-[#F4F2EE]">
      <MuseumCanvas />
      <EntryOverlay />
      <MuseumHUD onNavigateToProgress={handleNavigateToProgress} />
      <InspectDrawer />

      {/* Virtual scroll runway driving the camera spline once entered */}
      <div
        aria-hidden="true"
        className={hasEntered ? 'h-[400vh] w-full' : 'h-screen w-full'}
      />
    </main>
  );
}
