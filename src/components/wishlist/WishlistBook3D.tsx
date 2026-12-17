'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { WishlistStatus } from '@/data/wishlist.config';
import { audioManager } from '@/lib/audioManager';
import {
  useMuseumStore,
  type CreateWishlistItemInput,
} from '@/store/useMuseumStore';
import { BookCover } from '@/components/wishlist/BookCover';
import { QuillPen } from '@/components/wishlist/QuillPen';
import { WishlistInlineComposer } from '@/components/wishlist/WishlistInlineComposer';
import { WishlistPaperPage } from '@/components/wishlist/WishlistPaperPage';

const ENTRIES_PER_PAGE = 3;
const COVER_AUTO_OPEN_MS = 520;
const CLOSE_ANIMATION_MS = 340;
const FLIP_ANIMATION_MS = 420;
const SWIPE_THRESHOLD_PX = 48;

type BookPhase = 'rising' | 'cover' | 'open' | 'closing';
type FlipDirection = 'next' | 'prev' | null;

interface WishlistBookStageProps {
  curatorName: string;
}

function WishlistBookStage({ curatorName }: WishlistBookStageProps) {
  const wishlistItems = useMuseumStore((state) => state.wishlistItems);
  const wishlistLoading = useMuseumStore((state) => state.wishlistLoading);
  const wishlistError = useMuseumStore((state) => state.wishlistError);
  const closeWishlistBook = useMuseumStore((state) => state.closeWishlistBook);
  const fetchWishlist = useMuseumStore((state) => state.fetchWishlist);
  const createWishlistItem = useMuseumStore(
    (state) => state.createWishlistItem
  );
  const toggleWishlistStatus = useMuseumStore(
    (state) => state.toggleWishlistStatus
  );
  const deleteWishlistItem = useMuseumStore(
    (state) => state.deleteWishlistItem
  );

  const [phase, setPhase] = useState<BookPhase>('rising');
  const [isWritingMode, setIsWritingMode] = useState(false);
  const [pageCursor, setPageCursor] = useState(0);
  const [isDesktopSpread, setIsDesktopSpread] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(min-width: 768px)').matches
      : true
  );
  const [flipDirection, setFlipDirection] = useState<FlipDirection>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  const touchStartXRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const flipTimerRef = useRef<number | null>(null);

  // Rise from bottom -> cover view -> auto open cover smoothly
  useEffect(() => {
    let openTimerId: number | null = null;
    const rafId = window.requestAnimationFrame(() => {
      setPhase('cover');
      openTimerId = window.setTimeout(() => {
        setPhase((current) => (current === 'cover' ? 'open' : current));
      }, COVER_AUTO_OPEN_MS);
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      if (openTimerId !== null) {
        window.clearTimeout(openTimerId);
      }
    };
  }, []);

  // Track responsive desktop vs mobile spread layout
  useEffect(() => {
    const mediaQuery = window.matchMedia('(min-width: 768px)');
    const handleChange = (event: MediaQueryListEvent) => {
      setIsDesktopSpread(event.matches);
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      if (flipTimerRef.current !== null) {
        window.clearTimeout(flipTimerRef.current);
      }
    };
  }, []);

  const totalPages = Math.max(
    1,
    Math.ceil(wishlistItems.length / ENTRIES_PER_PAGE)
  );
  const pageStep = isDesktopSpread ? 2 : 1;
  const maxCursor = isDesktopSpread
    ? Math.max(0, Math.floor((totalPages - 1) / 2) * 2)
    : Math.max(0, totalPages - 1);
  const safeCursor = Math.min(pageCursor, maxCursor);

  const leftItems = useMemo(() => {
    const start = safeCursor * ENTRIES_PER_PAGE;
    return wishlistItems.slice(start, start + ENTRIES_PER_PAGE);
  }, [wishlistItems, safeCursor]);

  const rightItems = useMemo(() => {
    const start = (safeCursor + 1) * ENTRIES_PER_PAGE;
    return wishlistItems.slice(start, start + ENTRIES_PER_PAGE);
  }, [wishlistItems, safeCursor]);

  const unlockedCount = useMemo(
    () => wishlistItems.filter((item) => item.status === 'unlocked').length,
    [wishlistItems]
  );

  const triggerClose = useCallback(() => {
    if (phase === 'closing') return;
    audioManager.playArtifactClick();
    setIsWritingMode(false);
    setPhase('closing');
    closeTimerRef.current = window.setTimeout(() => {
      closeWishlistBook();
    }, CLOSE_ANIMATION_MS);
  }, [phase, closeWishlistBook]);

  const triggerFlip = useCallback((direction: 'next' | 'prev') => {
    setFlipDirection(direction);
    if (flipTimerRef.current !== null) {
      window.clearTimeout(flipTimerRef.current);
    }
    flipTimerRef.current = window.setTimeout(() => {
      setFlipDirection(null);
    }, FLIP_ANIMATION_MS);
  }, []);

  const goToNextPage = useCallback(() => {
    if (phase !== 'open' || safeCursor >= maxCursor) return;
    audioManager.playArtifactClick();
    setIsWritingMode(false);
    setPageCursor(Math.min(maxCursor, safeCursor + pageStep));
    triggerFlip('next');
  }, [phase, safeCursor, maxCursor, pageStep, triggerFlip]);

  const goToPrevPage = useCallback(() => {
    if (phase !== 'open' || safeCursor <= 0) return;
    audioManager.playArtifactClick();
    setIsWritingMode(false);
    setPageCursor(Math.max(0, safeCursor - pageStep));
    triggerFlip('prev');
  }, [phase, safeCursor, pageStep, triggerFlip]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        triggerClose();
        return;
      }

      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
        return;
      }

      if (event.key === 'ArrowRight') {
        goToNextPage();
      } else if (event.key === 'ArrowLeft') {
        goToPrevPage();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [triggerClose, goToNextPage, goToPrevPage]);

  const handleToggleWritingMode = () => {
    audioManager.playArtifactClick();
    if (phase === 'cover') {
      setPhase('open');
      setIsWritingMode(true);
      return;
    }
    setIsWritingMode((prev) => !prev);
  };

  const handleCreateEntry = async (input: CreateWishlistItemInput) => {
    const result = await createWishlistItem(input);
    if (result.ok) {
      const nextCount = wishlistItems.length + 1;
      const nextTotalPages = Math.max(
        1,
        Math.ceil(nextCount / ENTRIES_PER_PAGE)
      );
      const nextMaxCursor = isDesktopSpread
        ? Math.max(0, Math.floor((nextTotalPages - 1) / 2) * 2)
        : Math.max(0, nextTotalPages - 1);
      setIsWritingMode(false);
      setPageCursor(nextMaxCursor);
      audioManager.playArtifactClick();
    }
    return result;
  };

  const handleToggleStatus = async (id: string, nextStatus: WishlistStatus) => {
    setBusyItemId(id);
    audioManager.playArtifactClick();
    await toggleWishlistStatus(id, nextStatus);
    setBusyItemId(null);
  };

  const handleDeleteEntry = async (id: string) => {
    setBusyItemId(id);
    audioManager.playArtifactClick();
    await deleteWishlistItem(id);
    setBusyItemId(null);
  };

  const isVisible = phase === 'cover' || phase === 'open';
  const isCoverOpen = phase === 'open';

  const stageTransformClass =
    phase === 'rising'
      ? 'translate-y-[100vh] rotate-x-[22deg] scale-[0.92] opacity-0'
      : phase === 'closing'
        ? 'translate-y-[100vh] rotate-x-[18deg] scale-[0.94] opacity-0'
        : 'translate-y-0 rotate-x-0 scale-100 opacity-100';

  const pageLabel = isDesktopSpread
    ? `PAGES ${String(safeCursor + 1).padStart(2, '0')}–${String(
        Math.min(safeCursor + 2, totalPages)
      ).padStart(2, '0')}`
    : `PAGE ${String(safeCursor + 1).padStart(2, '0')} / ${String(
        totalPages
      ).padStart(2, '0')}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Our Story — Private Wishlist Ledger"
      onWheel={(event) => event.stopPropagation()}
      onTouchMove={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden px-3 py-4 sm:px-6 sm:py-6"
    >
      {/* Dimmed blur backdrop */}
      <button
        type="button"
        aria-label="Close wishlist book backdrop"
        onClick={triggerClose}
        className={`absolute inset-0 bg-[#0A0908]/80 backdrop-blur-sm transition-opacity duration-300 ${
          isVisible ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Rising 3D Book Stage */}
      <div
        className={`book-perspective relative z-10 flex w-full max-w-[960px] flex-col items-center transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${stageTransformClass}`}
      >
        <div
          onTouchStart={(event) => {
            touchStartXRef.current = event.changedTouches[0]?.clientX ?? null;
          }}
          onTouchEnd={(event) => {
            if (touchStartXRef.current === null || isWritingMode) return;
            const endX = event.changedTouches[0]?.clientX ?? touchStartXRef.current;
            const deltaX = endX - touchStartXRef.current;
            touchStartXRef.current = null;
            if (deltaX <= -SWIPE_THRESHOLD_PX) {
              goToNextPage();
            } else if (deltaX >= SWIPE_THRESHOLD_PX) {
              goToPrevPage();
            }
          }}
          className={`relative mt-10 w-full transition-all duration-500 md:mt-12 ${
            isCoverOpen
              ? 'max-w-[440px] md:max-w-[920px]'
              : 'max-w-[360px] sm:max-w-[430px]'
          }`}
        >
          {/* Peeking Vintage Quill Pen behind the top-right cover */}
          <QuillPen
            isBookOpen={isCoverOpen}
            isWritingMode={isWritingMode}
            onToggleWritingMode={handleToggleWritingMode}
          />

          {/* Main Book Shell */}
          <div className="book-perspective relative z-10 h-[540px] w-full sm:h-[580px]">
            {/* Closed Leather Cover Leaf (flips open in 3D on desktop; fades/folds on mobile) */}
            <div
              className={`book-preserve-3d book-backface-hidden absolute inset-0 z-30 origin-left transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isCoverOpen
                  ? 'pointer-events-none opacity-0 md:opacity-0 md:[transform:rotateY(-178deg)]'
                  : 'opacity-100 [transform:rotateY(0deg)]'
              }`}
            >
              <BookCover
                isInteractive={phase === 'cover'}
                onOpen={() => {
                  audioManager.playArtifactClick();
                  setPhase('open');
                }}
              />
            </div>

            {/* Open Leather-Bound Book Spread */}
            <div
              className={`relative flex h-full w-full rounded-[10px] border border-[#A68A64]/35 bg-[#1B120E] p-2 shadow-[0_28px_64px_rgba(0,0,0,0.72)] transition-opacity duration-500 sm:p-3 ${
                isCoverOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
            >
              {/* Stacked archival paper edges */}
              <div className="relative flex h-full w-full overflow-hidden rounded-[6px] border border-[#C7BDAF] bg-[#EAE4D8] shadow-[inset_0_0_0_1px_rgba(26,26,26,0.08)]">
                {/* Desktop Left Page */}
                <div className="hidden h-full w-1/2 border-r border-[#1A1A1A]/15 md:block">
                  <WishlistPaperPage
                    pageNumber={safeCursor + 1}
                    side="left"
                    items={leftItems}
                    isLoading={wishlistLoading}
                    errorMessage={wishlistError}
                    busyItemId={busyItemId}
                    onRetry={() => void fetchWishlist()}
                    onLiftQuill={() => setIsWritingMode(true)}
                    onToggleStatus={handleToggleStatus}
                    onDelete={handleDeleteEntry}
                  />
                </div>

                {/* Desktop Right Page OR Mobile Single Page */}
                <div className="relative h-full w-full md:w-1/2">
                  {isWritingMode ? (
                    <div className="book-paper-lines h-full w-full px-5 py-5 shadow-[inset_14px_0_24px_-14px_rgba(23,15,12,0.28)] sm:px-7 sm:py-6">
                      <WishlistInlineComposer
                        curatorName={curatorName}
                        onCancel={() => {
                          audioManager.playArtifactClick();
                          setIsWritingMode(false);
                        }}
                        onSubmitEntry={handleCreateEntry}
                      />
                    </div>
                  ) : (
                    <WishlistPaperPage
                      pageNumber={
                        isDesktopSpread ? safeCursor + 2 : safeCursor + 1
                      }
                      side={isDesktopSpread ? 'right' : 'single'}
                      items={isDesktopSpread ? rightItems : leftItems}
                      isLoading={wishlistLoading}
                      errorMessage={wishlistError}
                      busyItemId={busyItemId}
                      onRetry={() => void fetchWishlist()}
                      onLiftQuill={() => setIsWritingMode(true)}
                      onToggleStatus={handleToggleStatus}
                      onDelete={handleDeleteEntry}
                    />
                  )}

                  {/* Edge tap targets for desktop quick page flip */}
                  {!isWritingMode && safeCursor < maxCursor ? (
                    <button
                      type="button"
                      onClick={goToNextPage}
                      aria-label="Flip to next page"
                      className="hidden md:block absolute inset-y-10 right-0 w-7 cursor-pointer bg-transparent transition-colors hover:bg-[#A68A64]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
                    />
                  ) : null}
                </div>

                {!isWritingMode && safeCursor > 0 ? (
                  <button
                    type="button"
                    onClick={goToPrevPage}
                    aria-label="Flip to previous page"
                    className="hidden md:block absolute inset-y-10 left-0 w-7 cursor-pointer bg-transparent transition-colors hover:bg-[#A68A64]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
                  />
                ) : null}

                {/* Center Binding Spine Gutter Shadow (Desktop Spread) */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/2 hidden w-7 -translate-x-1/2 bg-gradient-to-r from-transparent via-[#170F0C]/25 to-transparent md:block"
                />

                {/* 3D Animated Turning Page Leaf */}
                {flipDirection ? (
                  <div
                    aria-hidden="true"
                    className={`book-paper-lines pointer-events-none absolute inset-y-0 right-0 z-20 w-full border-l border-[#1A1A1A]/15 shadow-[-10px_0_24px_rgba(23,15,12,0.28)] md:w-1/2 ${
                      flipDirection === 'next'
                        ? 'animate-book-flip-next'
                        : 'animate-book-flip-prev'
                    }`}
                  />
                ) : null}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Archival Folio Controls */}
        <footer className="relative z-20 mt-4 flex w-full max-w-[920px] flex-wrap items-center justify-between gap-2 px-1 text-[#F4F2EE]">
          <div className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.18em] text-[#F4F2EE]/75 tabular-nums">
            <span>
              {String(unlockedCount).padStart(2, '0')} /{' '}
              {String(wishlistItems.length).padStart(2, '0')} UNLOCKED
            </span>
            {isCoverOpen ? (
              <>
                <span aria-hidden="true" className="text-[#A68A64]/60">
                  ·
                </span>
                <span className="text-[#C8A97E]">{pageLabel}</span>
              </>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {isCoverOpen ? (
              <>
                <button
                  type="button"
                  disabled={safeCursor <= 0}
                  onClick={goToPrevPage}
                  aria-label="Previous ledger page"
                  className="inline-flex min-h-[44px] items-center gap-1 border border-[#A68A64]/35 bg-[#141312]/80 px-3 font-mono text-[10px] uppercase tracking-[0.18em] text-[#F4F2EE] transition-all duration-150 hover:border-[#A68A64] hover:text-[#C8A97E] active:scale-[0.98] disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>PREV</span>
                </button>

                <button
                  type="button"
                  disabled={safeCursor >= maxCursor}
                  onClick={goToNextPage}
                  aria-label="Next ledger page"
                  className="inline-flex min-h-[44px] items-center gap-1 border border-[#A68A64]/35 bg-[#141312]/80 px-3 font-mono text-[10px] uppercase tracking-[0.18em] text-[#F4F2EE] transition-all duration-150 hover:border-[#A68A64] hover:text-[#C8A97E] active:scale-[0.98] disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
                >
                  <span>NEXT</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    audioManager.playArtifactClick();
                    setIsWritingMode(false);
                    setPhase('cover');
                  }}
                  className="hidden sm:inline-flex min-h-[44px] items-center border border-[#F4F2EE]/20 bg-[#141312]/80 px-3 font-mono text-[10px] uppercase tracking-[0.18em] text-[#F4F2EE]/80 transition-all duration-150 hover:border-[#A68A64] hover:text-[#C8A97E] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
                >
                  COVER
                </button>
              </>
            ) : null}

            <button
              type="button"
              onClick={triggerClose}
              aria-label="Close wishlist ledger"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 border border-[#A68A64]/50 bg-[#141312]/85 px-3 font-mono text-[10px] uppercase tracking-[0.18em] text-[#F4F2EE] transition-all duration-150 hover:border-[#A68A64] hover:text-[#C8A97E] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">CLOSE</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

export function WishlistBook3D() {
  const curator = useMuseumStore((state) => state.curator);
  const isWishlistBookOpen = useMuseumStore(
    (state) => state.isWishlistBookOpen
  );

  if (!curator || !isWishlistBookOpen) {
    return null;
  }

  return <WishlistBookStage curatorName={curator.displayName} />;
}
