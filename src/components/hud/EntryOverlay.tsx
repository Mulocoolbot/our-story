'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { audioManager } from '@/lib/audioManager';
import { useMuseumStore } from '@/store/useMuseumStore';

export function EntryOverlay() {
  const hasEntered = useMuseumStore((state) => state.hasEntered);
  const enterMuseum = useMuseumStore((state) => state.enterMuseum);
  const setAudioReady = useMuseumStore((state) => state.setAudioReady);

  if (hasEntered) return null;

  const handleEnter = () => {
    const ready = audioManager.unlockAndStart();
    setAudioReady(ready);
    enterMuseum();
  };

  return (
    <section
      aria-label="Exhibition Entrance"
      className="fixed inset-0 z-30 flex flex-col justify-between bg-gallery-stone/95 px-6 py-8 text-charcoal-ink md:px-12 md:py-10"
    >
      <header className="flex items-center justify-between border-b border-stone-border pb-4">
        <span className="font-mono text-xs uppercase tracking-[0.2em]">
          Our Story / Archive 00
        </span>
        <Link
          href="/wishlist"
          className="min-h-[44px] inline-flex items-center font-mono text-xs uppercase tracking-[0.18em] text-ink-muted transition-colors duration-150 hover:text-charcoal-ink"
        >
          Wishlist Archive
        </Link>
      </header>

      <div className="mx-auto max-w-[60ch] text-center">
        <p className="font-mono text-xs uppercase tracking-[0.24em] text-muted-brass">
          Permanent Virtual Exhibition
        </p>
        <h1 className="mt-4 font-serif text-5xl tracking-tight text-balance md:text-7xl">
          Our Story
        </h1>
        <p className="mx-auto mt-5 max-w-[52ch] text-base leading-relaxed text-ink-muted">
          Sebuah ruang galeri sunyi untuk menyimpan jejak perjalanan, fragmen
          waktu, dan rencana masa depan dalam arsitektur museum editorial.
        </p>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
          <button
            type="button"
            onClick={handleEnter}
            className="min-h-[44px] inline-flex items-center gap-3 border border-charcoal-ink bg-charcoal-ink px-7 py-3 font-mono text-xs uppercase tracking-[0.2em] text-gallery-stone transition-all duration-150 hover:bg-muted-brass hover:border-muted-brass active:scale-[0.98]"
          >
            <span>Enter Exhibition</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <footer className="flex flex-col items-center justify-between gap-2 border-t border-stone-border pt-4 font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted sm:flex-row">
        <span>Scroll to Navigate Chambers</span>
        <span className="tabular-nums">02 Chambers / 03 Slots</span>
      </footer>
    </section>
  );
}
