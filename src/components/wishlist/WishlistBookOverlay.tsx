'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { X } from 'lucide-react';
import type { WishlistCategory, WishlistItem } from '@/data/wishlist.config';
import { audioManager } from '@/lib/audioManager';
import { ENTRIES_PER_PAGE } from '@/lib/bookPageTextures';
import { useMuseumStore } from '@/store/useMuseumStore';
import {
  Book3DScene,
  type Book3DController,
  type WritingScreenRect,
} from '@/components/wishlist/Book3DScene';

const SWIPE_THRESHOLD_PX = 48;

const CATEGORY_OPTIONS: readonly { value: WishlistCategory; label: string }[] = [
  { value: 'place', label: 'Place' },
  { value: 'activity', label: 'Activity' },
  { value: 'food', label: 'Food' },
  { value: 'milestone', label: 'Milestone' },
];

function WishlistBookStage() {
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

  const [isWritingMode, setIsWritingMode] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [writingRect, setWritingRect] = useState<WritingScreenRect | null>(
    null
  );

  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState<WishlistCategory>('place');
  const [targetNote, setTargetNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const controllerRef = useRef<Book3DController | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const pendingDeleteTimerRef = useRef<number | null>(null);

  const totalPages = Math.max(
    1,
    Math.ceil(wishlistItems.length / ENTRIES_PER_PAGE)
  );
  const maxSpreadCursor = useMemo(
    () => Math.max(0, Math.floor((totalPages - 1) / 2) * 2),
    [totalPages]
  );

  useEffect(() => {
    return () => {
      if (pendingDeleteTimerRef.current !== null) {
        window.clearTimeout(pendingDeleteTimerRef.current);
      }
    };
  }, []);

  const triggerClose = useCallback(() => {
    if (isClosing) return;
    audioManager.playArtifactClick();
    setIsWritingMode(false);
    setPendingDeleteId(null);
    setIsClosing(true);
  }, [isClosing]);

  const handleExitWritingForFlip = useCallback(() => {
    setIsWritingMode(false);
    setPendingDeleteId(null);
  }, []);

  const handleFlipSound = useCallback(() => {
    audioManager.playArtifactClick();
  }, []);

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
        controllerRef.current?.flipPage('next');
      } else if (event.key === 'ArrowLeft') {
        controllerRef.current?.flipPage('prev');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [triggerClose]);

  const handleToggleItemStatus = useCallback(
    (item: WishlistItem) => {
      audioManager.playArtifactClick();
      setPendingDeleteId(null);
      const nextStatus = item.status === 'unlocked' ? 'upcoming' : 'unlocked';
      void toggleWishlistStatus(item.id, nextStatus);
    },
    [toggleWishlistStatus]
  );

  const handleDeleteItemClick = useCallback(
    (item: WishlistItem) => {
      audioManager.playArtifactClick();
      if (pendingDeleteId === item.id) {
        setPendingDeleteId(null);
        if (pendingDeleteTimerRef.current !== null) {
          window.clearTimeout(pendingDeleteTimerRef.current);
          pendingDeleteTimerRef.current = null;
        }
        void deleteWishlistItem(item.id);
        return;
      }

      setPendingDeleteId(item.id);
      if (pendingDeleteTimerRef.current !== null) {
        window.clearTimeout(pendingDeleteTimerRef.current);
      }
      pendingDeleteTimerRef.current = window.setTimeout(() => {
        setPendingDeleteId(null);
        pendingDeleteTimerRef.current = null;
      }, 3500);
    },
    [pendingDeleteId, deleteWishlistItem]
  );

  const handleToggleWritingMode = useCallback(() => {
    audioManager.playArtifactClick();
    setPendingDeleteId(null);
    setFormError(null);
    setIsWritingMode((prev) => {
      const next = !prev;
      if (next) {
        controllerRef.current?.jumpToSpread(maxSpreadCursor);
      }
      return next;
    });
  }, [maxSpreadCursor]);

  const handleSubmitEntry = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError('Write a title on the first line.');
      return;
    }

    setIsSaving(true);
    setFormError(null);

    const result = await createWishlistItem({
      title: trimmedTitle,
      location: location.trim(),
      category,
      targetNote: targetNote.trim(),
    });

    if (!result.ok) {
      setIsSaving(false);
      setFormError(result.error ?? 'Could not save entry.');
      return;
    }

    const nextTotalPages = Math.max(
      1,
      Math.ceil((wishlistItems.length + 1) / ENTRIES_PER_PAGE)
    );
    const nextSpread = Math.max(0, Math.floor((nextTotalPages - 1) / 2) * 2);

    setIsSaving(false);
    setTitle('');
    setLocation('');
    setTargetNote('');
    setCategory('place');
    setIsWritingMode(false);
    controllerRef.current?.jumpToSpread(nextSpread);
    audioManager.playArtifactClick();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Our Story — Mulo & Windy"
      onWheel={(event) => event.stopPropagation()}
      onTouchMove={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      onTouchStart={(event) => {
        touchStartXRef.current = event.changedTouches[0]?.clientX ?? null;
      }}
      onTouchEnd={(event) => {
        if (touchStartXRef.current === null || isWritingMode) return;
        const endX = event.changedTouches[0]?.clientX ?? touchStartXRef.current;
        const deltaX = endX - touchStartXRef.current;
        touchStartXRef.current = null;
        if (deltaX <= -SWIPE_THRESHOLD_PX) {
          controllerRef.current?.flipPage('next');
        } else if (deltaX >= SWIPE_THRESHOLD_PX) {
          controllerRef.current?.flipPage('prev');
        }
      }}
      className="fixed inset-0 z-50 overflow-hidden select-none"
    >
      <button
        type="button"
        aria-label="Close book"
        onClick={triggerClose}
        className={`absolute inset-0 bg-[#0A0908]/78 backdrop-blur-md transition-opacity duration-300 ${
          isClosing ? 'opacity-0' : 'opacity-100'
        }`}
      />

      <button
        type="button"
        onClick={triggerClose}
        aria-label="Close book"
        className="absolute right-4 top-4 z-30 inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-[#F4F2EE]/70 transition-colors duration-150 hover:text-[#C8A97E] active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64] sm:right-6 sm:top-6"
      >
        <X className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
      </button>

      {wishlistError ? (
        <button
          type="button"
          onClick={() => void fetchWishlist()}
          className="absolute bottom-5 left-1/2 z-30 min-h-[44px] -translate-x-1/2 border border-[#A68A64]/45 bg-[#141312]/90 px-4 font-mono text-[10px] uppercase tracking-[0.18em] text-[#F4F2EE] transition-colors hover:border-[#A68A64] hover:text-[#C8A97E]"
        >
          Retry Sync
        </button>
      ) : null}

      <div className="relative z-10 h-full w-full pointer-events-auto">
        <Book3DScene
          items={wishlistItems}
          isLoading={wishlistLoading}
          isWritingMode={isWritingMode}
          isClosing={isClosing}
          pendingDeleteId={pendingDeleteId}
          controllerRef={controllerRef}
          onFlipSound={handleFlipSound}
          onExitWritingForFlip={handleExitWritingForFlip}
          onToggleItemStatus={handleToggleItemStatus}
          onDeleteItemClick={handleDeleteItemClick}
          onToggleWritingMode={handleToggleWritingMode}
          onClosedComplete={closeWishlistBook}
          onWritingRectChange={setWritingRect}
        />
      </div>

      {isWritingMode && writingRect && !isClosing ? (
        <form
          onSubmit={(event) => void handleSubmitEntry(event)}
          style={{
            left: `${writingRect.leftPct}%`,
            top: `${writingRect.topPct}%`,
            width: `${writingRect.widthPct}%`,
            height: `${writingRect.heightPct}%`,
          }}
          className="absolute z-20 flex flex-col justify-between overflow-y-auto px-1 py-0.5 text-[#231F1D]"
        >
          <div className="space-y-1.5 sm:space-y-2.5">
            <input
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={120}
              required
              autoFocus
              aria-label="Title"
              placeholder="Write a wish..."
              className="w-full border-b border-[#1A1A1A]/20 bg-transparent py-0.5 font-handwriting text-xl leading-snug text-[#231F1D] placeholder:text-[#231F1D]/40 focus:border-[#A68A64] focus:outline-none sm:text-2xl"
            />

            <input
              type="text"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              maxLength={120}
              aria-label="Location"
              placeholder="Location..."
              className="w-full border-b border-[#1A1A1A]/16 bg-transparent py-0.5 font-handwriting text-base leading-snug text-[#231F1D] placeholder:text-[#231F1D]/40 focus:border-[#A68A64] focus:outline-none sm:text-lg"
            />

            <div className="flex flex-wrap gap-1 pt-0.5">
              {CATEGORY_OPTIONS.map((opt) => {
                const selected = category === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setCategory(opt.value)}
                    className={`min-h-[32px] px-2 font-handwriting text-sm transition-colors sm:text-base ${
                      selected
                        ? 'border-b border-[#8F724D] text-[#231F1D]'
                        : 'text-[#231F1D]/45 hover:text-[#231F1D]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <textarea
              rows={3}
              value={targetNote}
              onChange={(event) => setTargetNote(event.target.value)}
              maxLength={400}
              aria-label="Note"
              placeholder="Note..."
              className="w-full resize-none border-b border-[#1A1A1A]/16 bg-transparent py-0.5 font-handwriting text-base leading-relaxed text-[#231F1D] placeholder:text-[#231F1D]/40 focus:border-[#A68A64] focus:outline-none sm:text-lg"
            />

            {formError ? (
              <p
                role="alert"
                className="font-handwriting text-sm text-[#8B261D]"
              >
                {formError}
              </p>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => {
                audioManager.playArtifactClick();
                setIsWritingMode(false);
              }}
              className="min-h-[40px] px-2 font-handwriting text-base text-[#231F1D]/60 transition-colors hover:text-[#231F1D] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-[40px] border-b border-[#8F724D] px-2.5 font-handwriting text-lg font-semibold text-[#231F1D] transition-colors hover:text-[#8F724D] disabled:opacity-50"
            >
              {isSaving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

export function WishlistBookOverlay() {
  const curator = useMuseumStore((state) => state.curator);
  const isWishlistBookOpen = useMuseumStore(
    (state) => state.isWishlistBookOpen
  );

  if (!curator || !isWishlistBookOpen) {
    return null;
  }

  return <WishlistBookStage />;
}
