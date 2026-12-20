'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { BookOpen, Maximize2, Minimize2, Volume2, VolumeX } from 'lucide-react';
import { useMobileFullscreen } from '@/hooks/useMobileFullscreen';
import { audioManager } from '@/lib/audioManager';
import { useMuseumStore } from '@/store/useMuseumStore';

const WishlistBookOverlay = dynamic(
  () =>
    import('@/components/wishlist/WishlistBookOverlay').then(
      (mod) => mod.WishlistBookOverlay
    ),
  { ssr: false }
);

const HUB_HINT_DURATION_MS = 4500;

function HubInteractionHint() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timerId = window.setTimeout(() => {
      setVisible(false);
    }, HUB_HINT_DURATION_MS);

    const handleFirstPointer = () => {
      setVisible(false);
    };

    window.addEventListener('pointerdown', handleFirstPointer, {
      once: true,
      passive: true,
    });

    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener('pointerdown', handleFirstPointer);
    };
  }, []);

  return (
    <p
      aria-hidden={!visible}
      className={`font-mono text-[10px] uppercase tracking-[0.2em] text-[#F4F2EE]/80 transition-opacity duration-500 sm:tracking-[0.24em] ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      CLICK DIRECTORY TO ENTER WING
    </p>
  );
}

export function MuseumHUD() {
  const rooms = useMuseumStore((state) => state.rooms);
  const curator = useMuseumStore((state) => state.curator);
  const isSidebarOpen = useMuseumStore((state) => state.isSidebarOpen);
  const toggleSidebar = useMuseumStore((state) => state.toggleSidebar);
  const isWishlistBookOpen = useMuseumStore(
    (state) => state.isWishlistBookOpen
  );
  const openWishlistBook = useMuseumStore((state) => state.openWishlistBook);
  const navigationMode = useMuseumStore((state) => state.navigationMode);
  const activeRoomId = useMuseumStore((state) => state.activeRoomId);
  const nearestExhibitId = useMuseumStore((state) => state.nearestExhibitId);
  const isExhibitAligned = useMuseumStore((state) => state.isExhibitAligned);
  const cameraZoneId = useMuseumStore((state) => state.cameraZoneId);
  const cameraWasClamped = useMuseumStore((state) => state.cameraWasClamped);
  const visibleZones = useMuseumStore((state) => state.visibleZones);
  const exteriorProgress = useMuseumStore((state) => state.exteriorProgress);
  const roomScrollProgress = useMuseumStore(
    (state) => state.roomScrollProgress
  );
  const isMuted = useMuseumStore((state) => state.isMuted);
  const audioReady = useMuseumStore((state) => state.audioReady);
  const setMuted = useMuseumStore((state) => state.setMuted);
  const setAudioReady = useMuseumStore((state) => state.setAudioReady);
  const setHasInteractedAudio = useMuseumStore(
    (state) => state.setHasInteractedAudio
  );
  const returnToHub = useMuseumStore((state) => state.returnToHub);
  const { canFullscreen, isFullscreen, toggleFullscreen } =
    useMobileFullscreen();

  const activeRoom = activeRoomId
    ? rooms.find((room) => room.id === activeRoomId)
    : undefined;
  const roomProgressPercent = Math.round(roomScrollProgress * 100);
  const hideExteriorPrompt = exteriorProgress >= 0.1;

  const handleToggleAudio = () => {
    const nextMuted = !isMuted;
    setMuted(nextMuted);
    audioManager.setMuted(nextMuted);

    if (!nextMuted && !audioReady) {
      const ready = audioManager.unlockAndStart();
      setAudioReady(ready);
      setHasInteractedAudio(true);
    }
  };

  const handleReturnToHub = () => {
    audioManager.playArtifactClick();
    setHasInteractedAudio(true);
    returnToHub();
  };

  return (
    <>
      <div
        data-nav-mode={navigationMode}
      data-active-room={activeRoomId ?? ''}
      data-nearest-exhibit={nearestExhibitId ?? ''}
      data-exhibit-aligned={String(isExhibitAligned)}
      data-exterior-progress={exteriorProgress.toFixed(3)}
      data-camera-zone={cameraZoneId}
      data-camera-clipped={String(cameraWasClamped)}
      data-visible-zones={visibleZones.join(',')}
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between pt-[max(0.85rem,env(safe-area-inset-top))] pb-[max(0.85rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] text-[#F4F2EE] md:pt-[max(2rem,env(safe-area-inset-top))] md:pb-[max(2rem,env(safe-area-inset-bottom))] md:pl-[max(2rem,env(safe-area-inset-left))] md:pr-[max(2rem,env(safe-area-inset-right))]"
    >
      <header className="flex items-start justify-between gap-2 sm:gap-4">
        {navigationMode === 'room' ? (
          <div className="pointer-events-auto flex flex-col items-start gap-0.5">
            <button
              type="button"
              onClick={handleReturnToHub}
              className="min-h-[44px] inline-flex items-center px-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[#F4F2EE]/90 transition-colors duration-150 hover:text-[#A68A64] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64] md:text-[11px]"
            >
              ← RETURN TO HUB
            </button>
            {activeRoom && (
              <span className="max-w-[44vw] truncate px-1 font-mono text-[9px] uppercase tracking-[0.18em] text-[#F4F2EE]/60 sm:max-w-none sm:text-[10px] sm:tracking-[0.2em]">
                {activeRoom.code} — {activeRoom.title}
              </span>
            )}
          </div>
        ) : (
          <div aria-hidden="true" />
        )}

        <div className="pointer-events-auto flex items-center gap-2 sm:gap-4">
          {curator ? (
            <>
              <button
                type="button"
                onClick={() => {
                  audioManager.playArtifactClick();
                  openWishlistBook();
                }}
                aria-label="Open Wishlist Ledger"
                aria-expanded={isWishlistBookOpen}
                className="min-h-[44px] min-w-[44px] md:min-w-0 inline-flex items-center justify-center gap-1.5 px-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[#A68A64] transition-colors duration-150 hover:text-[#F4F2EE] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64] md:text-[11px]"
              >
                <BookOpen
                  className="h-3.5 w-3.5 text-[#A68A64]"
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                onClick={toggleSidebar}
                aria-expanded={isSidebarOpen}
                className="min-h-[44px] inline-flex items-center px-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[#A68A64] transition-colors duration-150 hover:text-[#F4F2EE] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64] md:text-[11px]"
              >
                CURATOR STUDIO
              </button>
            </>
          ) : null}

          <button
            type="button"
            onClick={handleToggleAudio}
            aria-label={
              isMuted ? 'Nyalakan audio galeri' : 'Bisukan audio galeri'
            }
            aria-pressed={!isMuted}
            className="min-h-[44px] inline-flex items-center gap-1.5 bg-transparent px-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[#F4F2EE]/85 transition-colors duration-150 hover:text-[#A68A64] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64] sm:gap-2 md:text-[11px]"
          >
            {isMuted ? (
              <VolumeX
                className="h-3.5 w-3.5 text-[#F4F2EE]/55"
                aria-hidden="true"
              />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-[#A68A64]" aria-hidden="true" />
            )}
            <span>{isMuted ? 'SOUND OFF' : 'SOUND ON'}</span>
          </button>

          {canFullscreen ? (
            <button
              type="button"
              data-fullscreen-toggle="true"
              onClick={() => void toggleFullscreen()}
              aria-label={
                isFullscreen
                  ? 'Keluar dari layar penuh'
                  : 'Masuk ke layar penuh'
              }
              aria-pressed={isFullscreen}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center bg-transparent text-[#F4F2EE]/80 transition-colors duration-150 hover:text-[#A68A64] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
            >
              {isFullscreen ? (
                <Minimize2
                  className="h-3.5 w-3.5 text-[#A68A64]"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              ) : (
                <Maximize2
                  className="h-3.5 w-3.5 text-[#F4F2EE]/80"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              )}
            </button>
          ) : null}
        </div>
      </header>

      <footer className="flex flex-col items-center justify-end pb-1">
        {navigationMode === 'exterior' && (
          <p
            aria-hidden={hideExteriorPrompt}
            className={`font-mono text-[10px] uppercase tracking-[0.2em] text-[#F4F2EE]/80 transition-opacity duration-500 sm:tracking-[0.26em] ${
              hideExteriorPrompt ? 'opacity-0' : 'opacity-100'
            }`}
          >
            SCROLL TO ENTER
          </p>
        )}

        {navigationMode === 'hub' && <HubInteractionHint />}

        {navigationMode === 'room' && (
          <div
            role="progressbar"
            aria-label="Progres perjalanan ruangan"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={roomProgressPercent}
            className="fixed inset-x-0 bottom-0 h-px bg-[#F4F2EE]/15"
          >
            <div
              className="h-px bg-[#A68A64] transition-[width] duration-150 ease-out"
              style={{ width: `${roomProgressPercent}%` }}
            />
          </div>
        )}
      </footer>
      </div>
      {curator && isWishlistBookOpen ? <WishlistBookOverlay /> : null}
    </>
  );
}
