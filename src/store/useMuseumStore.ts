import { create } from 'zustand';
import { getRoomByScrollProgress, ROOMS_CONFIG } from '@/data/rooms.config';

export interface MuseumState {
  hasEntered: boolean;
  scrollProgress: number;
  activeRoomId: string;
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

export const useMuseumStore = create<MuseumState>((set) => ({
  hasEntered: false,
  scrollProgress: 0,
  activeRoomId: initialRoomId,
  inspectedExhibitId: null,
  isMuted: false,
  audioReady: false,

  enterMuseum: () => set({ hasEntered: true }),

  setScrollProgress: (progress: number) => {
    const clamped = Math.min(1, Math.max(0, progress));
    const activeRoom = getRoomByScrollProgress(clamped);
    set((state) =>
      state.scrollProgress === clamped && state.activeRoomId === activeRoom.id
        ? state
        : {
            scrollProgress: clamped,
            activeRoomId: activeRoom.id,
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
