'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ALL_EXHIBITS, ROOMS_CONFIG } from '@/data/rooms.config';
import { audioManager } from '@/lib/audioManager';
import { useMuseumStore } from '@/store/useMuseumStore';

export function EntryOverlay() {
  const hasEntered = useMuseumStore((state) => state.hasEntered);
  const enterMuseum = useMuseumStore((state) => state.enterMuseum);
  const setAudioReady = useMuseumStore((state) => state.setAudioReady);

  if (hasEntered) return null;

  const roomCount = String(ROOMS_CONFIG.length).padStart(2, '0');
  const slotCount = String(ALL_EXHIBITS.length).padStart(2, '0');

  const handleEnter = () => {
    const ready = audioManager.unlockAndStart();
    setAudioReady(ready);
    enterMuseum();
  };

  return (
    <section
      aria-label="Exhibition Entrance"
      className="fixed inset-0 z-30 flex flex-col justify-between bg-[#11100F] px-6 py-8 text-[#F4F2EE] md:px-12 md:py-10"
    >
      <header className="flex items-center justify-between border-b border-[#A68A64]/25 pb-4">
        <span className="font-mono text-xs uppercase tracking-[0.2em] text-[#F4F2EE]/85">
          OUR STORY / ARCHIVE 00
        </span>
        <Link
          href="/wishlist"
          className="min-h-[44px] inline-flex items-center font-mono text-xs uppercase tracking-[0.18em] text-[#A68A64] transition-colors duration-150 hover:text-[#F4F2EE]"
        >
          WISHLIST ARCHIVE
        </Link>
      </header>

      <div className="mx-auto max-w-[60ch] text-center">
        <p className="font-mono text-xs uppercase tracking-[0.26em] text-[#A68A64]">
          PERMANENT VIRTUAL EXHIBITION
        </p>
        <div
          aria-hidden="true"
          className="mx-auto mt-5 h-px w-16 bg-[#A68A64]/60"
        />
        <h1 className="mt-6 font-serif text-5xl tracking-tight text-[#F4F2EE] text-balance md:text-7xl">
          Our Story
        </h1>
        <p className="mx-auto mt-5 max-w-[52ch] text-base leading-relaxed text-[#F4F2EE]/72">
          Sebuah ruang galeri malam yang sunyi untuk menyimpan jejak perjalanan,
          fragmen waktu, dan rencana masa depan dalam arsitektur museum
          editorial.
        </p>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
          <button
            type="button"
            onClick={handleEnter}
            className="min-h-[44px] inline-flex items-center gap-3 border border-[#A68A64] bg-[#F4F2EE] px-7 py-3 font-mono text-xs uppercase tracking-[0.2em] text-[#11100F] transition-all duration-150 hover:border-[#A68A64] hover:bg-[#A68A64] hover:text-[#11100F] active:scale-[0.98]"
          >
            <span>ENTER EXHIBITION</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <footer className="flex flex-col items-center justify-between gap-2 border-t border-[#A68A64]/25 pt-4 font-mono text-[11px] uppercase tracking-[0.16em] text-[#F4F2EE]/65 sm:flex-row">
        <span>SCROLL TO NAVIGATE CHAMBERS</span>
        <span className="text-[#A68A64] tabular-nums">
          {roomCount} CHAMBERS / {slotCount} SLOTS
        </span>
      </footer>
    </section>
  );
}
