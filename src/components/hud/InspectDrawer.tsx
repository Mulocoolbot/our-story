'use client';

import { useEffect } from 'react';
import { Film, Image as ImageIcon, Play, X } from 'lucide-react';
import { audioManager } from '@/lib/audioManager';
import { useMuseumStore } from '@/store/useMuseumStore';

export function InspectDrawer() {
  const rooms = useMuseumStore((state) => state.rooms);
  const inspectedExhibitId = useMuseumStore(
    (state) => state.inspectedExhibitId
  );
  const setInspectedExhibitId = useMuseumStore(
    (state) => state.setInspectedExhibitId
  );

  const exhibit = inspectedExhibitId
    ? rooms
        .flatMap((room) => room.exhibits)
        .find((item) => item.id === inspectedExhibitId)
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

  const isVideo = exhibit.mediaType === 'video';
  const mediaBadge = isVideo ? 'VIDEO' : 'IMAGE';

  return (
    <aside
      role="dialog"
      aria-modal="true"
      aria-labelledby="exhibit-plaque-title"
      onWheel={(event) => event.stopPropagation()}
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col justify-between overflow-y-auto border-l border-[#A68A64]/30 bg-[#141312]/92 p-6 text-[#F4F2EE] backdrop-blur-md md:p-8"
    >
      <div>
        <div className="flex items-center justify-between border-b border-[#A68A64]/25 pb-4">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs uppercase tracking-[0.2em] text-[#A68A64] tabular-nums">
              {exhibit.code}
            </span>
            <span className="inline-flex items-center gap-1.5 border border-[#A68A64]/35 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#F4F2EE]/85 tabular-nums">
              {isVideo ? (
                <Film className="h-3 w-3 text-[#A68A64]" aria-hidden="true" />
              ) : (
                <ImageIcon
                  className="h-3 w-3 text-[#A68A64]"
                  aria-hidden="true"
                />
              )}
              <span>
                {mediaBadge} · {exhibit.aspectRatio}
              </span>
            </span>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup panel plakat artefak"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center border border-[#A68A64]/30 text-[#F4F2EE] transition-all duration-150 hover:border-[#A68A64] hover:text-[#A68A64] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Media Preview Stage */}
        <div className="mt-6 aspect-[4/3] w-full overflow-hidden border border-[#A68A64]/25 bg-[#0E0D0C]">
          {exhibit.src ? (
            isVideo ? (
              <video
                src={exhibit.src}
                poster={exhibit.posterUrl}
                controls
                playsInline
                className="h-full w-full bg-[#0E0D0C] object-contain"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={exhibit.src}
                alt={exhibit.title}
                className="h-full w-full bg-[#0E0D0C] object-contain"
              />
            )
          ) : isVideo ? (
            <div className="flex h-full w-full flex-col justify-between p-5">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.18em] text-[#A68A64]">
                <span>MOTION REEL SLOT</span>
                <span className="tabular-nums">{exhibit.aspectRatio}</span>
              </div>

              <div className="flex flex-col items-center text-center">
                <span className="inline-flex h-12 w-12 items-center justify-center border border-[#A68A64]/45 bg-[#141312] text-[#A68A64]">
                  <Play className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="mt-4 font-mono text-xs uppercase tracking-[0.2em] text-[#F4F2EE]">
                  {exhibit.title}
                </span>
                <span className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#F4F2EE]/55">
                  VIDEO ARCHIVE — AWAITING FOOTAGE
                </span>
              </div>

              <div className="flex items-center gap-3 font-mono text-[10px] text-[#F4F2EE]/50 tabular-nums">
                <span>00:00</span>
                <div className="h-px flex-1 bg-[#A68A64]/30" />
                <span>--:--</span>
              </div>
            </div>
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
              <span className="font-mono text-xs uppercase tracking-[0.22em] text-[#F4F2EE]">
                {exhibit.title}
              </span>
              <span className="mt-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#A68A64]">
                IMAGE ARCHIVE — AWAITING MEMORY ({exhibit.aspectRatio})
              </span>
            </div>
          )}
        </div>

        <h2
          id="exhibit-plaque-title"
          className="mt-6 font-serif text-3xl tracking-tight text-[#F4F2EE] text-balance"
        >
          {exhibit.title}
        </h2>

        <dl className="mt-4 grid grid-cols-2 gap-4 border-y border-[#A68A64]/25 py-3 font-mono text-[11px] uppercase tracking-[0.14em]">
          <div>
            <dt className="text-[#F4F2EE]/55">Date</dt>
            <dd className="mt-1 text-[#F4F2EE] tabular-nums">
              {exhibit.dateLabel}
            </dd>
          </div>
          <div>
            <dt className="text-[#F4F2EE]/55">Location</dt>
            <dd className="mt-1 text-[#F4F2EE]">{exhibit.locationLabel}</dd>
          </div>
        </dl>

        <p className="mt-5 max-w-[65ch] text-[15px] leading-relaxed text-[#F4F2EE]/75">
          {exhibit.caption}
        </p>
      </div>

      <div className="mt-6 border-t border-[#A68A64]/25 pt-4">
        <button
          type="button"
          onClick={handleClose}
          className="min-h-[44px] w-full border border-[#A68A64]/60 px-4 py-2.5 font-mono text-xs uppercase tracking-[0.18em] text-[#F4F2EE] transition-all duration-150 hover:border-[#A68A64] hover:bg-[#A68A64] hover:text-[#11100F] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
        >
          Kembali ke Galeri
        </button>
      </div>
    </aside>
  );
}
