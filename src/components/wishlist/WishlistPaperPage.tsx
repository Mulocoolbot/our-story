'use client';

import type { WishlistItem, WishlistStatus } from '@/data/wishlist.config';
import { WishlistEntryRow } from '@/components/wishlist/WishlistEntryRow';

interface WishlistPaperPageProps {
  pageNumber: number;
  side: 'left' | 'right' | 'single';
  items: readonly WishlistItem[];
  isLoading: boolean;
  errorMessage: string | null;
  busyItemId: string | null;
  onRetry: () => void;
  onLiftQuill: () => void;
  onToggleStatus: (id: string, nextStatus: WishlistStatus) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

function PaperSkeletonRows() {
  return (
    <div aria-busy="true" aria-label="Loading ledger pages" className="space-y-6 pt-2">
      {[0, 1, 2].map((index) => (
        <div key={index} className="space-y-2 border-b border-[#1A1A1A]/10 pb-4">
          <div className="h-3 w-28 animate-pulse bg-[#1A1A1A]/10" />
          <div className="h-6 w-4/5 animate-pulse bg-[#1A1A1A]/14" />
          <div className="h-4 w-3/5 animate-pulse bg-[#1A1A1A]/8" />
        </div>
      ))}
    </div>
  );
}

export function WishlistPaperPage({
  pageNumber,
  side,
  items,
  isLoading,
  errorMessage,
  busyItemId,
  onRetry,
  onLiftQuill,
  onToggleStatus,
  onDelete,
}: WishlistPaperPageProps) {
  const gutterShadowClass =
    side === 'left'
      ? 'shadow-[inset_-14px_0_24px_-14px_rgba(23,15,12,0.28)]'
      : side === 'right'
        ? 'shadow-[inset_14px_0_24px_-14px_rgba(23,15,12,0.28)]'
        : 'shadow-[inset_10px_0_20px_-14px_rgba(23,15,12,0.22)]';

  return (
    <div
      className={`book-paper-lines relative flex h-full flex-col justify-between px-5 py-5 text-[#231F1D] sm:px-7 sm:py-6 ${gutterShadowClass}`}
    >
      <div className="flex items-center justify-between border-b border-[#1A1A1A]/14 pb-2">
        <span className="font-mono text-[9px] uppercase tracking-[0.22em] text-[#8F724D]">
          MULO &amp; WINDY · FOLIO
        </span>
        <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#1A1A1A]/50 tabular-nums">
          PAGE {String(pageNumber).padStart(2, '0')}
        </span>
      </div>

      <div className="my-2 flex-1 overflow-y-auto pr-1">
        {isLoading ? (
          <PaperSkeletonRows />
        ) : errorMessage ? (
          <div role="alert" className="flex h-full flex-col items-start justify-center gap-3 py-6">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8B261D]">
              ARCHIVE SYNC INTERRUPTED
            </p>
            <p className="max-w-[36ch] font-handwriting text-xl leading-[28px] text-[#231F1D]/85">
              {errorMessage}
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[44px] border border-[#1A1A1A]/35 px-4 font-mono text-[10px] uppercase tracking-[0.18em] text-[#231F1D] transition-all duration-150 hover:border-[#A68A64] hover:text-[#8F724D] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
            >
              RETRY
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="flex h-full flex-col items-start justify-center gap-3 py-6">
            <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#8F724D]">
              {pageNumber === 1 ? 'UNWRITTEN CHAPTER' : 'BLANK SHEET'}
            </span>
            <p className="max-w-[34ch] font-handwriting text-2xl leading-[32px] text-[#231F1D]/75">
              {pageNumber === 1
                ? 'Every journey begins with a single line inked together.'
                : 'This sheet awaits your next shared intention.'}
            </p>
            {pageNumber === 1 ? (
              <button
                type="button"
                onClick={onLiftQuill}
                className="min-h-[44px] border border-[#8F724D]/60 px-4 font-mono text-[10px] uppercase tracking-[0.18em] text-[#231F1D] transition-all duration-150 hover:bg-[#A68A64]/15 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
              >
                LIFT THE QUILL
              </button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-1.5">
            {items.map((item) => (
              <WishlistEntryRow
                key={item.id}
                item={item}
                isBusy={busyItemId === item.id}
                onToggleStatus={onToggleStatus}
                onDelete={onDelete}
              />
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-[#1A1A1A]/12 pt-2 font-mono text-[9px] uppercase tracking-[0.2em] text-[#1A1A1A]/45 tabular-nums">
        <span>ARCHIVE LEDGER</span>
        <span>{String(pageNumber).padStart(2, '0')}</span>
      </div>
    </div>
  );
}
