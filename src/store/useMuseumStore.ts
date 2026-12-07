import { create } from 'zustand';
import {
  MUSEUM_LAYOUT,
  getComputedRoomById,
  getNearestExhibitInRoom,
} from '@/lib/roomLayout';

export type NavigationMode = 'exterior' | 'hub' | 'transitioning' | 'room';

const HUB_ARRIVAL_THRESHOLD = 0.92;

export interface MuseumState {
  navigationMode: NavigationMode;
  activeRoomId: string | null;
  targetRoomId: string | null;
  exteriorProgress: number;
  roomScrollProgress: number;
  hasInteractedAudio: boolean;
  inspectedExhibitId: string | null;
  nearestExhibitId: string | null;
  nearestExhibitIndex: number | null;
  isMuted: boolean;
  audioReady: boolean;

  // Legacy Sprint 1 fields retained until HUD & Canvas integration steps complete
  hasEntered: boolean;
  scrollProgress: number;

  setNavigationMode: (mode: NavigationMode) => void;
  setExteriorProgress: (progress: number) => void;
  setRoomScrollProgress: (progress: number) => void;
  enterRoom: (roomId: string) => void;
  arriveInRoom: (roomId: string) => void;
  returnToHub: () => void;
  finishReturnToHub: () => void;
  setHasInteractedAudio: (interacted: boolean) => void;
  setNearestExhibit: (exhibitId: string | null, index: number | null) => void;
  setInspectedExhibitId: (exhibitId: string | null) => void;
  toggleMute: () => void;
  setMuted: (muted: boolean) => void;
  setAudioReady: (ready: boolean) => void;
  enterMuseum: () => void;
  setActiveRoomId: (roomId: string | null) => void;
  setScrollProgress: (progress: number) => void;
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function computeExteriorProgressPatch(
  state: MuseumState,
  progress: number
): Partial<MuseumState> | MuseumState {
  const clamped = clampUnit(progress);

  if (state.navigationMode === 'exterior' || state.navigationMode === 'hub') {
    const nextMode: NavigationMode =
      clamped >= HUB_ARRIVAL_THRESHOLD ? 'hub' : 'exterior';

    if (
      state.exteriorProgress === clamped &&
      state.scrollProgress === clamped &&
      state.navigationMode === nextMode &&
      state.nearestExhibitId === null &&
      state.nearestExhibitIndex === null
    ) {
      return state;
    }

    return {
      exteriorProgress: clamped,
      scrollProgress: clamped,
      navigationMode: nextMode,
      nearestExhibitId: null,
      nearestExhibitIndex: null,
    };
  }

  return state.exteriorProgress === clamped
    ? state
    : { exteriorProgress: clamped };
}

function computeRoomScrollPatch(
  state: MuseumState,
  progress: number
): Partial<MuseumState> | MuseumState {
  const clamped = clampUnit(progress);
  const nearest = getNearestExhibitInRoom(
    state.activeRoomId,
    clamped,
    MUSEUM_LAYOUT
  );

  if (
    state.roomScrollProgress === clamped &&
    state.scrollProgress === clamped &&
    state.nearestExhibitId === nearest.exhibitId &&
    state.nearestExhibitIndex === nearest.exhibitIndex
  ) {
    return state;
  }

  return {
    roomScrollProgress: clamped,
    scrollProgress: clamped,
    nearestExhibitId: nearest.exhibitId,
    nearestExhibitIndex: nearest.exhibitIndex,
  };
}

export const useMuseumStore = create<MuseumState>((set) => ({
  navigationMode: 'exterior',
  activeRoomId: null,
  targetRoomId: null,
  exteriorProgress: 0,
  roomScrollProgress: 0,
  hasInteractedAudio: false,
  inspectedExhibitId: null,
  nearestExhibitId: null,
  nearestExhibitIndex: null,
  isMuted: false,
  audioReady: false,
  hasEntered: false,
  scrollProgress: 0,

  setNavigationMode: (mode: NavigationMode) => set({ navigationMode: mode }),

  setExteriorProgress: (progress: number) =>
    set((state) => computeExteriorProgressPatch(state, progress)),

  setRoomScrollProgress: (progress: number) =>
    set((state) => computeRoomScrollPatch(state, progress)),

  enterRoom: (roomId: string) => {
    if (!getComputedRoomById(roomId, MUSEUM_LAYOUT)) return;
    set({
      navigationMode: 'transitioning',
      targetRoomId: roomId,
      inspectedExhibitId: null,
      nearestExhibitId: null,
      nearestExhibitIndex: null,
      roomScrollProgress: 0,
    });
  },

  arriveInRoom: (roomId: string) => {
    if (!getComputedRoomById(roomId, MUSEUM_LAYOUT)) return;
    const nearest = getNearestExhibitInRoom(roomId, 0, MUSEUM_LAYOUT);
    set({
      navigationMode: 'room',
      activeRoomId: roomId,
      targetRoomId: null,
      roomScrollProgress: 0,
      scrollProgress: 0,
      inspectedExhibitId: null,
      nearestExhibitId: nearest.exhibitId,
      nearestExhibitIndex: nearest.exhibitIndex,
    });
  },

  returnToHub: () =>
    set({
      navigationMode: 'transitioning',
      targetRoomId: null,
      inspectedExhibitId: null,
      nearestExhibitId: null,
      nearestExhibitIndex: null,
    }),

  finishReturnToHub: () =>
    set({
      navigationMode: 'hub',
      activeRoomId: null,
      targetRoomId: null,
      exteriorProgress: 1,
      roomScrollProgress: 0,
      scrollProgress: 1,
      inspectedExhibitId: null,
      nearestExhibitId: null,
      nearestExhibitIndex: null,
    }),

  setHasInteractedAudio: (interacted: boolean) =>
    set({ hasInteractedAudio: interacted }),

  setNearestExhibit: (exhibitId: string | null, index: number | null) =>
    set((state) =>
      state.nearestExhibitId === exhibitId &&
      state.nearestExhibitIndex === index
        ? state
        : { nearestExhibitId: exhibitId, nearestExhibitIndex: index }
    ),

  setInspectedExhibitId: (exhibitId: string | null) =>
    set({ inspectedExhibitId: exhibitId }),

  toggleMute: () => set((state) => ({ isMuted: !state.isMuted })),

  setMuted: (muted: boolean) => set({ isMuted: muted }),

  setAudioReady: (ready: boolean) =>
    set((state) => ({
      audioReady: ready,
      hasInteractedAudio: state.hasInteractedAudio || ready,
    })),

  enterMuseum: () => set({ hasEntered: true, hasInteractedAudio: true }),

  setActiveRoomId: (roomId: string | null) => set({ activeRoomId: roomId }),

  setScrollProgress: (progress: number) =>
    set((state) => {
      if (state.navigationMode === 'transitioning') {
        return state;
      }
      if (state.navigationMode === 'room' && state.activeRoomId) {
        return computeRoomScrollPatch(state, progress);
      }
      return computeExteriorProgressPatch(state, progress);
    }),
}));
