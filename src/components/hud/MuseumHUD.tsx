'use client';

import Link from 'next/link';
import { Volume2, VolumeX } from 'lucide-react';
import { getRoomById, ROOMS_CONFIG } from '@/data/rooms.config';
import { audioManager } from '@/lib/audioManager';
import { getRoomFocusProgress } from '@/lib/cameraPath';
import { useMuseumStore } from '@/store/useMuseumStore';

interface MuseumHUDProps {
  onNavigateToProgress: (progress: number) => void;
}

export function MuseumHUD({ onNavigateToProgress }: MuseumHUDProps) {
  const hasEntered = useMuseumStore((state) => state.hasEntered);
  const scrollProgress = useMuseumStore((state) => state.scrollProgress);
  const activeRoomId = useMuseumStore((state) => state.activeRoomId);
  const nearestExhibitId = useMuseumStore((state) => state.nearestExhibitId);
  const isMuted = useMuseumStore((state) => state.isMuted);
  const setMuted = useMuseumStore((state) => state.setMuted);

  if (!hasEntered) return null;

  const activeRoom = getRoomById(activeRoomId) ?? ROOMS_CONFIG[0];
  const activeChapter = String(activeRoom.index).padStart(2, '0');
  const totalChapters = String(ROOMS_CONFIG.length - 1).padStart(2, '0');
  const progressPercent = Math.round(scrollProgress * 100);
  const hasStartedScrolling = scrollProgress > 0.02;

  const handleToggleAudio = () => {
    const nextMuted = !isMuted;
    setMuted(nextMuted);
    audioManager.setMuted(nextMuted);
  };

  return (
    <div
      data-active-room={activeRoom.id}
      data-nearest-exhibit={nearestExhibitId ?? ''}
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 text-[#F4F2EE] md:p-8"
    >
      {/* Subtle top and bottom nocturnal backdrop gradients for legibility */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-44 bg-gradient-to-b from-[#0E0D0C]/85 via-[#0E0D0C]/35 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-36 bg-gradient-to-t from-[#0E0D0C]/85 via-[#0E0D0C]/35 to-transparent"
      />

      <header className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto border border-[#A68A64]/30 bg-[#141312]/80 px-4 py-3 backdrop-blur-sm">
          <p className="font-serif text-xl tracking-tight text-[#F4F2EE] md:text-2xl">
            OUR STORY
          </p>
          <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.18em] text-[#A68A64] tabular-nums">
            ROOM {activeChapter} / {totalChapters} — {activeRoom.title}
          </p>
          <nav
            aria-label="Navigasi Ruangan"
            className="mt-2.5 flex items-center gap-2 border-t border-[#F4F2EE]/15 pt-2"
          >
            {ROOMS_CONFIG.map((room) => {
              const isActive = room.id === activeRoom.id;
              const chapterIndex = String(room.index).padStart(2, '0');
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() =>
                    onNavigateToProgress(getRoomFocusProgress(room.id))
                  }
                  aria-current={isActive ? 'step' : undefined}
                  className={`min-h-[32px] px-2 font-mono text-[10px] uppercase tracking-[0.16em] transition-all duration-150 active:scale-[0.98] ${
                    isActive
                      ? 'bg-[#F4F2EE] text-[#11100F]'
                      : 'text-[#F4F2EE]/65 hover:text-[#F4F2EE]'
                  }`}
                >
                  <span className="tabular-nums">{chapterIndex}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleAudio}
            aria-label={isMuted ? 'Nyalakan audio galeri' : 'Bisukan audio galeri'}
            aria-pressed={!isMuted}
            className="min-h-[44px] inline-flex items-center gap-2 border border-[#A68A64]/30 bg-[#141312]/80 px-3.5 py-2 font-mono text-xs uppercase tracking-[0.16em] text-[#F4F2EE] backdrop-blur-sm transition-all duration-150 hover:border-[#A68A64] active:scale-[0.98]"
          >
            {isMuted ? (
              <VolumeX
                className="h-4 w-4 text-[#F4F2EE]/60"
                aria-hidden="true"
              />
            ) : (
              <Volume2 className="h-4 w-4 text-[#A68A64]" aria-hidden="true" />
            )}
            <span>{isMuted ? 'SOUND OFF' : 'SOUND ON'}</span>
          </button>

          <Link
            href="/wishlist"
            className="min-h-[44px] inline-flex items-center border border-[#A68A64]/30 bg-[#141312]/80 px-4 py-2 font-mono text-xs uppercase tracking-[0.16em] text-[#F4F2EE] backdrop-blur-sm transition-all duration-150 hover:border-[#A68A64] hover:text-[#A68A64] active:scale-[0.98]"
          >
            WISHLIST
          </Link>
        </div>
      </header>

      <footer className="flex flex-col items-center justify-end pb-1">
        <p
          aria-hidden={hasStartedScrolling}
          className={`mb-3 font-mono text-[11px] uppercase tracking-[0.24em] text-[#F4F2EE] transition-opacity duration-300 ${
            hasStartedScrolling ? 'opacity-0' : 'opacity-100'
          }`}
        >
          SCROLL TO WALK
        </p>

        <div className="flex w-52 flex-col items-center gap-2 sm:w-72">
          <div
            role="progressbar"
            aria-label="Progres perjalanan galeri"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPercent}
            className="h-px w-full bg-[#F4F2EE]/20"
          >
            <div
              className="h-px bg-[#A68A64] transition-[width] duration-150 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#F4F2EE]/70 tabular-nums">
            {progressPercent}%
          </span>
        </div>
      </footer>
    </div>
  );
}
