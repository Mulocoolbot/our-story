'use client';

import { useEffect } from 'react';
import { X } from 'lucide-react';
import { getExhibitById } from '@/data/rooms.config';
import { audioManager } from '@/lib/audioManager';
import { useMuseumStore } from '@/store/useMuseumStore';

export function InspectDrawer() {
  const inspectedExhibitId = useMuseumStore(
    (state) => state.inspectedExhibitId
  );
  const setInspectedExhibitId = useMuseumStore(
    (state) => state.setInspectedExhibitId
  );

  const exhibit = inspectedExhibitId
    ? getExhibitById(inspectedExhibitId)
    : undefined;

  useEffect(() => {
    if (!exhibit) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        audioManager.playArtifactClick();
        setInspectedExhibitId(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [exhibit, setInspectedExhibitId]);

  if (!exhibit) return null;

  const handleClose = () => {
    audioManager.playArtifactClick();
    setInspectedExhibitId(null);
  };

  return (
    <aside
      role="dialog"
      aria-modal="true"
      aria-labelledby="exhibit-plaque-title"
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col justify-between border-l border-stone-border bg-gallery-stone p-6 text-charcoal-ink md:p-8"
    >
      <div>
        <div className="flex items-center justify-between border-b border-stone-border pb-4">
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-muted-brass tabular-nums">
            {exhibit.plaque.catalogueNumber}
          </span>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup panel plakat artefak"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center border border-stone-border text-charcoal-ink transition-all duration-150 hover:border-charcoal-ink active:scale-[0.98]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-6 aspect-[4/3] w-full border border-stone-border bg-[#ebe7df] flex flex-col items-center justify-center px-6 text-center">
          <span className="font-mono text-xs uppercase tracking-[0.22em] text-charcoal-ink">
            {exhibit.label}
          </span>
          <span className="mt-2 font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted">
            {exhibit.plaque.isEmptySlot
              ? 'Empty Curatorial Slot'
              : 'Artifact Media'}
          </span>
        </div>

        <h2
          id="exhibit-plaque-title"
          className="mt-6 font-serif text-3xl tracking-tight text-balance"
        >
          {exhibit.plaque.title}
        </h2>

        <dl className="mt-4 grid grid-cols-2 gap-4 border-y border-stone-border py-3 font-mono text-[11px] uppercase tracking-[0.14em]">
          <div>
            <dt className="text-ink-muted">Date</dt>
            <dd className="mt-1 text-charcoal-ink tabular-nums">
              {exhibit.plaque.dateLabel}
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">Location</dt>
            <dd className="mt-1 text-charcoal-ink">
              {exhibit.plaque.locationLabel}
            </dd>
          </div>
        </dl>

        <p className="mt-5 max-w-[65ch] text-[15px] leading-relaxed text-ink-muted">
          {exhibit.plaque.caption}
        </p>
      </div>

      <div className="border-t border-stone-border pt-4">
        <button
          type="button"
          onClick={handleClose}
          className="min-h-[44px] w-full border border-charcoal-ink px-4 py-2.5 font-mono text-xs uppercase tracking-[0.18em] transition-all duration-150 hover:bg-charcoal-ink hover:text-gallery-stone active:scale-[0.98]"
        >
          Kembali ke Galeri
        </button>
      </div>
    </aside>
  );
}
