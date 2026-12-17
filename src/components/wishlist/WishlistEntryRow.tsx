'use client';

import { useEffect, useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import type { WishlistItem, WishlistStatus } from '@/data/wishlist.config';

interface WishlistEntryRowProps {
  item: WishlistItem;
  isBusy: boolean;
  onToggleStatus: (id: string, nextStatus: WishlistStatus) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function WishlistEntryRow({
  item,
  isBusy,
  onToggleStatus,
  onDelete,
}: WishlistEntryRowProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!confirmDelete) return;
    const timer = window.setTimeout(() => {
      setConfirmDelete(false);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [confirmDelete]);

  const isUnlocked = item.status === 'unlocked';
  const nextStatus: WishlistStatus = isUnlocked ? 'upcoming' : 'unlocked';

  return (
    <article className="border-b border-[#1A1A1A]/12 pb-3 pt-1 last:border-b-0">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-[9px] uppercase tracking-[0.18em] text-[#1A1A1A]/60 tabular-nums">
          <span className="text-[#8F724D]">{item.serialCode}</span>
          <span aria-hidden="true">·</span>
          <span>{item.category}</span>
          {item.location ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-[140px] sm:max-w-[180px]">
                {item.location}
              </span>
            </>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void onToggleStatus(item.id, nextStatus)}
            aria-label={
              isUnlocked
                ? `Mark ${item.title} as upcoming`
                : `Mark ${item.title} as unlocked`
            }
            aria-pressed={isUnlocked}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center transition-transform duration-150 active:scale-[0.95] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
          >
            <span
              className={`inline-flex h-4 w-4 items-center justify-center border transition-colors duration-150 ${
                isUnlocked
                  ? 'border-[#8F724D] bg-[#A68A64]/20 text-[#231F1D]'
                  : 'border-[#1A1A1A]/45 bg-transparent text-transparent hover:border-[#A68A64]'
              }`}
            >
              <Check className="h-3 w-3" strokeWidth={2.2} aria-hidden="true" />
            </span>
          </button>

          {confirmDelete ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void onDelete(item.id)}
              onBlur={() => setConfirmDelete(false)}
              className="min-h-[44px] px-2 font-mono text-[9px] uppercase tracking-[0.16em] text-[#8B261D] underline underline-offset-4 transition-opacity duration-150 hover:opacity-80 active:scale-[0.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
            >
              CONFIRM
            </button>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setConfirmDelete(true)}
              aria-label={`Remove ${item.title}`}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-[#1A1A1A]/40 transition-colors duration-150 hover:text-[#8B261D] active:scale-[0.95] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <h3
        className={`font-handwriting text-[22px] leading-[32px] font-semibold tracking-normal text-[#231F1D] ${
          isUnlocked
            ? 'line-through decoration-[#A68A64]/85 decoration-[1.5px] opacity-80'
            : ''
        }`}
      >
        {item.title}
      </h3>

      {item.targetNote ? (
        <p className="font-handwriting text-[17px] leading-[32px] text-[#231F1D]/82">
          {item.targetNote}
        </p>
      ) : null}

      <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2">
        {isUnlocked && item.completedDate ? (
          <span className="inline-block -rotate-1 border border-[#A68A64]/65 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.16em] text-[#8F724D] tabular-nums">
            UNLOCKED · {item.completedDate}
          </span>
        ) : (
          <span />
        )}

        {item.createdBy ? (
          <span className="font-handwriting text-[15px] leading-[24px] text-[#231F1D]/60">
            — {item.createdBy}
          </span>
        ) : null}
      </div>
    </article>
  );
}
