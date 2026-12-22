'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { WishlistItem } from '@/data/wishlist.config';
import { audioManager } from '@/lib/audioManager';
import { useMuseumStore } from '@/store/useMuseumStore';
import {
  Book3DScene,
  type Book3DController,
  type BookFocusMode,
  type ProjectedRowHitbox,
} from '@/components/wishlist/Book3DScene';
import { BookFocusWorkingZone } from '@/components/wishlist/BookFocusWorkingZone';

const ROW_TAP_MAX_DISTANCE_PX = 12;

function WishlistBookStage() {
  const wishlistItems = useMuseumStore((state) => state.wishlistItems);
  const wishlistLoading = useMuseumStore((state) => state.wishlistLoading);
  const wishlistError = useMuseumStore((state) => state.wishlistError);
  const closeWishlistBook = useMuseumStore((state) => state.closeWishlistBook);
  const fetchWishlist = useMuseumStore((state) => state.fetchWishlist);
  const createWishlistItem = useMuseumStore(
    (state) => state.createWishlistItem
  );
  const updateWishlistItem = useMuseumStore(
    (state) => state.updateWishlistItem
  );
  const toggleWishlistStatus = useMuseumStore(
    (state) => state.toggleWishlistStatus
  );
  const deleteWishlistItem = useMuseumStore(
    (state) => state.deleteWishlistItem
  );

  const [focusMode, setFocusMode] = useState<BookFocusMode | null>(null);
  const [rowHitboxes, setRowHitboxes] = useState<ProjectedRowHitbox[]>([]);
  const [isClosing, setIsClosing] = useState(false);

  const controllerRef = useRef<Book3DController | null>(null);
  const rowPointerStartRef = useRef<{
    x: number;
    y: number;
    key: string;
  } | null>(null);

  const triggerClose = useCallback(() => {
    if (isClosing) return;
    audioManager.playArtifactClick();
    setFocusMode(null);
    setRowHitboxes([]);
    setIsClosing(true);
  }, [isClosing]);

  const handleDismissFocus = useCallback(() => {
    audioManager.playArtifactClick();
    setFocusMode(null);
  }, []);

  const handleFlipSound = useCallback(() => {
    audioManager.playArchitecturalClickFoley();
  }, []);

  const openEntryFocus = useCallback((hitbox: ProjectedRowHitbox) => {
    controllerRef.current?.cancelDrag();
    audioManager.playArtifactClick();
    setFocusMode({
      type: 'inspect-entry',
      entryId: hitbox.entryId,
      side: hitbox.side,
      pageIndex: hitbox.pageIndex,
      pageNumber: hitbox.pageNumber,
      startLine: hitbox.startLine,
      endLine: hitbox.endLine,
      yNormStart: hitbox.yNormStart,
      yNormEnd: hitbox.yNormEnd,
    });
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (focusMode !== null) {
          handleDismissFocus();
          return;
        }
        triggerClose();
        return;
      }

      if (focusMode !== null) {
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
  }, [focusMode, handleDismissFocus, triggerClose]);

  const handleToggleItemStatus = useCallback(
    async (item: WishlistItem) => {
      audioManager.playArtifactClick();
      const nextStatus = item.status === 'unlocked' ? 'upcoming' : 'unlocked';
      await toggleWishlistStatus(item.id, nextStatus);
    },
    [toggleWishlistStatus]
  );

  const handleDeleteItem = useCallback(
    async (item: WishlistItem) => {
      audioManager.playArtifactClick();
      await deleteWishlistItem(item.id);
    },
    [deleteWishlistItem]
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Our Story — Mulo & Windy"
      onWheel={(event) => event.stopPropagation()}
      onTouchMove={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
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
          focusMode={focusMode}
          isClosing={isClosing}
          controllerRef={controllerRef}
          onFlipSound={handleFlipSound}
          onFocusModeChange={setFocusMode}
          onRowHitboxesChange={setRowHitboxes}
          onClosedComplete={closeWishlistBook}
        >
          {focusMode === null && !isClosing && rowHitboxes.length > 0 ? (
            <div className="pointer-events-none fixed inset-0 z-20">
              {rowHitboxes.map((hitbox) => (
                <button
                  key={hitbox.key}
                  type="button"
                  data-wishlist-row-hitbox={hitbox.entryId}
                  aria-label={`Inspect wish: ${hitbox.title}`}
                  style={{
                    left: `${hitbox.leftPct}%`,
                    top: `${hitbox.topPct}%`,
                    width: `${hitbox.widthPct}%`,
                    height: `${hitbox.heightPct}%`,
                  }}
                  onPointerDown={(event) => {
                    // Do not stopPropagation so Hold & Slide starting on a row bubbles into Book3DScene drag.
                    rowPointerStartRef.current = {
                      x: event.clientX,
                      y: event.clientY,
                      key: hitbox.key,
                    };
                  }}
                  onPointerUp={(event) => {
                    const start = rowPointerStartRef.current;
                    rowPointerStartRef.current = null;
                    if (!start || start.key !== hitbox.key) return;
                    const dist = Math.hypot(
                      event.clientX - start.x,
                      event.clientY - start.y
                    );
                    if (dist <= ROW_TAP_MAX_DISTANCE_PX) {
                      event.stopPropagation();
                      openEntryFocus(hitbox);
                    }
                  }}
                  onPointerCancel={() => {
                    rowPointerStartRef.current = null;
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      openEntryFocus(hitbox);
                    }
                  }}
                  className="pointer-events-auto absolute touch-none cursor-pointer border-0 bg-transparent transition-colors duration-150 hover:bg-[#A68A64]/10 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A68A64]/70"
                />
              ))}
            </div>
          ) : null}
        </Book3DScene>
      </div>

      {!isClosing ? (
        <BookFocusWorkingZone
          focusMode={focusMode}
          items={wishlistItems}
          onDismiss={handleDismissFocus}
          onCreateItem={createWishlistItem}
          onUpdateItem={updateWishlistItem}
          onToggleStatus={handleToggleItemStatus}
          onDeleteItem={handleDeleteItem}
        />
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
