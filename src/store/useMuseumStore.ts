import { create } from 'zustand';
import { ROOMS_CONFIG } from '@/data/rooms.config';
import { getActiveContextAtProgress } from '@/lib/cameraPath';
import { MUSEUM_LAYOUT } from '@/lib/roomLayout';

export interface MuseumState {
  hasEntered: boolean;
  scrollProgress: number;
  activeRoomId: string;
  nearestExhibitId: string | null;
  nearestExhibitIndex: number | null;
  inspectedExhibitId: string | null;
  isMuted: boolean;
  audioReady: boolean;
  enterMuseum: () => void;
  setScrollProgress: (progress: number) => void;
  setActiveRoomId: (roomId: string) => void;
  setInspectedExhibitId: (exhibitId: string | null) => void;
  toggleMute: () => void;
  setMuted: (muted: boolean) => void;
  setAudioReady: (ready: boolean) => void;
}

const initialRoomId = ROOMS_CONFIG[0]?.id ?? 'room-00-foyer';
const initialContext = getActiveContextAtProgress(MUSEUM_LAYOUT, 0);

export const useMuseumStore = create<MuseumState>((set) => ({
  hasEntered: false,
  scrollProgress: 0,
  activeRoomId: initialContext.activeRoomId || initialRoomId,
  nearestExhibitId: initialContext.nearestExhibitId,
  nearestExhibitIndex: initialContext.nearestExhibitIndex,
  inspectedExhibitId: null,
  isMuted: false,
  audioReady: false,

  enterMuseum: () => set({ hasEntered: true }),

  setScrollProgress: (progress: number) => {
    const clamped = Math.min(1, Math.max(0, progress));
    const context = getActiveContextAtProgress(MUSEUM_LAYOUT, clamped);
    const activeRoomId = context.activeRoomId || initialRoomId;

    set((state) =>
      state.scrollProgress === clamped &&
      state.activeRoomId === activeRoomId &&
      state.nearestExhibitId === context.nearestExhibitId &&
      state.nearestExhibitIndex === context.nearestExhibitIndex
        ? state
        : {
            scrollProgress: clamped,
            activeRoomId,
            nearestExhibitId: context.nearestExhibitId,
            nearestExhibitIndex: context.nearestExhibitIndex,
          }
    );
  },

  setActiveRoomId: (roomId: string) => set({ activeRoomId: roomId }),

  setInspectedExhibitId: (exhibitId: string | null) =>
    set({ inspectedExhibitId: exhibitId }),

  toggleMute: () => set((state) => ({ isMuted: !state.isMuted })),

  setMuted: (muted: boolean) => set({ isMuted: muted }),

  setAudioReady: (ready: boolean) => set({ audioReady: ready }),
}));
