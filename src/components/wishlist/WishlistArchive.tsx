'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { WishlistItem, WishlistStatus } from '@/data/wishlist.config';
import { WishlistCard } from './WishlistCard';

interface WishlistArchiveProps {
  items: readonly WishlistItem[];
  isLoading?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
}

type FilterOption = 'all' | WishlistStatus;

const PREVIEW_SAMPLE_ITEMS: readonly WishlistItem[] = [
  {
    id: 'preview-wl-001',
    serialCode: 'WL-001',
    title: 'Morning Walk Through Kyoto Moss Gardens',
    location: 'Kyoto, Japan',
    category: 'Travel',
    status: 'upcoming',
    targetNote:
      'Early-hour visit along Saiho-ji pathways before midday crowds, documented on medium-format film.',
  },
  {
    id: 'preview-wl-002',
    serialCode: 'WL-002',
    title: 'Quiet Sunday Reading Room',
    location: 'Home Archive',
    category: 'Milestone',
    status: 'unlocked',
    targetNote:
      'Assembling a dedicated sunlit shelf for travel monographs, field journals, and annotated photobooks.',
    completedDate: '2026-04-12',
  },
  {
    id: 'preview-wl-003',
    serialCode: 'WL-003',
    title: 'Winter Ferry Across Oslo Fjord',
    location: 'Oslo, Norway',
    category: 'Expedition',
    status: 'upcoming',
    targetNote:
      'Crossing the pale winter harbor at dusk toward Bygdoy museums and coastal timber architecture.',
  },
];

function formatLedgerCount(value: number): string {
  return String(value).padStart(2, '0');
}

export function WishlistArchive({
  items,
  isLoading = false,
  errorMessage = null,
  onRetry,
}: WishlistArchiveProps) {
  const searchParams = useSearchParams();
  const [filter, setFilter] = useState<FilterOption>('all');

  const isSamplePreview = searchParams.get('preview') === 'sample';
  const activeItems =
    items.length > 0
      ? items
      : isSamplePreview
        ? PREVIEW_SAMPLE_ITEMS
        : items;

  useEffect(() => {
    document.documentElement.classList.remove(
      'lenis',
      'lenis-smooth',
      'lenis-stopped',
      'lenis-scrolling'
    );
    document.documentElement.style.overflow = '';
    document.body.style.overflow = '';
    document.body.style.cursor = 'auto';
    window.scrollTo(0, 0);
  }, []);

  const totalCount = activeItems.length;
  const unlockedCount = activeItems.filter(
    (item) => item.status === 'unlocked'
  ).length;
  const upcomingCount = activeItems.filter(
    (item) => item.status === 'upcoming'
  ).length;

  const filteredItems =
    filter === 'all'
      ? activeItems
      : activeItems.filter((item) => item.status === filter);

  return (
    <div>
      {/* Thin hairline statistics bar */}
      <dl
        aria-label="Statistik Ledger Wishlist"
        className="grid grid-cols-1 border-y border-stone-border divide-y divide-stone-border sm:grid-cols-3 sm:divide-x sm:divide-y-0"
      >
        <div className="flex items-center justify-between px-4 py-3.5 font-mono text-xs uppercase tracking-[0.18em] tabular-nums">
          <dt className="text-ink-muted">TOTAL</dt>
          <dd className="text-charcoal-ink">{formatLedgerCount(totalCount)}</dd>
        </div>
        <div className="flex items-center justify-between px-4 py-3.5 font-mono text-xs uppercase tracking-[0.18em] tabular-nums">
          <dt className="text-ink-muted">UNLOCKED</dt>
          <dd className="text-muted-brass">
            {formatLedgerCount(unlockedCount)}
          </dd>
        </div>
        <div className="flex items-center justify-between px-4 py-3.5 font-mono text-xs uppercase tracking-[0.18em] tabular-nums">
          <dt className="text-ink-muted">UPCOMING</dt>
          <dd className="text-charcoal-ink">
            {formatLedgerCount(upcomingCount)}
          </dd>
        </div>
      </dl>

      {/* Filter tabs + visible entry count */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-b border-stone-border pb-4">
        <div
          role="tablist"
          aria-label="Filter status wishlist"
          className="flex flex-wrap gap-2"
        >
          {(['all', 'upcoming', 'unlocked'] as const).map((option) => {
            const active = filter === option;
            return (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(option)}
                className={`min-h-[44px] border px-4 py-2 font-mono text-xs uppercase tracking-[0.16em] transition-all duration-150 active:scale-[0.98] ${
                  active
                    ? 'border-charcoal-ink bg-charcoal-ink text-gallery-stone'
                    : 'border-stone-border text-ink-muted hover:border-charcoal-ink hover:text-charcoal-ink'
                }`}
              >
                {option.toUpperCase()}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-4">
          {isSamplePreview && items.length === 0 ? (
            <div className="flex items-center gap-3 border border-muted-brass/60 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-brass">
              <span>PREVIEW MODE</span>
              <Link
                href="/wishlist"
                className="underline underline-offset-4 hover:text-charcoal-ink"
              >
                EXIT
              </Link>
            </div>
          ) : null}

          <p className="font-mono text-xs uppercase tracking-[0.16em] text-ink-muted tabular-nums">
            {formatLedgerCount(filteredItems.length)} /{' '}
            {formatLedgerCount(totalCount)} SHOWN
          </p>
        </div>
      </div>

      {/* State rendering: Loading -> Error -> Empty -> Populated */}
      {isLoading ? (
        <div
          aria-busy="true"
          aria-label="Memuat arsip wishlist"
          className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3"
        >
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-64 animate-pulse border border-stone-border bg-[#ebe7df]/60 p-6"
            />
          ))}
        </div>
      ) : errorMessage ? (
        <div
          role="alert"
          className="mt-8 border border-stone-border bg-gallery-stone p-8 text-center"
        >
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted-brass">
            LEDGER ERROR
          </p>
          <p className="mt-3 text-base text-charcoal-ink">{errorMessage}</p>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="mt-6 min-h-[44px] border border-charcoal-ink px-6 py-2.5 font-mono text-xs uppercase tracking-[0.18em] transition-all duration-150 hover:bg-charcoal-ink hover:text-gallery-stone active:scale-[0.98]"
            >
              RETRY ARCHIVE
            </button>
          ) : null}
        </div>
      ) : activeItems.length === 0 ? (
        <section
          aria-label="Arsip Wishlist Kosong"
          className="mt-8 border border-stone-border bg-gallery-stone px-6 py-20 text-center"
        >
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-muted-brass tabular-nums">
            LEDGER 000 — NO ENTRIES RECORDED YET
          </p>
          <h2 className="mt-4 font-serif text-3xl tracking-tight text-balance md:text-4xl">
            The ledger stands open for future chapters
          </h2>
          <p className="mx-auto mt-3 max-w-[54ch] text-[15px] leading-relaxed text-ink-muted">
            No destinations, milestones, or shared intentions have been
            catalogued yet. New entries added to the archive configuration will
            appear here automatically as numbered folio cards.
          </p>
          <div className="mt-8">
            <Link
              href="/"
              className="min-h-[44px] inline-flex items-center border border-charcoal-ink px-6 py-2.5 font-mono text-xs uppercase tracking-[0.18em] transition-all duration-150 hover:bg-charcoal-ink hover:text-gallery-stone active:scale-[0.98]"
            >
              RETURN TO MUSEUM
            </Link>
          </div>
        </section>
      ) : filteredItems.length === 0 ? (
        <section
          aria-label="Tidak Ada Entri pada Filter"
          className="mt-8 border border-stone-border bg-gallery-stone px-6 py-16 text-center"
        >
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted-brass">
            FILTER — 00 MATCHING ENTRIES
          </p>
          <p className="mt-3 text-[15px] text-ink-muted">
            No recorded ledger entries currently match the selected status.
          </p>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className="mt-6 min-h-[44px] border border-charcoal-ink px-6 py-2.5 font-mono text-xs uppercase tracking-[0.18em] transition-all duration-150 hover:bg-charcoal-ink hover:text-gallery-stone active:scale-[0.98]"
          >
            SHOW ALL
          </button>
        </section>
      ) : (
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => (
            <WishlistCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
