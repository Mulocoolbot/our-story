'use client';

import { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { audioManager } from '@/lib/audioManager';
import { useMuseumStore } from '@/store/useMuseumStore';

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
      className={`font-mono text-[10px] uppercase tracking-[0.24em] text-[#F4F2EE]/80 transition-opacity duration-500 ${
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
  const navigationMode = useMuseumStore((state) => state.navigationMode);
  const activeRoomId = useMuseumStore((state) => state.activeRoomId);
  const nearestExhibitId = useMuseumStore((state) => state.nearestExhibitId);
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
    <div
      data-nav-mode={navigationMode}
      data-active-room={activeRoomId ?? ''}
      data-nearest-exhibit={nearestExhibitId ?? ''}
      data-exterior-progress={exteriorProgress.toFixed(3)}
      data-camera-zone={cameraZoneId}
      data-camera-clipped={String(cameraWasClamped)}
      data-visible-zones={visibleZones.join(',')}
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 text-[#F4F2EE] md:p-8"
    >
      <header className="flex items-start justify-between gap-4">
        {navigationMode === 'room' ? (
          <div className="pointer-events-auto flex flex-col items-start gap-0.5">
            <button
              type="button"
              onClick={handleReturnToHub}
              className="min-h-[44px] inline-flex items-center px-1 font-mono text-[11px] uppercase tracking-[0.2em] text-[#F4F2EE]/90 transition-colors duration-150 hover:text-[#A68A64] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
            >
              ← RETURN TO HUB
            </button>
            {activeRoom && (
              <span className="px-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[#F4F2EE]/60">
                {activeRoom.code} — {activeRoom.title}
              </span>
            )}
          </div>
        ) : (
          <div aria-hidden="true" />
        )}

        <div className="pointer-events-auto flex items-center gap-4">
          {curator ? (
            <button
              type="button"
              onClick={toggleSidebar}
              aria-expanded={isSidebarOpen}
              className="min-h-[44px] inline-flex items-center px-1 font-mono text-[11px] uppercase tracking-[0.2em] text-[#A68A64] transition-colors duration-150 hover:text-[#F4F2EE] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
            >
              CURATOR STUDIO
            </button>
          ) : null}

          <button
            type="button"
            onClick={handleToggleAudio}
            aria-label={
              isMuted ? 'Nyalakan audio galeri' : 'Bisukan audio galeri'
            }
            aria-pressed={!isMuted}
            className="min-h-[44px] inline-flex items-center gap-2 bg-transparent px-1 font-mono text-[11px] uppercase tracking-[0.2em] text-[#F4F2EE]/85 transition-colors duration-150 hover:text-[#A68A64] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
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
        </div>
      </header>

      <footer className="flex flex-col items-center justify-end pb-1">
        {navigationMode === 'exterior' && (
          <p
            aria-hidden={hideExteriorPrompt}
            className={`font-mono text-[10px] uppercase tracking-[0.26em] text-[#F4F2EE]/80 transition-opacity duration-500 ${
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
  );
}
