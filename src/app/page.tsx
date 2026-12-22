'use client';

import { useEffect } from 'react';
import dynamic from 'next/dynamic';
import { CuratorSidebar } from '@/components/curator/CuratorSidebar';
import { InspectDrawer } from '@/components/hud/InspectDrawer';
import { LandscapeLockGuard } from '@/components/hud/LandscapeLockGuard';
import { MuseumHUD } from '@/components/hud/MuseumHUD';
import { MuseumPreloader } from '@/components/hud/MuseumPreloader';
import { audioManager } from '@/lib/audioManager';
import { useMuseumStore } from '@/store/useMuseumStore';

const MuseumCanvas = dynamic(
  () =>
    import('@/components/canvas/MuseumCanvas').then((mod) => mod.MuseumCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="fixed inset-0 z-0 flex items-center justify-center bg-[#0E0D0C]">
        <span className="font-mono text-xs uppercase tracking-[0.22em] text-[#F4F2EE]/70">
          Preparing Exhibition Space
        </span>
      </div>
    ),
  }
);

export default function HomePage() {
  const setAudioReady = useMuseumStore((state) => state.setAudioReady);
  const setHasInteractedAudio = useMuseumStore(
    (state) => state.setHasInteractedAudio
  );
  const setInspectedExhibitId = useMuseumStore(
    (state) => state.setInspectedExhibitId
  );
  const hydrateMuseumData = useMuseumStore(
    (state) => state.hydrateMuseumData
  );
  const hydrateCuratorSession = useMuseumStore(
    (state) => state.hydrateCuratorSession
  );

  useEffect(() => {
    void hydrateMuseumData();
    void hydrateCuratorSession();
  }, [hydrateMuseumData, hydrateCuratorSession]);

  useEffect(() => {
    const disarmAudio = audioManager.armAutoUnlock((ready) => {
      setAudioReady(ready);
      setHasInteractedAudio(true);
    });

    return () => {
      disarmAudio();
      setInspectedExhibitId(null);
      audioManager.pauseForRouteLeave();
      document.body.style.cursor = 'auto';
    };
  }, [setAudioReady, setHasInteractedAudio, setInspectedExhibitId]);

  return (
    <main className="museum-viewport-root relative w-screen overflow-hidden bg-[#0E0D0C] text-[#F4F2EE]">
      <MuseumCanvas />
      <MuseumHUD />
      <InspectDrawer />
      <CuratorSidebar />
      <MuseumPreloader />
      <LandscapeLockGuard />
    </main>
  );
}
